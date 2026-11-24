import { randomUUID } from 'node:crypto'
import type {
    JsonObject,
    StartAgentTaskInput,
    AgentPermissionDecision,
    AgentPermissionRequired,
    AgentTask,
    AgentTaskEvent,
} from '@job-search-facilitator/core'
import type {
    AgentRuntime,
    AgentRuntimeEvent,
    AgentRuntimeHealth,
    AgentRuntimePermission,
} from '../runtime/agent-runtime.ts'
import {
    compileOutputValidator,
    isStructuredOutput,
    type AgentOutputValidator,
} from './output-schema.ts'

interface StoredTask {
    id: string
    status: AgentTask['status']
    threadId: string
    turnId: string
    output: JsonObject | null
    error: string | null
    input: StartAgentTaskInput
    cancellation: Promise<void> | null
    /** The turn is stopped, or is stopping, for a pause. */
    paused: boolean
    /** A pause or resume request that the runtime has not finished. */
    transition: Promise<unknown> | null
    events: AgentTaskStreamEvent[]
    listeners: Set<(event: AgentTaskStreamEvent) => void>
    finalMessages: string[]
    outputValidator: AgentOutputValidator
    pendingPermission: AgentPermissionRequired | null
    inactivityTimeout: ReturnType<typeof setTimeout> | null
}

export interface AgentTaskConnection {
    task: AgentTask
    events: AgentTaskStreamEvent[]
    unsubscribe: () => void
}

export interface AgentTaskStreamEvent {
    id: number
    event: AgentTaskEvent
}

const inactivityTimeoutMs = 10 * 60 * 1_000
const inactivityTimeoutError = 'Agent task produced no activity for 10 minutes'

const publicTask = (task: StoredTask): AgentTask => {
    const identity = {
        id: task.id,
        threadId: task.threadId,
        turnId: task.turnId,
    }

    if (task.status === 'completed' && task.output !== null && task.error === null) {
        return { ...identity, status: 'completed', output: task.output, error: null }
    }

    if (task.status === 'failed' && task.output === null && task.error !== null) {
        return { ...identity, status: 'failed', output: null, error: task.error }
    }

    if (
        (task.status === 'running' || task.status === 'cancelled') &&
        task.output === null &&
        task.error === null
    ) {
        return { ...identity, status: task.status, output: null, error: null }
    }

    throw new Error('Agent task state is inconsistent')
}

export class AgentTaskManager {
    private readonly tasks = new Map<string, StoredTask>()
    private readonly taskStarts = new Map<string, Promise<AgentTask>>()

    constructor(private readonly runtime: AgentRuntime) {
        runtime.onEvent((event) => this.handleEvent(event))
    }

    get health(): AgentRuntimeHealth {
        return this.runtime.health
    }

    async start(input: StartAgentTaskInput, id: string = randomUUID()): Promise<AgentTask> {
        const existingTask = this.tasks.get(id)

        if (existingTask !== undefined) {
            return publicTask(existingTask)
        }

        const existingStart = this.taskStarts.get(id)

        if (existingStart !== undefined) {
            return existingStart
        }

        const taskStart = this.startNewTask(id, input)
        this.taskStarts.set(id, taskStart)

        try {
            return await taskStart
        } finally {
            if (this.taskStarts.get(id) === taskStart) {
                this.taskStarts.delete(id)
            }
        }
    }

    private async startNewTask(id: string, input: StartAgentTaskInput): Promise<AgentTask> {
        const outputValidator = compileOutputValidator(input.outputSchema)
        const { threadId, turnId } = await this.runtime.startTask(id, input)
        const task: StoredTask = {
            id,
            status: 'running',
            threadId,
            turnId,
            output: null,
            error: null,
            input,
            cancellation: null,
            paused: false,
            transition: null,
            events: [],
            listeners: new Set(),
            finalMessages: [],
            outputValidator,
            pendingPermission: null,
            inactivityTimeout: null,
        }

        this.tasks.set(id, task)
        this.emit(task, {
            type: 'activity',
            message: 'Task started',
            createdAt: new Date().toISOString(),
        })
        this.armInactivityTimeout(task)

        return publicTask(task)
    }

    get(id: string): AgentTask | null {
        const task = this.tasks.get(id)

        return task === undefined ? null : publicTask(task)
    }

    async cancel(id: string): Promise<{ accepted: boolean; task: AgentTask } | null> {
        const task = this.tasks.get(id)

        if (task === undefined) {
            return null
        }

        // A cancel acts on the state that a pause or resume in progress leaves.
        if (task.transition !== null) {
            await task.transition.catch(() => undefined)
        }

        if (task.status !== 'running') {
            return { accepted: false, task: publicTask(task) }
        }

        this.clearInactivityTimeout(task)
        const cancellation = task.cancellation ?? this.interrupt(task)
        task.cancellation = cancellation

        try {
            await cancellation
        } catch (error) {
            if (task.status === 'running') {
                this.armInactivityTimeout(task)
                throw error
            }
        } finally {
            if (task.cancellation === cancellation) {
                task.cancellation = null
            }
        }

        return { accepted: true, task: publicTask(task) }
    }

    /** Stops the turn of a running task and keeps its conversation for `resume`. */
    async pause(id: string): Promise<{ accepted: boolean; task: AgentTask } | null> {
        const task = this.tasks.get(id)

        if (task === undefined) {
            return null
        }

        if (
            task.status !== 'running' ||
            task.paused ||
            task.transition !== null ||
            task.cancellation !== null
        ) {
            return { accepted: false, task: publicTask(task) }
        }

        // Set first, because the runtime reports the stopped turn as interrupted.
        task.paused = true
        this.clearInactivityTimeout(task)

        try {
            await this.transition(task, this.runtime.pauseTask(task.threadId, task.turnId))
        } catch (error) {
            task.paused = false

            if (task.status === 'running') {
                this.armInactivityTimeout(task)
                throw error
            }
        }

        // The turn can finish while the pause is in progress.
        if (task.status !== 'running') {
            return { accepted: false, task: publicTask(task) }
        }

        this.emit(task, { type: 'paused', createdAt: new Date().toISOString() })
        return { accepted: true, task: publicTask(task) }
    }

    /** Continues a paused task with a new turn in the same conversation. */
    async resume(id: string): Promise<{ accepted: boolean; task: AgentTask } | null> {
        const task = this.tasks.get(id)

        if (task === undefined) {
            return null
        }

        if (task.status !== 'running' || !task.paused || task.transition !== null) {
            return { accepted: false, task: publicTask(task) }
        }

        const { turnId } = await this.transition(
            task,
            this.runtime.resumeTask(task.threadId, task.input),
        )

        task.turnId = turnId
        task.paused = false
        this.emit(task, { type: 'resumed', createdAt: new Date().toISOString() })
        this.armInactivityTimeout(task)

        return { accepted: true, task: publicTask(task) }
    }

    private async transition<T>(task: StoredTask, request: Promise<T>): Promise<T> {
        task.transition = request

        try {
            return await request
        } finally {
            task.transition = null
        }
    }

    resolvePermission(
        id: string,
        permissionId: string,
        decision: AgentPermissionDecision,
    ): boolean {
        const task = this.tasks.get(id)

        if (task?.pendingPermission?.id !== permissionId) {
            return false
        }

        return this.runtime.resolvePermission(permissionId, decision)
    }

    connect(
        id: string,
        listener: (event: AgentTaskStreamEvent) => void,
        afterEventId = 0,
    ): AgentTaskConnection | null {
        const task = this.tasks.get(id)

        if (task === undefined) {
            return null
        }

        task.listeners.add(listener)

        return {
            task: publicTask(task),
            events: task.events.filter(({ id: eventId }) => eventId > afterEventId),
            unsubscribe: () => task.listeners.delete(listener),
        }
    }

    private handleEvent(event: AgentRuntimeEvent): void {
        if (event.type === 'runtime-failed') {
            for (const task of this.tasks.values()) {
                if (task.status === 'running') {
                    this.fail(task, event.error.message)
                }
            }

            return
        }

        if (event.type === 'permission-required') {
            this.handlePermissionRequired(event.permission)
            return
        }

        if (event.type === 'permission-resolved') {
            const task = [...this.tasks.values()].find(
                (candidate) =>
                    candidate.threadId === event.threadId &&
                    candidate.pendingPermission?.id === event.permissionId,
            )

            if (task !== undefined) {
                task.pendingPermission = null
                this.emit(task, {
                    type: 'permission-resolved',
                    permissionId: event.permissionId,
                    createdAt: new Date().toISOString(),
                })
                this.armInactivityTimeout(task)
            }

            return
        }

        const task = [...this.tasks.values()].find(
            (candidate) =>
                candidate.threadId === event.threadId && candidate.turnId === event.turnId,
        )

        if (task === undefined || task.status !== 'running') {
            return
        }

        if (event.type === 'retrying') {
            this.activity(task, 'Reconnecting to Agent')
            return
        }

        this.armInactivityTimeout(task)

        if (event.type === 'activity') {
            const message = {
                'web-search': 'Searching the web',
                'tool-use': task.input.capabilities.includes('chrome')
                    ? 'Using Chrome'
                    : 'Using a tool',
                'local-read': 'Reading local context',
                delegation: 'Delegating part of the task',
                'plan-update': 'Plan updated',
            }[event.activity]
            this.activity(task, message)
        } else if (event.type === 'commentary') {
            this.emit(task, {
                type: 'message',
                textDelta: event.text,
                startsNewStatement: true,
                createdAt: new Date().toISOString(),
            })
        } else if (event.type === 'final-message') {
            task.finalMessages.push(event.text)
        } else if (event.type === 'turn-completed') {
            this.completeTurn(task, event.status, event.error)
        }
    }

    private handlePermissionRequired({
        threadId,
        turnId,
        ...permission
    }: AgentRuntimePermission): void {
        const task = [...this.tasks.values()].find(
            (candidate) =>
                candidate.threadId === threadId &&
                (turnId === null || candidate.turnId === turnId) &&
                candidate.status === 'running',
        )

        if (
            task === undefined ||
            task.pendingPermission !== null ||
            !task.input.capabilities.includes('chrome')
        ) {
            this.runtime.resolvePermission(permission.id, 'decline')
            return
        }

        task.pendingPermission = permission
        this.clearInactivityTimeout(task)
        this.emit(task, {
            type: 'permission-required',
            permission,
            createdAt: new Date().toISOString(),
        })
    }

    private completeTurn(
        task: StoredTask,
        status: Extract<AgentRuntimeEvent, { type: 'turn-completed' }>['status'],
        error: string | null,
    ): void {
        if (status === 'interrupted') {
            // A paused task stays open. Its interrupted turn is the pause.
            if (!task.paused) this.markCancelled(task)
            return
        }

        if (status !== 'completed') {
            this.fail(task, error ?? 'Agent task did not complete')
            return
        }

        const finalMessage = task.finalMessages.at(-1)

        if (finalMessage === undefined) {
            this.fail(task, 'Agent task returned no final result')
            return
        }

        let output: unknown

        try {
            output = JSON.parse(finalMessage)
        } catch {
            this.fail(task, 'Agent task returned invalid structured output')
            return
        }

        if (!isStructuredOutput(output)) {
            this.fail(task, 'Agent task returned invalid structured output')
            return
        }

        if (!task.outputValidator(output)) {
            this.fail(task, 'Agent task returned output that did not match its schema')
            return
        }

        task.status = 'completed'
        task.output = output
        task.pendingPermission = null
        this.clearInactivityTimeout(task)
        this.emit(task, { type: 'completed', output, createdAt: new Date().toISOString() })
    }

    private activity(task: StoredTask, message: string): void {
        this.emit(task, { type: 'activity', message, createdAt: new Date().toISOString() })
    }

    private async interrupt(task: StoredTask): Promise<void> {
        await this.runtime.interruptTask(task.threadId, task.turnId)

        if (task.status === 'running') {
            this.markCancelled(task)
        }
    }

    private markCancelled(task: StoredTask): void {
        task.status = 'cancelled'
        task.pendingPermission = null
        this.clearInactivityTimeout(task)
        this.emit(task, { type: 'cancelled', createdAt: new Date().toISOString() })
    }

    private fail(task: StoredTask, error: string): void {
        task.status = 'failed'
        task.error = error
        task.pendingPermission = null
        this.clearInactivityTimeout(task)
        this.emit(task, { type: 'failed', error, createdAt: new Date().toISOString() })
    }

    private armInactivityTimeout(task: StoredTask): void {
        this.clearInactivityTimeout(task)

        if (task.status !== 'running' || task.pendingPermission !== null || task.paused) {
            return
        }

        task.inactivityTimeout = setTimeout(() => {
            if (task.status !== 'running' || task.pendingPermission !== null) {
                return
            }

            this.fail(task, inactivityTimeoutError)
            void this.runtime.interruptTask(task.threadId, task.turnId).catch(() => undefined)
        }, inactivityTimeoutMs)
        task.inactivityTimeout.unref()
    }

    private clearInactivityTimeout(task: StoredTask): void {
        if (task.inactivityTimeout === null) {
            return
        }

        clearTimeout(task.inactivityTimeout)
        task.inactivityTimeout = null
    }

    private emit(task: StoredTask, event: AgentTaskEvent): void {
        const streamEvent = { id: (task.events.at(-1)?.id ?? 0) + 1, event }
        task.events.push(streamEvent)

        for (const listener of task.listeners) {
            listener(streamEvent)
        }
    }
}
