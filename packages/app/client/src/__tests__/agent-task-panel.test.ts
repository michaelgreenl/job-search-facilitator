/** @vitest-environment jsdom */

import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AgentTaskPanel from '@/components/agent/AgentTaskPanel.vue'
import { useAgentStore } from '@/stores/agent'
import { makeAgentTask, makeAgentTaskState } from '@/test/fixtures/agent'
import { jsonResponse } from '@/test/support/http'
import { mountVue } from '@/test/support/mount'

const mountPanel = (overrides: Partial<InstanceType<typeof AgentTaskPanel>['$props']> = {}) => {
    const onBack = vi.fn()
    const onCancel = vi.fn()
    const onRetry = vi.fn()
    const pinia = createPinia()
    const mounted = mountVue(AgentTaskPanel, {
        props: {
            active: true,
            adjacent: false,
            taskId: null,
            eyebrow: 'Agent task',
            backLabel: 'Back',
            backTestId: 'agent-task-back',
            cancelling: false,
            running: false,
            issue: null,
            cancelTestId: 'agent-task-cancel',
            retryTestId: 'agent-task-retry',
            onBack,
            onCancel,
            onRetry,
            ...overrides,
        },
        install: (app) => app.use(pinia),
    })

    return { ...mounted, onBack, onCancel, onRetry, pinia }
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('AgentTaskPanel', () => {
    it('puts startup and saving status inside the stream viewport', () => {
        for (const statusMessage of ['Starting Agent…', 'Saving job post…']) {
            const { root, unmount } = mountPanel({
                statusMessage,
                statusTestId: 'agent-task-status',
            })
            const status = root.querySelector('[data-testid="agent-task-status"]')
            expect(status).not.toBeNull()
            expect(root.querySelector('[data-testid="agent-progress"]')?.contains(status)).toBe(
                true,
            )
            unmount()
        }
    })

    it('keeps back available while a running task can be cancelled', () => {
        const { root, onBack, onCancel } = mountPanel({ running: true })
        const back = root.querySelector<HTMLButtonElement>('[data-testid="agent-task-back"]')
        const cancel = root.querySelector<HTMLButtonElement>('[data-testid="agent-task-cancel"]')

        expect(back).not.toBeNull()
        expect(cancel?.disabled).toBe(false)
        expect(cancel?.textContent?.trim()).toBe('Cancel')
        expect(root.querySelector('[data-testid="agent-task-retry"]')).toBeNull()

        back?.click()
        cancel?.click()

        expect(onBack).toHaveBeenCalledOnce()
        expect(onCancel).toHaveBeenCalledOnce()
    })

    it('pauses a running task, then resumes it', async () => {
        const task = makeAgentTask()
        const { root, pinia } = mountPanel({ running: true, taskId: task.id })
        const store = useAgentStore(pinia)
        store.taskStates = { [task.id]: makeAgentTaskState(task) }
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.resolve(jsonResponse(task, 202))),
        )
        const pause = () =>
            root.querySelector<HTMLButtonElement>('[data-testid="agent-task-pause"]')!

        pause().click()
        await vi.waitFor(() => expect(store.getTaskState(task.id)?.paused).toBe(true))

        expect(fetch).toHaveBeenLastCalledWith(`http://127.0.0.1:3001/tasks/${task.id}/pause`, {
            method: 'POST',
        })

        await vi.waitFor(() => expect(pause().disabled).toBe(false))
        pause().click()
        await vi.waitFor(() => expect(store.getTaskState(task.id)?.paused).toBe(false))

        expect(fetch).toHaveBeenLastCalledWith(`http://127.0.0.1:3001/tasks/${task.id}/resume`, {
            method: 'POST',
        })
    })

    it('pauses a running task when the manual entry form opens', async () => {
        const task = makeAgentTask()
        const onManualEntry = vi.fn()
        const { root, pinia } = mountPanel({
            running: true,
            taskId: task.id,
            manualEntry: true,
            onManualEntry,
        })
        const store = useAgentStore(pinia)
        store.taskStates = { [task.id]: makeAgentTaskState(task) }
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.resolve(jsonResponse(task, 202))),
        )

        root.querySelector<HTMLButtonElement>('[data-testid="agent-task-manual-entry"]')!.click()

        expect(onManualEntry).toHaveBeenCalledOnce()
        await vi.waitFor(() => expect(store.getTaskState(task.id)?.paused).toBe(true))
    })

    it('blocks another cancellation while cancellation is pending', () => {
        const { root, onCancel } = mountPanel({ cancelling: true, running: true })
        const cancel = root.querySelector<HTMLButtonElement>('[data-testid="agent-task-cancel"]')

        expect(cancel?.disabled).toBe(true)

        cancel?.click()

        expect(onCancel).not.toHaveBeenCalled()
    })

    it('keeps back available when a terminal task can be retried', () => {
        const { root, onBack, onRetry } = mountPanel({ retryAvailable: true })
        const back = root.querySelector<HTMLButtonElement>('[data-testid="agent-task-back"]')
        const retry = root.querySelector<HTMLButtonElement>('[data-testid="agent-task-retry"]')

        expect(back).not.toBeNull()
        expect(retry).not.toBeNull()
        expect(retry?.textContent?.trim()).toBe('Retry')
        expect(root.querySelector('[data-testid="agent-task-cancel"]')).toBeNull()

        back?.click()
        retry?.click()

        expect(onBack).toHaveBeenCalledOnce()
        expect(onRetry).toHaveBeenCalledOnce()
    })

    it('keeps back available when a terminal task has no action', () => {
        const { root, onBack } = mountPanel()
        const back = root.querySelector<HTMLButtonElement>('[data-testid="agent-task-back"]')

        expect(back).not.toBeNull()
        expect(root.querySelector('[data-testid="agent-task-cancel"]')).toBeNull()
        expect(root.querySelector('[data-testid="agent-task-retry"]')).toBeNull()

        back?.click()

        expect(onBack).toHaveBeenCalledOnce()
    })
})
