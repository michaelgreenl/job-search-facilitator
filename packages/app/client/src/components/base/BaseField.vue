<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from 'vue'

const props = withDefaults(
    defineProps<{
        label: string
        error?: string | null
        multiline?: boolean
        required?: boolean
        /** Moves focus to this field when its form opens. */
        autofocus?: boolean
        type?: 'text' | 'url' | 'email' | 'tel'
        maxlength?: number
        placeholder?: string
        disabled?: boolean
        testId?: string
    }>(),
    {
        error: null,
        type: 'text',
        maxlength: undefined,
        placeholder: undefined,
        testId: undefined,
    },
)

const value = defineModel<string>({ required: true })
const id = useId()
const errorId = `${id}-error`
const control = useTemplateRef<HTMLElement>('control')

onMounted(() => {
    if (props.autofocus) {
        control.value?.focus()
    }
})
</script>

<template>
    <div class="base-field" :class="{ 'base-field-multiline': multiline }">
        <label class="field-label" :for="id">
            {{ label }}
            <span v-if="required" class="field-required">Required</span>
        </label>
        <textarea
            v-if="multiline"
            :id="id"
            ref="control"
            v-model="value"
            class="field-control field-textarea"
            :data-testid="testId"
            :maxlength="maxlength"
            :placeholder="placeholder"
            :disabled="disabled"
            :aria-invalid="error !== null"
            :aria-describedby="error ? errorId : undefined"
        ></textarea>
        <input
            v-else
            :id="id"
            ref="control"
            v-model="value"
            class="field-control"
            :data-testid="testId"
            :type="type"
            :inputmode="type === 'text' ? undefined : type"
            :maxlength="maxlength"
            :placeholder="placeholder"
            :required="required"
            :disabled="disabled"
            :aria-invalid="error !== null"
            :aria-describedby="error ? errorId : undefined"
        />
        <p v-if="error" :id="errorId" class="field-error" role="alert">{{ error }}</p>
    </div>
</template>

<style scoped lang="scss">
.base-field {
    display: grid;
    gap: $space-1;
    min-width: 0;

    &-multiline {
        grid-template-rows: auto minmax(0, 1fr);
    }
}

.field-label {
    display: flex;
    gap: $space-2;
    align-items: baseline;
    justify-content: space-between;
    color: $color-ink-secondary;
    font-size: 0.8125rem;
}

.field-required {
    color: $color-ink-muted;
    font-size: 0.75rem;
}

.field-control {
    width: 100%;
    min-width: 0;
    padding: $space-2 $space-3;
    color: $color-ink;
    font: inherit;
    background: $color-ink-alpha-6;
    border: 1px solid $color-ink-alpha-16;
    border-radius: $radius-md;

    &::placeholder {
        color: $color-ink-muted;
    }

    &:focus-visible {
        border-color: $color-signal-light;
    }

    &[aria-invalid='true'] {
        border-color: lighten-color($color-red-600, 20%);
    }

    &:disabled {
        opacity: 0.55;
    }
}

.field-textarea {
    min-height: 8rem;
    line-height: 1.55;
    resize: vertical;
}

.field-error {
    margin: 0;
    color: lighten-color($color-red-600, 20%);
    font-size: 0.8125rem;
}
</style>
