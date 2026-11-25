<script setup lang="ts">
import {
    APPLICATION_STATUSES,
    type ApplicationArtifactKind,
    type ApplicationStatus,
    type JobPostDetails,
    type OutreachContact,
    type TrackedJobPost,
} from '@job-search-facilitator/core'
import { computed, shallowRef, watch } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDropdown, { type BaseDropdownOption } from '@/components/base/BaseDropdown.vue'
import BasePanel from '@/components/base/BasePanel.vue'
import PanelControls from '@/components/base/PanelControls.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { APPLICATION_STATUS_LABELS } from '@/components/job-posts/job-post-labels'
import JobPostDetailsForm from '@/components/job-posts/JobPostDetailsForm.vue'
import JobPostNotesButton from '@/components/job-posts/JobPostNotesButton.vue'
import OutreachContactList from '@/components/outreach/OutreachContactList.vue'
import OutreachDiscoverButton from '@/components/outreach/OutreachDiscoverButton.vue'
import EditIcon from '@/components/svgs/EditIcon.vue'
import ManualEntryIcon from '@/components/svgs/ManualEntryIcon.vue'
import { applicationArtifactUrl } from '@/services/application-artifacts'
import type { OutreachTaskItem } from '@/stores/outreach'

const props = defineProps<{
    active: boolean
    adjacent: boolean
    backOnDesktop: boolean
    contactError: string | null
    contactUpdatingId: string | null
    entry: TrackedJobPost
    notesOpen: boolean
    outreachContacts: OutreachContact[]
    outreachContactsError: string | null
    outreachContactsLoading: boolean
    outreachDisabled: boolean
    outreachTasks: OutreachTaskItem[]
    recentlyMessagedContactId: string | null
    statusError: string | null
    statusUpdating: boolean
}>()

const emit = defineEmits<{
    addContact: []
    back: []
    /** The user saved edited details. The owner of the entry updates its copy. */
    detailsSaved: [details: JobPostDetails]
    discoverContact: []
    openJobDescription: []
    retryOutreachContacts: []
    selectContact: [contact: OutreachContact]
    showOutreachTask: [taskId: string]
    toggleNotes: []
    updateContact: [contactId: string, responded: boolean]
    updateStatus: [status: ApplicationStatus]
}>()

const statusOptions: BaseDropdownOption[] = APPLICATION_STATUSES.map((status) => ({
    value: status,
    label: APPLICATION_STATUS_LABELS[status],
    tone:
        status === 'hired'
            ? 'success'
            : status === 'rejected'
              ? 'muted'
              : status === 'not-applied'
                ? 'muted'
                : 'default',
}))
const artifactLabels: Record<ApplicationArtifactKind, string> = {
    resume: 'Resume',
    'cover-letter': 'Cover letter',
    'application-page': 'Application snapshot',
}

const statusLabel = computed(() => APPLICATION_STATUS_LABELS[props.entry.post.applicationStatus])
const editing = shallowRef(false)

watch(
    () => props.entry.post.id,
    () => {
        editing.value = false
    },
)

function finishEdit(details: JobPostDetails) {
    editing.value = false
    emit('detailsSaved', details)
}
const formatDate = (value: string) =>
    new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(
        new Date(value),
    )

function selectStatus(value: string) {
    if (APPLICATION_STATUSES.some((status) => status === value)) {
        emit('updateStatus', value as ApplicationStatus)
    }
}
</script>

<template>
    <BasePanel
        as="aside"
        class="tracked-job-panel glass-frame"
        :active="active"
        :adjacent="adjacent"
        :eyebrow="editing ? 'Edit' : undefined"
        :title="editing ? 'Job post' : undefined"
        :back-label="active || backOnDesktop ? 'Back to tracked jobs' : undefined"
        back-test-id="back-to-tracked-jobs"
        :back-mobile-only="!backOnDesktop"
        @back="emit('back')"
    >
        <JobPostDetailsForm
            v-if="editing"
            :post="entry.post"
            :description="entry.jobPostSnapshot?.description ?? null"
            @saved="finishEdit"
            @cancel="editing = false"
        />

        <div
            v-else
            :key="entry.post.id"
            class="tracked-job-content"
            data-testid="tracked-job-detail"
            :data-post-id="entry.post.id"
        >
            <header class="job-heading">
                <span v-if="entry.post.company" class="eyebrow">{{ entry.post.company }}</span>
                <PanelControls class="job-heading-controls">
                    <JobPostNotesButton :open="notesOpen" @click="emit('toggleNotes')" />
                    <BaseButton
                        preset="icon"
                        tooltip="Edit"
                        data-testid="edit-job-post"
                        aria-label="Edit job post"
                        @click="editing = true"
                    >
                        <EditIcon class="control-icon" />
                    </BaseButton>
                </PanelControls>
                <h2>{{ entry.post.roleTitle }}</h2>
                <span v-if="entry.post.location" class="location">{{ entry.post.location }}</span>
            </header>

            <div class="status-row">
                <div>
                    <span class="section-label">Status</span>
                    <strong>{{ statusLabel }}</strong>
                </div>
                <BaseDropdown
                    accessible-label="Application status"
                    test-id="track-application-status"
                    :disabled="statusUpdating"
                    :label="statusUpdating ? 'Saving…' : 'Edit'"
                    :options="statusOptions"
                    @select="selectStatus"
                />
            </div>
            <p v-if="statusError" class="error" role="alert">{{ statusError }}</p>

            <section class="detail-section outreach-section">
                <span class="section-label">Outreach</span>

                <OutreachContactList
                    :contacts="outreachContacts"
                    :error="outreachContactsError"
                    :loading="outreachContactsLoading"
                    :show-filter="false"
                    :show-messaged-status="false"
                    :tasks="outreachTasks"
                    @retry="emit('retryOutreachContacts')"
                    @select="emit('selectContact', $event)"
                    @show-stream="emit('showOutreachTask', $event)"
                >
                    <template #contactActions="{ contact }">
                        <span
                            v-if="contact.id === recentlyMessagedContactId"
                            class="response-status is-messaged"
                            :data-testid="`track-contact-recently-messaged-${contact.id}`"
                        >
                            <span aria-hidden="true">✓</span>
                            Messaged
                        </span>
                        <button
                            v-else-if="contact.messaged"
                            class="response-status response-status-button"
                            :class="{
                                'is-responded': contact.respondedAt !== null,
                                'is-updating': contactUpdatingId === contact.id,
                            }"
                            :data-testid="`track-contact-response-toggle-${contact.id}`"
                            type="button"
                            :aria-pressed="contact.respondedAt !== null"
                            :disabled="contactUpdatingId !== null"
                            @click="emit('updateContact', contact.id, contact.respondedAt === null)"
                        >
                            <LoadingSpinner
                                v-if="contactUpdatingId === contact.id"
                                class="response-spinner"
                            />
                            <template v-if="contactUpdatingId === contact.id">Saving…</template>
                            <template v-else-if="contact.respondedAt !== null">
                                <span aria-hidden="true">✓</span>
                                Responded
                            </template>
                            <template v-else>Mark as responded</template>
                        </button>
                    </template>
                </OutreachContactList>
                <p v-if="contactError" class="error" role="alert">{{ contactError }}</p>
                <div class="add-contact-actions">
                    <BaseButton
                        preset="icon"
                        tooltip="Manual entry"
                        data-testid="track-manual-entry"
                        aria-label="Manual entry"
                        :disabled="outreachDisabled"
                        @click="emit('addContact')"
                    >
                        <ManualEntryIcon class="control-icon" />
                    </BaseButton>
                    <OutreachDiscoverButton
                        :disabled="outreachDisabled"
                        :unavailable="entry.post.company === null"
                        test-id="track-discover-contact"
                        @click="emit('discoverContact')"
                    />
                </div>
            </section>

            <section class="detail-section activity-section">
                <span class="section-label">Activity</span>
                <ol v-if="entry.activities.length" class="activity-list">
                    <li v-for="activity in entry.activities" :key="activity.id">
                        <time :datetime="activity.occurredAt">{{
                            formatDate(activity.occurredAt)
                        }}</time>
                        <a
                            v-if="activity.sourceUrl"
                            :href="activity.sourceUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {{ activity.summary }} ↗
                        </a>
                        <span v-else>{{ activity.summary }}</span>
                    </li>
                </ol>
                <p v-else class="empty-copy">No activity recorded.</p>
            </section>

            <div class="artifact-actions">
                <BaseButton
                    v-if="entry.jobPostSnapshot"
                    data-testid="view-job-description"
                    preset="artifact"
                    @click="emit('openJobDescription')"
                >
                    Job description ↗
                </BaseButton>
                <div class="application-artifact-actions">
                    <BaseButton
                        v-for="artifact in entry.applicationArtifacts"
                        :key="artifact.kind"
                        as="a"
                        :data-testid="`view-${artifact.kind}-artifact`"
                        preset="primary"
                        :href="applicationArtifactUrl(entry.post.id, artifact.kind)"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="`Open ${artifactLabels[artifact.kind]} ${artifact.fileName} in a new tab`"
                    >
                        {{ artifactLabels[artifact.kind] }} ↗
                    </BaseButton>
                </div>
            </div>
        </div>
    </BasePanel>
</template>

<style scoped lang="scss">
.tracked-job-content {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: $space-4;
    min-height: 0;
    padding-bottom: $space-5;
    overflow-y: auto;
}

// The controls share the first row of the heading. With no company, that row is the role.
.job-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: $space-1 $space-3;

    h2 {
        margin: 0;
        font-size: clamp(1.5rem, 3vw, 2rem);
        line-height: 1.15;
    }

    .eyebrow ~ h2 {
        grid-column: 1 / -1;
    }
}

.job-heading-controls {
    grid-row: 1;
    grid-column: 2;
    align-self: start;
}

// Beside the role, the controls keep their full height.
.job-heading .job-heading-controls:first-child {
    margin-block: 0;
}

.eyebrow,
.section-label {
    color: $color-signal-light;
    font-family: $font-family-mono;
    font-size: 0.6875rem;
    font-weight: 650;
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.location,
.empty-copy {
    color: $color-ink-muted;
}

.location {
    grid-column: 1 / -1;
}

.status-row {
    display: flex;
    gap: $space-3;
    align-items: center;
    justify-content: space-between;
}

.status-row > div,
.detail-section {
    display: grid;
    gap: $space-1;
}

.detail-section {
    padding: $space-4;
    background: $color-ink-alpha-5;
    border: 1px solid $color-signal-light-alpha-18;
    border-radius: $radius-md;
}

.outreach-section {
    gap: $space-3;
}

.control-icon {
    width: 1.25rem;
    height: 1.25rem;
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.75;
}

.add-contact-actions {
    display: flex;
    gap: $space-3;
    align-items: center;
    justify-self: end;
}

.artifact-actions {
    display: flex;
    flex-wrap: wrap;
    gap: $space-2;
    align-items: flex-start;
    justify-content: space-between;
    margin-top: auto;
}

.application-artifact-actions {
    display: flex;
    flex-wrap: wrap;
    gap: $space-2;
    justify-content: flex-end;
}

.activity-list {
    display: grid;
    gap: $space-3;
    padding: 0;
    margin: $space-2 0 0;
    list-style: none;
}

.response-status {
    display: inline-flex;
    width: fit-content;
    gap: $space-1;
    align-items: center;
    padding: $space-1 $space-2;
    color: $color-ink-secondary;
    font-family: $font-family-mono;
    font-size: 0.6875rem;
    line-height: 1.25;
    background: transparent;
    border: 1px solid $color-ink-alpha-50;
    border-radius: $radius-full;

    &.is-messaged,
    &.is-responded {
        color: lighten-color($color-green-600, 35%);
        background: $color-green-600-alpha-25;
        border-color: $color-green-600-alpha-55;
    }
}

.response-status-button {
    cursor: pointer;

    &:not(.is-responded):hover:not(:disabled) {
        color: $color-ink;
        border-color: $color-signal-light-alpha-50;
    }

    &.is-updating {
        cursor: wait;
        opacity: 0.7;
    }
}

.response-spinner {
    width: 0.6875rem;
    height: 0.6875rem;
    border-width: 1.5px;
}

.activity-list li {
    display: grid;
    grid-template-columns: 6rem minmax(0, 1fr);
    gap: $space-3;
    font-size: 0.875rem;
}

.activity-list time {
    color: $color-ink-muted;
    font-size: 0.75rem;
}

.activity-list a {
    color: $color-signal-light;
}

.error {
    margin: 0;
    color: lighten-color($color-red-600, 20%);
    font-size: 0.8125rem;
}
</style>
