<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import BaseButton from './BaseButton.vue'

defineProps<{
    saving: boolean
    error: string | null
    /** The prefix of the test IDs of the form, its error, and its buttons. */
    testId: string
}>()

const emit = defineEmits<{
    submit: []
    cancel: []
}>()

const element = useTemplateRef<HTMLFormElement>('element')

async function submit() {
    emit('submit')
    // The owner marks each field that it rejects before the next render.
    await nextTick()
    element.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}
</script>

<template>
    <form
        ref="element"
        class="base-form"
        :data-testid="`${testId}-form`"
        novalidate
        :aria-busy="saving"
        @submit.prevent="submit"
    >
        <div class="form-fields">
            <slot />
        </div>

        <p v-if="error" class="form-error" :data-testid="`${testId}-error`" role="alert">
            {{ error }}
        </p>

        <div class="form-actions">
            <BaseButton
                class="form-cancel"
                preset="text"
                :data-testid="`cancel-${testId}`"
                :disabled="saving"
                @click="emit('cancel')"
            >
                Cancel
            </BaseButton>
            <BaseButton type="submit" :data-testid="`save-${testId}`" :disabled="saving">
                {{ saving ? 'Saving…' : 'Save' }}
            </BaseButton>
        </div>
    </form>
</template>

<style scoped lang="scss">
.base-form {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: $space-4;
    min-height: 0;
    padding-bottom: $space-5;
}

.form-fields {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: $space-3;
    min-height: 0;

    // Room for the focus ring and the scrollbar.
    padding: 1px $space-2 1px 1px;
    overflow-y: auto;
}

.form-error {
    margin: 0;
    color: lighten-color($color-red-600, 20%);
    font-size: 0.875rem;
}

.form-actions {
    display: flex;
    flex-wrap: wrap;
    gap: $space-4;
    align-items: center;
    justify-content: flex-end;
}

.form-cancel {
    font-size: 0.875rem;
}
</style>
