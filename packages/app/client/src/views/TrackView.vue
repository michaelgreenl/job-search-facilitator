<script setup lang="ts">
import {
    type ApplicationStatus,
    type JobPostDetails,
    type OutreachContact,
    type TrackedJobPost,
} from '@job-search-facilitator/core'
import { storeToRefs } from 'pinia'
import { computed, onMounted, shallowRef, watch } from 'vue'
import PanelSplit from '@/components/base/PanelSplit.vue'
import JobPostListPanel from '@/components/job-posts/JobPostListPanel.vue'
import JobPostNotesPanel from '@/components/job-posts/JobPostNotesPanel.vue'
import OutreachPanel from '@/components/outreach/OutreachPanel.vue'
import JobDescriptionPanel from '@/components/track/JobDescriptionPanel.vue'
import TrackedJobPostPanel from '@/components/track/TrackedJobPostPanel.vue'
import { router } from '@/router'
import { fetchTrackedPosts } from '@/services/job-posts'
import { updateOutreachContact } from '@/services/outreach'
import { readSessionStorage, writeSessionStorage } from '@/services/session-storage'
import { useOutreachStore } from '@/stores/outreach'
import { usePostStore } from '@/stores/post'

type ActivePanel = 'description' | 'detail' | 'notes' | 'outreach' | 'posts'
type PostFilter = 'open' | 'active' | 'closed' | 'awaiting-replies' | 'outreach-responses'
const selectedPostStorageKey = 'job-search-facilitator:track-selected-post'

const postStore = usePostStore()
const outreachStore = useOutreachStore()
const {
    contact: outreachContact,
    contactForm: outreachContactForm,
    contacts: outreachContacts,
    contactsError: outreachContactsError,
    contactsLoading: outreachContactsLoading,
    postId: outreachPostId,
    taskPostIds: outreachTaskPostIds,
    tasks: outreachTasks,
    taskVisible: outreachTaskVisible,
} = storeToRefs(outreachStore)
const initialOutreachPostId = outreachTaskVisible.value ? outreachPostId.value : null
const entries = shallowRef<TrackedJobPost[]>([])
const postFilter = shallowRef<PostFilter>('open')
const selectedPostId = shallowRef<string | null>(
    initialOutreachPostId ?? readSessionStorage(selectedPostStorageKey),
)
const activePanel = shallowRef<ActivePanel>(initialOutreachPostId === null ? 'posts' : 'outreach')
const outreachExpanded = shallowRef(false)
const loading = shallowRef(true)
const error = shallowRef<string | null>(null)
const statusUpdatingPostId = shallowRef<string | null>(null)
const statusError = shallowRef<string | null>(null)
const contactUpdatingId = shallowRef<string | null>(null)
const contactError = shallowRef<string | null>(null)
const recentlyMessagedContactId = shallowRef<string | null>(null)
let loadRevision = 0

const isClosedApplication = ({ applicationStatus }: TrackedJobPost['post']) =>
    applicationStatus === 'rejected' || applicationStatus === 'hired'
const isAwaitingOutreachResponse = ({ messaged, respondedAt }: OutreachContact) =>
    messaged && respondedAt === null
const openEntries = computed(() => entries.value.filter(({ post }) => !isClosedApplication(post)))
const filteredEntries = computed(() => {
    if (postFilter.value === 'active') {
        return openEntries.value.filter(({ post }) =>
            ['awaiting-response', 'interviewing'].includes(post.applicationStatus),
        )
    }

    if (postFilter.value === 'closed') {
        return entries.value.filter(({ post }) => isClosedApplication(post))
    }

    if (postFilter.value === 'awaiting-replies') {
        return openEntries.value.filter(({ contacts }) => contacts.some(isAwaitingOutreachResponse))
    }

    if (postFilter.value === 'outreach-responses') {
        return openEntries.value.filter(({ contacts }) =>
            contacts.some(({ respondedAt }) => respondedAt !== null),
        )
    }

    return openEntries.value
})
const selectedEntry = computed(
    () => filteredEntries.value.find(({ post }) => post.id === selectedPostId.value) ?? null,
)
const trackedPosts = computed(() => filteredEntries.value.map(({ post }) => post))
const outreachResponsePostIds = computed(() =>
    entries.value.flatMap(({ contacts, post }) =>
        contacts.some(({ respondedAt }) => respondedAt !== null) ? [post.id] : [],
    ),
)
const statusUpdating = computed(
    () =>
        statusUpdatingPostId.value !== null && statusUpdatingPostId.value === selectedPostId.value,
)
const selectedContactUpdatingId = computed(() =>
    outreachContacts.value.some(({ id }) => id === contactUpdatingId.value)
        ? contactUpdatingId.value
        : null,
)
const outreachDisabled = computed(
    () =>
        selectedEntry.value === null ||
        outreachContactsLoading.value ||
        outreachStore.isPostBusy(selectedEntry.value.post.id) ||
        outreachContactsError.value !== null,
)
const activeApplications = computed(
    () =>
        entries.value.filter(({ post }) =>
            ['awaiting-response', 'interviewing'].includes(post.applicationStatus),
        ).length,
)
const closedApplications = computed(
    () =>
        entries.value.filter(({ post }) => ['rejected', 'hired'].includes(post.applicationStatus))
            .length,
)
const pendingOutreach = computed(() =>
    openEntries.value.reduce(
        (count, { contacts }) => count + contacts.filter(isAwaitingOutreachResponse).length,
        0,
    ),
)
const outreachResponses = computed(() =>
    openEntries.value.reduce(
        (count, { contacts }) =>
            count + contacts.filter(({ respondedAt }) => respondedAt !== null).length,
        0,
    ),
)
const trackStats = computed(
    () =>
        [
            {
                filter: 'active',
                testId: 'active-application-count',
                label: 'Active applications',
                count: activeApplications.value,
            },
            {
                filter: 'closed',
                testId: 'closed-application-count',
                label: 'Closed applications',
                count: closedApplications.value,
            },
            {
                filter: 'awaiting-replies',
                testId: 'pending-outreach-count',
                label: 'Awaiting replies',
                count: pendingOutreach.value,
            },
            {
                filter: 'outreach-responses',
                testId: 'outreach-response-count',
                label: 'Outreach responses',
                count: outreachResponses.value,
            },
        ] as const,
)
watch(filteredEntries, (currentEntries) => {
    if (currentEntries.some(({ post }) => post.id === selectedPostId.value)) {
        return
    }

    selectedPostId.value = currentEntries[0]?.post.id ?? null

    if (selectedPostId.value === null) {
        activePanel.value = 'posts'
    }
})

watch(selectedPostId, (postId) => writeSessionStorage(selectedPostStorageKey, postId))

watch([activePanel, outreachContact], ([panel, contact]) => {
    if (
        recentlyMessagedContactId.value !== null &&
        (panel !== 'outreach' || contact?.id !== recentlyMessagedContactId.value)
    ) {
        recentlyMessagedContactId.value = null
    }
})

watch(
    selectedEntry,
    (entry, previousEntry) => {
        if (entry === null) {
            return
        }

        const postChanged = previousEntry?.post.id !== entry.post.id

        if (outreachPostId.value !== entry.post.id) {
            outreachStore.openForPost(entry.post.id, null)
        }

        outreachStore.setContactsForPost(entry.post.id, entry.contacts)

        if (
            postChanged &&
            activePanel.value === 'outreach' &&
            !outreachTaskVisible.value &&
            outreachContact.value === null
        ) {
            activePanel.value = 'detail'
        }
    },
    { immediate: true },
)

async function loadTrackedPosts(showLoading = true) {
    const revision = ++loadRevision

    if (showLoading) {
        loading.value = true
    }
    error.value = null

    try {
        const tracked = await fetchTrackedPosts()

        if (revision !== loadRevision) {
            return true
        }

        entries.value = tracked.map((entry) => ({
            ...entry,
            post: postStore.upsertPost(entry.post),
        }))
        return true
    } catch (requestError) {
        if (revision === loadRevision) {
            error.value =
                requestError instanceof Error ? requestError.message : 'Could not load tracked jobs'
            return false
        }

        return true
    } finally {
        if (revision === loadRevision) {
            loading.value = false
        }
    }
}

function selectPost(postId: string) {
    selectedPostId.value = postId
    statusError.value = null
    contactError.value = null
    outreachExpanded.value = false
    activePanel.value = 'detail'
}

/** Opens the post that a notification links to, in the filter that lists it. */
async function openLinkedPost(postId: string) {
    void router.replace({ name: 'track' })

    if (!(await loadTrackedPosts(entries.value.length === 0))) {
        return
    }

    const entry = entries.value.find(({ post }) => post.id === postId)

    if (entry !== undefined) {
        postFilter.value = isClosedApplication(entry.post) ? 'closed' : 'open'
        selectPost(postId)
    }
}

function selectPostFilter(filter: Exclude<PostFilter, 'open'>) {
    postFilter.value = postFilter.value === filter ? 'open' : filter
}

function showTrackedDetail() {
    outreachExpanded.value = false
    activePanel.value = selectedEntry.value === null ? 'posts' : 'detail'
}

function handleMessagedUpdate(contact: OutreachContact) {
    recentlyMessagedContactId.value = contact.messaged ? contact.id : null
}

function handleContactRemoved() {
    recentlyMessagedContactId.value = null
    void loadTrackedPosts(false)
}

// Keeps a contact that the outreach panel saved: a new draft, edited details, or a new contact.
function saveEntryContact(contact: OutreachContact) {
    entries.value = entries.value.map((entry) =>
        entry.post.id === contact.jobPostId
            ? {
                  ...entry,
                  contacts: entry.contacts.some(({ id }) => id === contact.id)
                      ? entry.contacts.map((savedContact) =>
                            savedContact.id === contact.id ? contact : savedContact,
                        )
                      : [contact, ...entry.contacts],
              }
            : entry,
    )
}

function saveEditedDetails({ post, jobPostSnapshot }: JobPostDetails) {
    entries.value = entries.value.map((entry) =>
        entry.post.id === post.id ? { ...entry, jobPostSnapshot } : entry,
    )
}

function selectOutreachContact(contact: OutreachContact) {
    const entry = selectedEntry.value

    if (entry === null) {
        return
    }

    if (outreachPostId.value !== entry.post.id) {
        outreachStore.openForPost(entry.post.id, null)
        outreachStore.setContactsForPost(entry.post.id, entry.contacts)
    }

    outreachStore.selectContact(contact)
    outreachExpanded.value = false
    activePanel.value = 'outreach'
}

function showOutreachTask(taskId: string) {
    if (outreachStore.openTask(taskId)) {
        outreachExpanded.value = false
        activePanel.value = 'outreach'
    }
}

/** Opens the outreach panel for the selected post. Returns the post when outreach can start. */
function openOutreachPanel() {
    const entry = selectedEntry.value

    if (entry === null || outreachDisabled.value) {
        return null
    }

    if (outreachPostId.value !== entry.post.id) {
        outreachStore.openForPost(entry.post.id, null)
        outreachStore.setContactsForPost(entry.post.id, entry.contacts)
    }

    outreachExpanded.value = false
    activePanel.value = 'outreach'
    return entry.post
}

async function discoverContact() {
    const post = openOutreachPanel()

    if (post !== null) {
        await outreachStore.startContactDiscovery(post).catch(() => false)
    }
}

function addContact() {
    if (openOutreachPanel() !== null) {
        outreachStore.openContactForm(null)
    }
}

async function cancelOutreach() {
    await outreachStore.cancelActiveTask(false).catch(() => false)
}

async function retryOutreach() {
    const entry = selectedEntry.value

    if (entry === null) {
        return
    }

    const retry =
        outreachContactsError.value === null
            ? outreachStore.retryTask(entry.post)
            : outreachStore.restoreTaskContext()
    await retry.catch(() => false)
}

async function retryOutreachContacts() {
    const entry = selectedEntry.value

    if (entry !== null) {
        await outreachStore.fetchContacts(entry.post.id).catch(() => null)
    }
}

function expandOutreach() {
    outreachExpanded.value = true
    activePanel.value = 'outreach'
}

function collapseOutreach() {
    outreachExpanded.value = false
    activePanel.value = 'outreach'
}

function toggleNotes() {
    outreachExpanded.value = false
    activePanel.value = activePanel.value === 'notes' ? 'detail' : 'notes'
}

function openJobDescription() {
    if (selectedEntry.value?.jobPostSnapshot) {
        activePanel.value = 'description'
    }
}

async function updateApplicationStatus(status: ApplicationStatus) {
    const entry = selectedEntry.value

    if (entry === null || statusUpdatingPostId.value !== null) {
        return
    }

    statusUpdatingPostId.value = entry.post.id
    statusError.value = null

    try {
        await postStore.updatePost(entry.post.id, { applicationStatus: status })
        if (!(await loadTrackedPosts(false))) {
            throw new Error(error.value ?? 'Could not refresh tracked jobs')
        }
    } catch (requestError) {
        if (selectedPostId.value === entry.post.id) {
            statusError.value =
                requestError instanceof Error ? requestError.message : 'Could not update status'
        }
    } finally {
        if (statusUpdatingPostId.value === entry.post.id) {
            statusUpdatingPostId.value = null
        }
    }
}

async function updateContact(contactId: string, responded: boolean) {
    const entry = selectedEntry.value

    if (entry === null || contactUpdatingId.value !== null) {
        return
    }

    contactUpdatingId.value = contactId
    contactError.value = null

    try {
        await updateOutreachContact(entry.post.id, contactId, { responded })
        if (!(await loadTrackedPosts(false))) {
            throw new Error(error.value ?? 'Could not refresh tracked jobs')
        }
    } catch (requestError) {
        if (selectedPostId.value === entry.post.id) {
            contactError.value =
                requestError instanceof Error
                    ? requestError.message
                    : 'Could not update outreach status'
        }
    } finally {
        if (contactUpdatingId.value === contactId) {
            contactUpdatingId.value = null
        }
    }
}

onMounted(() => {
    if (outreachTaskPostIds.value.length > 0) {
        void outreachStore.restoreTaskContext()
    }

    const linkedPostId = router.currentRoute.value.query.post
    void (typeof linkedPostId === 'string' ? openLinkedPost(linkedPostId) : loadTrackedPosts())
})

watch(
    () => router.currentRoute.value.query.post,
    (postId) => {
        if (typeof postId === 'string') {
            void openLinkedPost(postId)
        }
    },
)
</script>

<template>
    <PanelSplit as="section" class="track-layout" aria-label="Application tracking">
        <JobPostListPanel
            class="track-panel track-post-list glass-frame"
            data-testid="track-posts-panel"
            :active="activePanel === 'posts'"
            :adjacent="activePanel === 'detail'"
            eyebrow="Track"
            title="Applications"
            title-tag="h1"
            :posts="trackedPosts"
            :selected-post-id="selectedPostId"
            :loading="loading"
            :error="error"
            :empty-message="
                entries.length
                    ? postFilter === 'open'
                        ? 'No open applications to track.'
                        : 'No applications match this filter.'
                    : 'No applied or contacted job posts to track.'
            "
            loading-message="Loading tracked jobs…"
            show-application-status
            :outreach-response-post-ids="outreachResponsePostIds"
            @select="selectPost"
            @retry="loadTrackedPosts"
        >
            <template #summary>
                <div class="track-stats">
                    <button
                        v-for="stat in trackStats"
                        :key="stat.filter"
                        :data-testid="stat.testId"
                        :data-count="stat.count"
                        :aria-pressed="postFilter === stat.filter"
                        type="button"
                        @click="selectPostFilter(stat.filter)"
                    >
                        <span>{{ stat.label }}</span>
                        <strong>{{ stat.count }}</strong>
                    </button>
                </div>
            </template>
        </JobPostListPanel>

        <TrackedJobPostPanel
            v-if="selectedEntry"
            class="track-panel"
            :active="activePanel === 'detail'"
            :adjacent="
                activePanel === 'posts' ||
                activePanel === 'description' ||
                activePanel === 'notes' ||
                (activePanel === 'outreach' && !outreachExpanded)
            "
            :back-on-desktop="
                activePanel === 'description' ||
                activePanel === 'notes' ||
                (activePanel === 'outreach' && !outreachExpanded)
            "
            :contact-error="contactError"
            :contact-updating-id="selectedContactUpdatingId"
            :entry="selectedEntry"
            :notes-open="activePanel === 'notes'"
            :outreach-contacts="outreachContacts"
            :outreach-contacts-error="outreachContactsError"
            :outreach-contacts-loading="outreachContactsLoading"
            :outreach-disabled="outreachDisabled"
            :outreach-tasks="outreachTasks"
            :recently-messaged-contact-id="recentlyMessagedContactId"
            :status-error="statusError"
            :status-updating="statusUpdating"
            @add-contact="addContact"
            @back="activePanel = 'posts'"
            @details-saved="saveEditedDetails"
            @discover-contact="discoverContact"
            @open-job-description="openJobDescription"
            @retry-outreach-contacts="retryOutreachContacts"
            @select-contact="selectOutreachContact"
            @show-outreach-task="showOutreachTask"
            @toggle-notes="toggleNotes"
            @update-contact="updateContact"
            @update-status="updateApplicationStatus"
        />

        <JobDescriptionPanel
            v-if="selectedEntry?.jobPostSnapshot"
            class="track-panel track-description"
            :active="activePanel === 'description'"
            :post="selectedEntry.post"
            :snapshot="selectedEntry.jobPostSnapshot"
            @back="activePanel = 'detail'"
        />

        <JobPostNotesPanel
            v-if="selectedEntry"
            :key="selectedEntry.post.id"
            class="track-panel track-notes glass-frame"
            data-testid="track-notes-panel"
            :active="activePanel === 'notes'"
            :adjacent="false"
            :post="selectedEntry.post"
            @back="activePanel = 'detail'"
        />

        <OutreachPanel
            v-if="selectedEntry && (outreachTaskVisible || outreachContact || outreachContactForm)"
            class="track-panel track-outreach glass-frame"
            data-testid="track-outreach-panel"
            :active="activePanel === 'outreach'"
            :adjacent="false"
            :post="selectedEntry.post"
            :description="selectedEntry.jobPostSnapshot?.description ?? null"
            :expanded="outreachExpanded"
            contacts-external
            @cancel="cancelOutreach"
            @collapse="collapseOutreach"
            @contact-removed="handleContactRemoved"
            @contact-saved="saveEntryContact"
            @draft-saved="saveEntryContact"
            @expand="expandOutreach"
            @messaged-updated="handleMessagedUpdate"
            @retry="retryOutreach"
            @show-viewer="showTrackedDetail"
        />
    </PanelSplit>
</template>

<style scoped lang="scss">
.track-layout {
    display: flex;
    flex: 1;
    gap: $space-4;
    max-height: calc(100dvh - $app-header-height - ($space-3 * 3));
    min-height: 0;
}

.track-panel {
    min-width: 0;
}

.track-post-list {
    @include bp-md-tablet {
        max-width: 36rem;
    }
}

.track-description {
    flex: 1.2;
}

.track-notes {
    padding: $space-5;
}

.track-outreach {
    padding: $space-5;
    overflow: hidden;
}

.track-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: $space-1 $space-4;
    margin: 0;

    button {
        position: relative;
        display: flex;
        width: 100%;
        gap: $space-2;
        align-items: baseline;
        justify-content: space-between;
        min-width: 0;
        padding: $space-1 0;
        color: inherit;
        font: inherit;
        text-align: left;
        background: transparent;
        border: 0;
        border-bottom: 1px solid $color-ink-alpha-9;
        cursor: pointer;

        &::after {
            position: absolute;
            right: 0;
            bottom: -1px;
            left: 0;
            height: 1px;
            content: '';
            background: $color-signal-light;
            transform: scaleX(0);
            transition: transform 200ms ease;
        }

        &[aria-pressed='true']::after {
            transform: scaleX(1);
        }
    }

    span {
        color: $color-ink-muted;
        font-size: 0.6875rem;
    }

    button:hover span,
    button:focus-visible span {
        color: $color-ink;
    }

    strong {
        flex: none;
        font-size: 0.9375rem;
        font-weight: 650;
    }
}
</style>
