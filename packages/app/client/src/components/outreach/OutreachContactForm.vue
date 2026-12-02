<script setup lang="ts">
import {
    outreachContactDetailsInputSchema,
    type OutreachContact,
} from '@job-search-facilitator/core'
import BaseField from '@/components/base/BaseField.vue'
import BaseForm from '@/components/base/BaseForm.vue'
import { useDetailsForm } from '@/composables/useDetailsForm'
import { useOutreachStore } from '@/stores/outreach'

const props = defineProps<{
    /** The contact to edit. Null adds a contact. */
    contact: OutreachContact | null
}>()

const emit = defineEmits<{
    saved: [contact: OutreachContact]
    cancel: []
}>()

const outreachStore = useOutreachStore()
const { form, fieldErrors, saving, error, save } = useDetailsForm({
    initial: {
        personName: props.contact?.personName,
        personTitle: props.contact?.personTitle,
        profileUrl: props.contact?.profileUrl,
        email: props.contact?.email,
        phone: props.contact?.phone,
        relevanceRationale: props.contact?.relevanceRationale,
    },
    schema: outreachContactDetailsInputSchema,
    messages: {
        personName: 'Enter a name.',
        profileUrl:
            'Enter a LinkedIn profile address. It starts with https://www.linkedin.com/in/.',
        email: 'Enter a complete email address.',
        phone: 'Enter a phone number, for example +1 555 123 4567.',
    },
    save: (details) => outreachStore.saveContactForm(details),
    failure: 'Could not save the contact',
})

async function submit() {
    const contact = await save()

    if (contact !== null) {
        emit('saved', contact)
    }
}
</script>

<template>
    <BaseForm
        test-id="outreach-contact"
        :saving="saving"
        :error="error"
        @submit="submit"
        @cancel="emit('cancel')"
    >
        <BaseField
            v-model="form.personName"
            label="Name"
            test-id="outreach-contact-name"
            required
            autofocus
            :maxlength="500"
            :error="fieldErrors.personName"
            :disabled="saving"
        />
        <BaseField
            v-model="form.personTitle"
            label="Title"
            test-id="outreach-contact-title"
            :maxlength="500"
            :disabled="saving"
        />
        <BaseField
            v-model="form.profileUrl"
            label="LinkedIn profile URL"
            test-id="outreach-contact-profile-url"
            type="url"
            :maxlength="4096"
            :error="fieldErrors.profileUrl"
            :disabled="saving"
        />
        <BaseField
            v-model="form.email"
            label="Email"
            test-id="outreach-contact-email"
            type="email"
            :maxlength="320"
            :error="fieldErrors.email"
            :disabled="saving"
        />
        <BaseField
            v-model="form.phone"
            label="Phone"
            test-id="outreach-contact-phone"
            type="tel"
            :maxlength="50"
            :error="fieldErrors.phone"
            :disabled="saving"
        />
        <BaseField
            v-model="form.relevanceRationale"
            label="Why this contact"
            multiline
            :maxlength="5000"
            :disabled="saving"
        />
    </BaseForm>
</template>
