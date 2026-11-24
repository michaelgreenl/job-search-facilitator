<script setup lang="ts">
import { computed, watch } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BasePanel from '@/components/base/BasePanel.vue'
import ManualEntryIcon from '@/components/svgs/ManualEntryIcon.vue'
import { useAgentStore } from '@/stores/agent'
import AgentStream from './AgentStream.vue'

interface Props {
    as?: 'section' | 'aside'
    active: boolean
    adjacent: boolean
    taskId: string | null
    eyebrow: string
    title?: string
    backLabel: string
    backTestId: string
    cancelling: boolean
    running: boolean
    issue: string | null
    statusMessage?: string | null
    statusTestId?: string
    cancelTestId: string
    retryAvailable?: boolean
    retryTestId?: string
    /** Shows the control that opens the form where the user enters the result by hand. */
    manualEntry?: boolean
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<Props>(), {
    as: 'section',
    title: undefined,
    statusMessage: null,
    statusTestId: undefined,
    retryAvailable: false,
    retryTestId: undefined,
})

const agentStore = useAgentStore()
const taskState = computed(() =>
    props.taskId === null ? null : agentStore.getTaskState(props.taskId),
)
const paused = computed(() => taskState.value?.paused ?? false)
const pauseSubmitting = computed(() => taskState.value?.pauseSubmitting ?? false)
const pauseLabel = computed(() => {
    if (pauseSubmitting.value) {
        return paused.value ? 'Resuming…' : 'Pausing…'
    }

    return paused.value ? 'Resume' : 'Pause'
})

function togglePause() {
    if (props.taskId !== null) {
        // A failed request keeps its error on the task, where the stream shows it.
        void agentStore.setTaskPaused(props.taskId, !paused.value).catch(() => undefined)
    }
}

// The Agent does not work on a result that the user is entering.
function openManualEntry() {
    if (props.running && !paused.value) {
        togglePause()
    }

    emit('manualEntry')
}

watch(
    () => props.active,
    (active, wasActive) => {
        if (wasActive && !active) agentStore.dismissFailedTasks()
    },
)

const emit = defineEmits<{
    back: []
    cancel: []
    manualEntry: []
    retry: []
}>()
</script>

<template>
    <BasePanel
        :as="props.as"
        v-bind="$attrs"
        class="agent-task-panel"
        :active="props.active"
        :adjacent="props.adjacent"
        :eyebrow="props.eyebrow"
        :title="props.title"
        :back-label="props.backLabel"
        :back-test-id="props.backTestId"
        @back="emit('back')"
    >
        <template v-if="props.manualEntry" #controls>
            <BaseButton
                class="manual-entry-control"
                preset="icon"
                tooltip="Manual entry"
                data-testid="agent-task-manual-entry"
                aria-label="Manual entry"
                @click="openManualEntry"
            >
                <ManualEntryIcon class="manual-entry-icon" />
            </BaseButton>
        </template>

        <div v-if="props.active" class="agent-task-content">
            <AgentStream
                :task-id="props.taskId"
                :issue="props.issue"
                :status-message="props.statusMessage"
                :status-test-id="props.statusTestId"
            />

            <div v-if="props.running || props.retryAvailable" class="task-actions">
                <template v-if="props.running">
                    <BaseButton
                        class="task-action"
                        :data-testid="props.cancelTestId"
                        preset="text"
                        :disabled="props.cancelling"
                        @click="emit('cancel')"
                    >
                        {{ props.cancelling ? 'Cancelling…' : 'Cancel' }}
                    </BaseButton>
                    <BaseButton
                        class="task-action"
                        data-testid="agent-task-pause"
                        preset="text"
                        :disabled="pauseSubmitting || props.cancelling"
                        @click="togglePause"
                    >
                        {{ pauseLabel }}
                    </BaseButton>
                </template>
                <BaseButton
                    v-else-if="props.retryAvailable"
                    class="task-action"
                    :data-testid="props.retryTestId"
                    preset="text"
                    @click="emit('retry')"
                >
                    Retry
                </BaseButton>
            </div>
        </div>
    </BasePanel>
</template>

<style scoped lang="scss">
.agent-task-panel {
    padding-bottom: $space-5;
    overflow: hidden;
}

.agent-task-content {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: $space-4;
    min-height: 0;
}

.manual-entry-control {
    margin-left: auto;
}

.manual-entry-icon {
    width: 1.25rem;
    height: 1.25rem;
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.75;
}

.task-actions {
    display: flex;
    flex-wrap: wrap;
    gap: $space-2 $space-4;
}

.task-action {
    font-size: 0.8125rem;

    &:disabled {
        cursor: wait;
        opacity: 0.5;
    }
}
</style>
