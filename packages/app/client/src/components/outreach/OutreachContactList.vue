<script setup lang="ts">
import type { OutreachContact } from '@job-search-facilitator/core'
import { computed, shallowRef, watch } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDropdown, { type BaseDropdownOption } from '@/components/base/BaseDropdown.vue'
import { readSessionStorage, writeSessionStorage } from '@/services/session-storage'
import type { OutreachTaskItem } from '@/stores/outreach'

import OutreachContactCard from './OutreachContactCard.vue'

type OutreachContactFilter = 'all' | 'messaged' | 'not-messaged'

const contactFilterOptions: BaseDropdownOption[] = [
    { value: 'all', label: 'All' },
    { value: 'messaged', label: 'Messaged', tone: 'success' },
    { value: 'not-messaged', label: 'Not Messaged', tone: 'muted' },
]

const isContactFilter = (value: string): value is OutreachContactFilter =>
    contactFilterOptions.some((option) => option.value === value)
const contactFilterStorageKey = 'job-search-facilitator:outreach-contact-filter'
const storedContactFilter = readSessionStorage(contactFilterStorageKey)

const props = withDefaults(
    defineProps<{
        contacts: OutreachContact[]
        error: string | null
        loading: boolean
        showFilter?: boolean
        showMessagedStatus?: boolean
        tasks: OutreachTaskItem[]
    }>(),
    {
        showFilter: true,
        showMessagedStatus: true,
    },
)

const emit = defineEmits<{
    select: [contact: OutreachContact]
    showStream: [taskId: string]
    retry: []
}>()

defineSlots<{
    contactActions?: (props: { contact: OutreachContact }) => unknown
}>()

const contactFilter = shallowRef<OutreachContactFilter>(
    storedContactFilter !== null && isContactFilter(storedContactFilter)
        ? storedContactFilter
        : 'all',
)
watch(contactFilter, (filter) => writeSessionStorage(contactFilterStorageKey, filter))
const filteredContacts = computed(() => {
    if (contactFilter.value === 'all') {
        return props.contacts
    }

    const messaged = contactFilter.value === 'messaged'
    return props.contacts.filter((contact) => contact.messaged === messaged)
})
const contactFilterLabel = computed(
    () => contactFilterOptions.find(({ value }) => value === contactFilter.value)?.label ?? 'All',
)

function selectContactFilter(value: string) {
    if (isContactFilter(value)) {
        contactFilter.value = value
    }
}
</script>

<template>
    <section
        class="contact-history"
        data-testid="outreach-contact-list"
        aria-labelledby="contact-history-title"
    >
        <div class="contact-history-heading">
            <div class="contact-history-summary">
                <h2 id="contact-history-title" class="contact-history-title">Saved contacts</h2>
                <span class="contact-history-count">{{ filteredContacts.length }}</span>
            </div>
            <BaseDropdown
                v-if="showFilter"
                class="contact-filter-dropdown"
                accessible-label="Filter saved contacts"
                test-id="contact-filter"
                :disabled="loading || contacts.length === 0"
                :options="contactFilterOptions"
                :label="contactFilterLabel"
                @select="selectContactFilter"
            />
        </div>

        <ul
            v-if="tasks.length > 0 || (!loading && !error && filteredContacts.length > 0)"
            class="contact-list"
        >
            <li v-for="task in tasks" :key="task.taskId">
                <OutreachContactCard
                    selectable
                    :task="task"
                    @select="emit('showStream', task.taskId)"
                />
            </li>
            <template v-if="!loading && !error">
                <li v-for="savedContact in filteredContacts" :key="savedContact.id">
                    <OutreachContactCard
                        :contact="savedContact"
                        selectable
                        :show-messaged-status="showMessagedStatus"
                        @select="emit('select', savedContact)"
                    >
                        <template v-if="$slots.contactActions" #actions>
                            <slot name="contactActions" :contact="savedContact" />
                        </template>
                    </OutreachContactCard>
                </li>
            </template>
        </ul>

        <p
            v-if="loading"
            class="contact-history-empty"
            data-testid="outreach-contacts-loading"
            role="status"
        >
            Loading saved contacts…
        </p>

        <template v-else-if="error">
            <p class="contact-history-error" data-testid="outreach-contacts-error" role="alert">
                {{ error }}
            </p>
            <BaseButton data-testid="outreach-contacts-retry" preset="text" @click="emit('retry')">
                Retry
            </BaseButton>
        </template>

        <p
            v-else-if="filteredContacts.length === 0 && contacts.length > 0"
            class="contact-history-empty"
        >
            No contacts match this filter.
        </p>
        <p v-else-if="contacts.length === 0 && tasks.length === 0" class="contact-history-empty">
            No saved contacts yet. Find one with Agent, or add one by manual entry.
        </p>
    </section>
</template>

<style scoped lang="scss">
.contact-history {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: $space-3;
    min-height: 0;
}

.contact-history-heading {
    display: flex;
    flex-wrap: wrap;
    gap: $space-3;
    align-items: center;
    justify-content: space-between;
}

.contact-history-summary {
    display: flex;
    gap: $space-2;
    align-items: baseline;
}

.contact-history-title {
    margin: 0;
    font-size: 1rem;
}

.contact-history-count {
    color: $color-ink-muted;
    font-size: 0.75rem;
}

.contact-filter-dropdown {
    min-width: 7rem;
    margin-left: auto;
    font-size: 0.75rem;
}

.contact-list {
    display: grid;
    gap: $space-3;
    min-height: 0;
    padding: 0;
    margin: 0;
    overflow-y: auto;
    list-style: none;
}

.contact-history-empty,
.contact-history-error {
    margin: 0;
    font-size: 0.875rem;
}

.contact-history-empty {
    color: $color-ink-muted;
}

.contact-history-error {
    color: lighten-color($color-red-600, 20%);
}
</style>
