<script setup lang="ts">
import type { JobPost, OutreachContact } from '@job-search-facilitator/core'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import AgentTaskPanel from '@/components/agent/AgentTaskPanel.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BasePanel from '@/components/base/BasePanel.vue'
import EditIcon from '@/components/svgs/EditIcon.vue'
import ExpandIcon from '@/components/svgs/ExpandIcon.vue'
import ManualEntryIcon from '@/components/svgs/ManualEntryIcon.vue'
import ShrinkIcon from '@/components/svgs/ShrinkIcon.vue'
import TrashIcon from '@/components/svgs/TrashIcon.vue'
import { useOutreachStore } from '@/stores/outreach'
import { useAgentStore } from '@/stores/agent'

import OutreachContactForm from './OutreachContactForm.vue'
import OutreachContactList from './OutreachContactList.vue'
import OutreachDiscoverButton from './OutreachDiscoverButton.vue'
import OutreachDraft from './OutreachDraft.vue'

type PanelView = 'contacts' | 'draft' | 'stream'
// The manual entry form opens over the view that the user came from.
type VisibleView = PanelView | 'form'

const props = withDefaults(
    defineProps<{
        active: boolean
        adjacent: boolean
        post: JobPost | null
        description?: string | null
        expanded: boolean
        contactsExternal?: boolean
    }>(),
    { contactsExternal: false, description: null },
)

defineOptions({ inheritAttrs: false })

const emit = defineEmits<{
    cancel: []
    collapse: []
    discover: []
    expand: []
    contactRemoved: [contactId: string]
    contactSaved: [contact: OutreachContact]
    draftSaved: [contact: OutreachContact]
    messagedUpdated: [contact: OutreachContact]
    retry: []
    retryContacts: []
    showViewer: []
}>()

const outreachStore = useOutreachStore()
const agentStore = useAgentStore()
const {
    assistantReply,
    contact,
    contactForm,
    contactSaving,
    contactUpdateError,
    contactUpdating,
    contacts,
    contactsError,
    contactsLoading,
    drafting,
    draft,
    draftDirty,
    draftSaveError,
    draftSaving,
    resultError,
    tasks,
    taskActive: isActive,
    taskCancelling: cancelling,
    taskConnectionState: connectionState,
    taskIssue: issue,
    taskId,
    taskRetryAvailable: retryAvailable,
    taskRunning: running,
    taskStarting: starting,
    taskVisible,
} = storeToRefs(outreachStore)
const panelView = shallowRef<PanelView>(
    drafting.value
        ? 'draft'
        : contact.value !== null
          ? 'draft'
          : taskVisible.value
            ? 'stream'
            : 'contacts',
)
const view = computed<VisibleView>(() => (contactForm.value === null ? panelView.value : 'form'))
// The Agent finds a contact through the company of the post.
const discoveryUnavailable = computed(() => props.post !== null && props.post.company === null)
const draftRequest = shallowRef('')
const copyState = shallowRef<'idle' | 'copied' | 'failed'>('idle')
let copyResetTimer: ReturnType<typeof setTimeout> | null = null

const canCancel = computed(() => taskVisible.value && running.value)
const backLabel = computed(() =>
    view.value === 'form'
        ? 'Back'
        : props.contactsExternal
          ? 'Back to outreach'
          : panelView.value === 'contacts'
            ? 'Back to job post'
            : 'Back to saved contacts',
)
// In Track the list of contacts is in the job post panel, and that panel has the back button.
// A view that opens over another view of this panel keeps its own back button.
const backMobileOnly = computed(() =>
    props.contactsExternal
        ? !props.expanded && (view.value !== 'form' || panelView.value === 'contacts')
        : view.value === 'contacts',
)
const backTestId = computed(() =>
    view.value === 'form'
        ? 'back-from-contact-form'
        : props.contactsExternal
          ? 'back-to-track-outreach'
          : panelView.value === 'contacts'
            ? 'back-to-job-post'
            : 'back-to-saved-contacts',
)
const statusMessage = computed(() =>
    contactSaving.value ? 'Saving outreach…' : starting.value ? 'Starting Agent…' : null,
)
const draftIssue = computed(
    () => draftSaveError.value ?? resultError.value ?? (drafting.value ? issue.value : null),
)
const resizeLabel = computed(() => (props.expanded ? 'Collapse panel' : 'Expand panel'))

watch(
    () => props.active,
    (active, wasActive) => {
        if (wasActive && !active) agentStore.dismissFailedTasks()
    },
)
onBeforeUnmount(() => agentStore.dismissFailedTasks())

watch(
    () => props.post?.id,
    () => {
        panelView.value = taskVisible.value ? (drafting.value ? 'draft' : 'stream') : 'contacts'
    },
)

watch(
    taskId,
    (currentTaskId, previousTaskId) => {
        if (currentTaskId !== null && currentTaskId !== previousTaskId) {
            panelView.value = drafting.value ? 'draft' : 'stream'
        } else if (currentTaskId === null && previousTaskId !== null) {
            panelView.value = contact.value === null ? 'contacts' : 'draft'
        }
    },
    { immediate: true },
)

watch(isActive, (active, wasActive) => {
    if (wasActive && !active && taskVisible.value) {
        panelView.value = drafting.value ? 'draft' : 'stream'
    }
})

watch(contact, (selectedContact) => {
    if (taskVisible.value) {
        return
    }

    if (selectedContact !== null) {
        panelView.value = 'draft'
    } else {
        panelView.value = 'contacts'
    }
})

function resetCopyState() {
    if (copyResetTimer !== null) {
        clearTimeout(copyResetTimer)
        copyResetTimer = null
    }

    copyState.value = 'idle'
}

watch(draft, resetCopyState)
onBeforeUnmount(resetCopyState)

function submitDraftRequest() {
    const post = props.post
    const request = draftRequest.value.trim()

    if (
        post === null ||
        contact.value === null ||
        !draft.value.trim() ||
        !request ||
        isActive.value
    ) {
        return
    }

    void outreachStore
        .requestDraftRevision(post, request, props.description)
        .then((started) => {
            if (started) {
                draftRequest.value = ''
            }
        })
        .catch(() => undefined)
}

function toggleExpanded() {
    if (props.expanded) {
        emit('collapse')
    } else {
        emit('expand')
    }
}

function showContacts() {
    if (!isActive.value) {
        outreachStore.clearInactiveTask()
    }

    if (!taskVisible.value) {
        outreachStore.clearContact()
    }

    if (props.contactsExternal) {
        emit('showViewer')
    } else {
        panelView.value = 'contacts'
    }

    if (props.post === null && !props.contactsExternal) {
        emit('showViewer')
    }

    if (props.expanded) {
        emit('collapse')
    }
}

function goBack() {
    if (view.value === 'form') {
        closeContactForm()
    } else if (panelView.value === 'contacts') {
        emit('showViewer')
    } else {
        showContacts()
    }
}

// A form with no view under it opened from outside the panel.
function closeContactForm() {
    outreachStore.closeContactForm()

    if (props.contactsExternal && panelView.value === 'contacts') {
        emit('showViewer')
    }
}

function showStream(task: string) {
    outreachStore.openTask(task)
    panelView.value = drafting.value ? 'draft' : 'stream'
}

function selectContact(selectedContact: OutreachContact) {
    outreachStore.selectContact(selectedContact)
    panelView.value = 'draft'
}

async function updateMessaged(messaged: boolean) {
    if (contact.value !== null) {
        const updatedContact = await outreachStore
            .updateContactMessaged(contact.value.id, messaged)
            .catch(() => null)

        if (updatedContact !== null) {
            emit('messagedUpdated', updatedContact)
        }
    }
}

async function saveDraft() {
    const savedContact = await outreachStore.saveDraft().catch(() => null)

    if (savedContact !== null) {
        emit('draftSaved', savedContact)
    }
}

async function removeContact() {
    const selectedContact = contact.value

    if (selectedContact === null) {
        return
    }

    const removed = await outreachStore.removeContact(selectedContact.id).catch(() => false)

    if (!removed) {
        return
    }

    emit('contactRemoved', selectedContact.id)

    if (props.contactsExternal) {
        emit('showViewer')
    } else {
        panelView.value = 'contacts'
    }

    if (props.expanded) {
        emit('collapse')
    }
}

async function copyDraft() {
    if (!draft.value.trim()) {
        return
    }

    resetCopyState()

    try {
        await navigator.clipboard.writeText(draft.value)
        copyState.value = 'copied'
        copyResetTimer = setTimeout(() => {
            copyState.value = 'idle'
            copyResetTimer = null
        }, 1000)
    } catch {
        copyState.value = 'failed'
    }
}
</script>

<template>
    <AgentTaskPanel
        v-if="view === 'stream'"
        v-bind="$attrs"
        as="aside"
        :active="props.active"
        :adjacent="adjacent"
        :task-id="taskId"
        eyebrow="Outreach"
        :back-label="backLabel"
        :back-test-id="backTestId"
        :back-mobile-only="backMobileOnly"
        :cancelling="cancelling"
        :running="canCancel"
        :issue="issue"
        :status-message="statusMessage"
        status-test-id="outreach-task-status"
        cancel-test-id="outreach-cancel"
        :retry-available="retryAvailable && props.post !== null"
        retry-test-id="outreach-retry"
        :manual-entry="props.post !== null"
        @back="showContacts"
        @cancel="emit('cancel')"
        @manual-entry="outreachStore.openContactForm(null, taskId ?? undefined)"
        @retry="emit('retry')"
    />

    <BasePanel
        v-else
        v-bind="$attrs"
        as="aside"
        :active="props.active"
        :adjacent="adjacent"
        :eyebrow="view === 'form' ? (contactForm?.contact ? 'Edit' : 'Manual entry') : 'Outreach'"
        :title="view === 'form' ? (contactForm?.contact ? 'Contact' : 'Add contact') : undefined"
        :back-label="backLabel"
        :back-test-id="backTestId"
        :back-mobile-only="backMobileOnly"
        @back="goBack"
    >
        <template v-if="view === 'draft'" #controls>
            <BaseButton
                class="panel-control-desktop"
                preset="icon"
                :tooltip="resizeLabel"
                :aria-label="resizeLabel"
                :aria-expanded="expanded"
                @click="toggleExpanded"
            >
                <ShrinkIcon v-if="expanded" class="panel-control-icon" />
                <ExpandIcon v-else class="panel-control-icon" />
            </BaseButton>
            <BaseButton
                preset="icon"
                tooltip="Edit"
                data-testid="edit-outreach-contact"
                aria-label="Edit contact"
                :disabled="contactUpdating"
                @click="contact && outreachStore.openContactForm(contact)"
            >
                <EditIcon class="panel-control-icon" />
            </BaseButton>
            <BaseButton
                preset="icon"
                tooltip="Remove contact"
                data-testid="remove-outreach-contact"
                aria-label="Remove contact"
                :aria-busy="contactUpdating || undefined"
                :disabled="contactUpdating || isActive"
                @click="removeContact"
            >
                <TrashIcon class="panel-control-icon" />
            </BaseButton>
        </template>

        <OutreachContactForm
            v-if="view === 'form' && contactForm"
            :key="contactForm.contact?.id"
            :contact="contactForm.contact"
            @saved="emit('contactSaved', $event)"
            @cancel="closeContactForm"
        />

        <section v-else class="outreach-panel" aria-label="Outreach">
            <template v-if="view === 'contacts' && !contactsExternal">
                <OutreachContactList
                    :key="post?.id"
                    :contacts="contacts"
                    :error="contactsError"
                    :loading="contactsLoading"
                    :tasks="tasks"
                    @retry="emit('retryContacts')"
                    @select="selectContact"
                    @show-stream="showStream"
                />

                <div class="add-contact-actions">
                    <BaseButton
                        preset="icon"
                        tooltip="Manual entry"
                        data-testid="outreach-manual-entry"
                        aria-label="Manual entry"
                        :disabled="contactsLoading || contactUpdating || contactsError !== null"
                        @click="outreachStore.openContactForm(null)"
                    >
                        <ManualEntryIcon class="panel-control-icon" />
                    </BaseButton>
                    <OutreachDiscoverButton
                        :disabled="contactsLoading || contactUpdating || contactsError !== null"
                        :unavailable="discoveryUnavailable"
                        test-id="discover-another-contact"
                        @click="emit('discover')"
                    />
                </div>
            </template>

            <template v-else-if="view === 'draft' && contact">
                <OutreachDraft
                    :key="contact.id"
                    v-model:draft="draft"
                    v-model:request="draftRequest"
                    :contact="contact"
                    :assistant-reply="assistantReply"
                    :can-save="draftDirty"
                    :running="isActive"
                    :requesting-changes="drafting && isActive"
                    :saving="draftSaving"
                    :copy-state="copyState"
                    :expanded="expanded"
                    :issue="draftIssue"
                    :messaged-error="contactUpdateError"
                    :messaged-updating="contactUpdating"
                    :reconnecting="connectionState === 'reconnecting'"
                    @submit="submitDraftRequest"
                    @copy="copyDraft"
                    @save="saveDraft"
                    @update-messaged="updateMessaged"
                />
            </template>
        </section>
    </BasePanel>
</template>

<style scoped lang="scss">
.outreach-panel {
    display: flex;
    flex-direction: column;
    gap: $space-4;
    height: 100%;
    min-height: 0;
}

.add-contact-actions {
    display: flex;
    gap: $space-3;
    align-items: center;
    align-self: flex-end;
}

.panel-control-desktop {
    display: none;

    @include bp-md-tablet {
        display: inline-flex;
    }
}

.panel-control-icon {
    width: 1.25rem;
    height: 1.25rem;
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.75;
}
</style>
