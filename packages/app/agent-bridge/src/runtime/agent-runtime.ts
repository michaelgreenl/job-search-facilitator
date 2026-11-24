import type {
    AgentCapability,
    AgentModel,
    AgentPermissionDecision,
    AgentPermissionRequired,
    StartAgentTaskInput,
} from '@job-search-facilitator/core'

export type AgentRuntimeHealth =
    | { status: 'healthy'; capabilities: AgentCapability[] }
    | { status: 'unavailable'; capabilities: []; error: string }

export interface StartedAgentTask {
    threadId: string
    turnId: string
}

export interface AgentRuntimePermission extends AgentPermissionRequired {
    threadId: string
    turnId: string | null
}

export type AgentRuntimeEvent =
    | { type: 'permission-required'; permission: AgentRuntimePermission }
    | { type: 'permission-resolved'; threadId: string; permissionId: string }
    | {
          type: 'activity'
          threadId: string
          turnId: string
          activity: 'web-search' | 'tool-use' | 'local-read' | 'delegation' | 'plan-update'
      }
    | {
          type: 'commentary' | 'final-message' | 'retrying'
          threadId: string
          turnId: string
          text: string
      }
    | {
          type: 'turn-completed'
          threadId: string
          turnId: string
          status: 'completed' | 'interrupted' | 'failed'
          error: string | null
      }
    | { type: 'runtime-failed'; error: Error }

/** The message that starts the next turn of a paused task. */
export const resumePrompt =
    'The user paused this task and has now resumed it. Continue from where you stopped. Do not repeat a step that is complete. Return the final result using the output schema.'

export interface AgentRuntime {
    readonly health: AgentRuntimeHealth
    startTask(taskId: string, input: StartAgentTaskInput): Promise<StartedAgentTask>
    interruptTask(threadId: string, turnId: string): Promise<void>
    /** Stops the turn and keeps the conversation and its browser tabs. Resolves when the turn has stopped. */
    pauseTask(threadId: string, turnId: string): Promise<void>
    /** Starts the next turn of a paused conversation. `input` is the input that started the task. */
    resumeTask(threadId: string, input: StartAgentTaskInput): Promise<StartedAgentTask>
    resolvePermission(permissionId: string, decision: AgentPermissionDecision): boolean
    onEvent(listener: (event: AgentRuntimeEvent) => void): () => void
}

export interface AgentProviderRuntime extends AgentRuntime {
    listModels(): Promise<AgentModel[]>
}
