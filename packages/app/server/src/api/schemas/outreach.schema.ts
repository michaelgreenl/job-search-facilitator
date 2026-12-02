import { outreachContactDetailsInputSchema } from '@job-search-facilitator/core'
import { z } from 'zod'

const nonBlankString = z.string().trim().min(1)

export const outreachContactJobPostParamsSchema = z.strictObject({
    jobPostId: z.uuid(),
})

export const outreachContactParamsSchema = z.strictObject({
    jobPostId: z.uuid(),
    contactId: z.uuid(),
})

export const outreachContactInputSchema = outreachContactDetailsInputSchema.extend({
    // A contact that the Agent found has no phone number.
    phone: outreachContactDetailsInputSchema.shape.phone.optional(),
    draftMessage: nonBlankString.nullable(),
})

export const updateOutreachContactInputSchema = z
    .strictObject({
        ...outreachContactDetailsInputSchema.partial().shape,
        draftMessage: nonBlankString.optional(),
        messaged: z.boolean().optional(),
        responded: z.boolean().optional(),
    })
    .refine(
        (input) =>
            Object.keys(input).length > 0 &&
            !(input.messaged === false && input.responded === true),
    )

export const outreachRunIdParamsSchema = z.strictObject({
    runId: z.uuid(),
})

export const createOutreachRunInputSchema = z.strictObject({
    jobPostId: z.uuid(),
    requestedContactCount: z.union([z.literal(2), z.literal(3)]),
})

export const updateOutreachRunInputSchema = z.discriminatedUnion('status', [
    z.strictObject({
        status: z.literal('running'),
        agentTaskId: z.uuid(),
        agentThreadId: nonBlankString,
        agentTurnId: nonBlankString,
    }),
    z.strictObject({ status: z.literal('completed') }),
    z.strictObject({
        status: z.literal('failed'),
        error: z.string().trim().min(1),
    }),
])
