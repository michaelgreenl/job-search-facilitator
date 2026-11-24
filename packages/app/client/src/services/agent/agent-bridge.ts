import {
    parseAgentHealth,
    parseAgentPlugin,
    parseAgentPlugins,
    parseAgentSettingsState,
    parseAgentTask,
    parseAgentTaskEvent,
    parseAutomation,
    parseAutomations,
    type UpdateAutomation,
    type AgentPermissionDecision,
    type AgentSettings,
    type AgentTaskEvent,
    type StartAgentTaskInput,
} from '@job-search-facilitator/core'
import { parseJsonResponse, readResponseError } from '@/api'

const agentBridgeUrl = (import.meta.env.VITE_AGENT_BRIDGE_URL ?? 'http://127.0.0.1:3001').replace(
    /\/$/,
    '',
)

export class AgentBridgeRequestError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message)
    }
}

const serializedErrorSuffix = /(?:^|:\s*)(\{[\s\S]*\}|\[[\s\S]*\])$/

export const toUserFacingAgentError = (message: string, fallback: string) => {
    const trimmed = message.trim()
    const serializedError = serializedErrorSuffix.exec(trimmed)?.[1]

    if (serializedError !== undefined) {
        try {
            const value: unknown = JSON.parse(serializedError)

            if (typeof value === 'object' && value !== null) {
                return fallback
            }
        } catch {
            // Keep readable plain-text errors intact.
        }
    }

    return trimmed || fallback
}

async function requestAgentBridge(path: string, init?: RequestInit) {
    const response = await fetch(`${agentBridgeUrl}${path}`, init)

    if (!response.ok) {
        const fallback = `Agent request failed (${response.status})`
        throw new AgentBridgeRequestError(
            toUserFacingAgentError((await readResponseError(response)) ?? fallback, fallback),
            response.status,
        )
    }

    return response
}

export async function fetchAgentHealth() {
    const path = '/health'
    const response = await requestAgentBridge(path)

    return parseJsonResponse(response, parseAgentHealth, `Agent ${path}`)
}

export async function fetchAgentSettings() {
    return parseJsonResponse(
        await requestAgentBridge('/settings'),
        parseAgentSettingsState,
        'Agent settings',
    )
}

export async function saveAgentSettings(settings: AgentSettings) {
    const response = await requestAgentBridge('/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
    })
    return parseJsonResponse(response, parseAgentSettingsState, 'Agent settings')
}

export async function fetchAgentPlugins() {
    return parseJsonResponse(
        await requestAgentBridge('/plugins'),
        parseAgentPlugins,
        'Agent plugins',
    )
}

/** Asks each provider for its plugin states again. */
export async function refreshAgentPlugins() {
    const response = await requestAgentBridge('/plugins/refresh', { method: 'POST' })
    return parseJsonResponse(response, parseAgentPlugins, 'Agent plugins')
}

export async function setAgentPluginEnabled(id: string, enabled: boolean) {
    const response = await requestAgentBridge(`/plugins/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
    })
    return parseJsonResponse(response, parseAgentPlugin, 'Agent plugin')
}

export async function fetchAutomations() {
    return parseJsonResponse(
        await requestAgentBridge('/automations'),
        parseAutomations,
        'Automations',
    )
}

export async function updateAutomation(id: string, input: UpdateAutomation) {
    const response = await requestAgentBridge(`/automations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    })
    return parseJsonResponse(response, parseAutomation, 'Automation')
}

async function postAutomation(path: string) {
    const response = await requestAgentBridge(path, { method: 'POST' })
    return parseJsonResponse(response, parseAutomation, 'Automation')
}

export const runAutomation = (id: string) =>
    postAutomation(`/automations/${encodeURIComponent(id)}/run`)

export const cancelAutomationRun = (id: string) =>
    postAutomation(`/automations/${encodeURIComponent(id)}/run/cancel`)

export async function startAgentTask(taskId: string, input: StartAgentTaskInput) {
    const path = `/tasks/${encodeURIComponent(taskId)}`
    const response = await requestAgentBridge(path, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    })

    return parseJsonResponse(response, parseAgentTask, `Agent ${path}`)
}

export async function fetchAgentTask(taskId: string) {
    const path = `/tasks/${encodeURIComponent(taskId)}`
    const response = await requestAgentBridge(path)

    return parseJsonResponse(response, parseAgentTask, `Agent ${path}`)
}

async function changeAgentTask(taskId: string, change: 'cancel' | 'pause' | 'resume') {
    const path = `/tasks/${encodeURIComponent(taskId)}/${change}`
    const response = await requestAgentBridge(path, { method: 'POST' })

    return parseJsonResponse(response, parseAgentTask, `Agent ${path}`)
}

export const cancelAgentTask = (taskId: string) => changeAgentTask(taskId, 'cancel')
export const pauseAgentTask = (taskId: string) => changeAgentTask(taskId, 'pause')
export const resumeAgentTask = (taskId: string) => changeAgentTask(taskId, 'resume')

export async function resolveAgentPermission(
    taskId: string,
    permissionId: string,
    decision: AgentPermissionDecision,
) {
    await requestAgentBridge(`/tasks/${taskId}/permissions/${permissionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
    })
}

export interface AgentTaskConnection {
    close: () => void
}

interface AgentTaskConnectionHandlers {
    onOpen: () => void
    onEvent: (event: AgentTaskEvent) => void
    onInvalidEvent: () => void
    onDisconnected: () => void
    onReconnecting: () => void
}

export function connectAgentTask(
    taskId: string,
    handlers: AgentTaskConnectionHandlers,
): AgentTaskConnection {
    const source = new EventSource(`${agentBridgeUrl}/tasks/${encodeURIComponent(taskId)}/events`)

    source.onopen = handlers.onOpen
    source.onmessage = ({ data }) => {
        try {
            if (typeof data !== 'string') {
                throw new Error()
            }

            const value: unknown = JSON.parse(data)
            handlers.onEvent(parseAgentTaskEvent(value))
        } catch {
            handlers.onInvalidEvent()
        }
    }
    source.onerror = () => {
        if (source.readyState === EventSource.CLOSED) {
            handlers.onDisconnected()
        } else {
            handlers.onReconnecting()
        }
    }

    return {
        close: () => source.close(),
    }
}
