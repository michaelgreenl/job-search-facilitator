<script setup lang="ts">
import BaseButton from '@/components/base/BaseButton.vue'

const props = defineProps<{
    disabled: boolean
    /** The Agent cannot look for a contact, because the job post has no company. */
    unavailable?: boolean
    testId?: string
}>()

const emit = defineEmits<{
    click: []
}>()
</script>

<template>
    <BaseButton
        class="discover-contact-button"
        icon-size="md"
        preset="primary"
        :tooltip="props.unavailable ? 'Add a company to the job post first' : 'Find with Agent'"
        :data-testid="testId"
        aria-label="Find a contact with Agent"
        :disabled="disabled"
        :aria-disabled="props.unavailable || undefined"
        @click="!props.unavailable && emit('click')"
    >
        <span class="discover-contact-icon" aria-hidden="true">+</span>
    </BaseButton>
</template>

<style scoped lang="scss">
.discover-contact-button {
    width: fit-content;
}

.discover-contact-icon {
    font-size: 1.25rem;
}
</style>
