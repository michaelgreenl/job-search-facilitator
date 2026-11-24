import { reactive, shallowRef } from 'vue'

interface DetailsSchema<Details> {
    safeParse(
        value: unknown,
    ):
        | { success: true; data: Details }
        | { success: false; error: { issues: readonly { path: readonly PropertyKey[] }[] } }
}

/**
 * The state of a form where the user enters or edits details. An empty field saves as
 * null, which the schema rejects for a required field.
 */
export function useDetailsForm<Details extends object, Saved>(options: {
    initial: Record<keyof Details & string, string | null | undefined>
    schema: DetailsSchema<Details>
    /** The message for each field that the schema can reject. */
    messages: Partial<Record<keyof Details, string>>
    save: (details: Details) => Promise<Saved>
    failure: string
}) {
    type Field = keyof Details & string

    const form = reactive(
        Object.fromEntries(
            Object.entries(options.initial).map(([field, value]) => [field, value ?? '']),
        ),
    ) as Record<Field, string>
    const fieldErrors = shallowRef<Partial<Record<Field, string>>>({})
    const saving = shallowRef(false)
    const error = shallowRef<string | null>(null)

    /** Saves valid details. Returns null when a field or the request fails. */
    async function save(): Promise<Saved | null> {
        if (saving.value) {
            return null
        }

        const details = options.schema.safeParse(
            Object.fromEntries(
                Object.entries<string>(form).map(([field, value]) => [field, value.trim() || null]),
            ),
        )

        if (!details.success) {
            fieldErrors.value = Object.fromEntries(
                details.error.issues.map(({ path }) => [
                    path[0],
                    options.messages[path[0] as Field] ?? 'Check this detail.',
                ]),
            )
            return null
        }

        fieldErrors.value = {}
        error.value = null
        saving.value = true

        try {
            return await options.save(details.data)
        } catch (requestError) {
            error.value = requestError instanceof Error ? requestError.message : options.failure
            return null
        } finally {
            saving.value = false
        }
    }

    return { form, fieldErrors, saving, error, save }
}
