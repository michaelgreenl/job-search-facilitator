<script setup lang="ts">
import {
    jobPostDetailsInputSchema,
    type JobPost,
    type JobPostDetails,
} from '@job-search-facilitator/core'
import BaseField from '@/components/base/BaseField.vue'
import BaseForm from '@/components/base/BaseForm.vue'
import { useDetailsForm } from '@/composables/useDetailsForm'
import { usePostStore } from '@/stores/post'

const props = defineProps<{
    /** The post to edit. Null adds a post. */
    post: JobPost | null
    description: string | null
    /** Fills the job post URL of a new post. */
    initialUrl?: string | null
}>()

const emit = defineEmits<{
    saved: [details: JobPostDetails]
    cancel: []
}>()

const urlError = 'Enter a complete http or https address.'
const postStore = usePostStore()
const { form, fieldErrors, saving, error, save } = useDetailsForm({
    initial: {
        roleTitle: props.post?.roleTitle,
        company: props.post?.company,
        location: props.post?.location,
        compensation: props.post?.compensation,
        techStack: props.post?.techStack,
        postSource: props.post?.postSource,
        postUrl: props.post?.postUrl ?? props.initialUrl,
        applicationUrl: props.post?.applicationUrl,
        description: props.description,
    },
    schema: jobPostDetailsInputSchema,
    messages: { roleTitle: 'Enter a role title.', postUrl: urlError, applicationUrl: urlError },
    save: (details): Promise<JobPostDetails> =>
        props.post === null
            ? postStore.addManualPost(details)
            : postStore.savePostDetails(props.post.id, details),
    failure: 'Could not save the job post',
})

async function submit() {
    const details = await save()

    if (details !== null) {
        emit('saved', details)
    }
}
</script>

<template>
    <BaseForm
        test-id="job-post-details"
        :saving="saving"
        :error="error"
        @submit="submit"
        @cancel="emit('cancel')"
    >
        <BaseField
            v-model="form.roleTitle"
            label="Role title"
            test-id="job-post-role-title"
            required
            autofocus
            :maxlength="500"
            :error="fieldErrors.roleTitle"
            :disabled="saving"
        />
        <div class="details-row">
            <BaseField
                v-model="form.company"
                label="Company"
                test-id="job-post-company"
                :maxlength="500"
                :disabled="saving"
            />
            <BaseField
                v-model="form.location"
                label="Location"
                :maxlength="500"
                :disabled="saving"
            />
        </div>
        <div class="details-row">
            <BaseField
                v-model="form.compensation"
                label="Compensation"
                :maxlength="500"
                :disabled="saving"
            />
            <BaseField
                v-model="form.postSource"
                label="Source"
                placeholder="LinkedIn, company site"
                :maxlength="500"
                :disabled="saving"
            />
        </div>
        <BaseField
            v-model="form.techStack"
            label="Tech stack"
            :maxlength="2000"
            :disabled="saving"
        />
        <BaseField
            v-model="form.postUrl"
            label="Job post URL"
            test-id="job-post-url-detail"
            type="url"
            :maxlength="4096"
            :error="fieldErrors.postUrl"
            :disabled="saving"
        />
        <BaseField
            v-model="form.applicationUrl"
            label="Application URL"
            type="url"
            :maxlength="4096"
            :error="fieldErrors.applicationUrl"
            :disabled="saving"
        />
        <BaseField
            v-model="form.description"
            label="Description"
            test-id="job-post-description-detail"
            multiline
            :disabled="saving"
        />
    </BaseForm>
</template>

<style scoped lang="scss">
.details-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: $space-3;
}
</style>
