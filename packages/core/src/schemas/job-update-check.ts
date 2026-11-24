import { z } from 'zod'
import {
    JOB_UPDATE_SOURCES,
    type JobUpdateCheckContext,
    type JobUpdateCheckResult,
    type RecordedJobUpdate,
    type RecordedJobUpdateChange,
    type SavedJobUpdates,
} from '../types/job-update-check.ts'
import { createParser, httpUrlSchema, isoDateTimeSchema, nonBlankStringSchema } from './shared.ts'

const jobUpdateCheckContextSchema: z.ZodType<JobUpdateCheckContext> = z.strictObject({
    posts: z.array(
        z.strictObject({
            id: z.uuid(),
            company: nonBlankStringSchema.nullable(),
            roleTitle: nonBlankStringSchema,
            postUrl: httpUrlSchema.nullable(),
            application: z
                .strictObject({
                    status: z.enum(['awaiting-response', 'interviewing']),
                    url: httpUrlSchema.nullable(),
                    appliedAt: isoDateTimeSchema,
                })
                .nullable(),
            contacts: z.array(
                z.strictObject({
                    id: z.uuid(),
                    personName: nonBlankStringSchema,
                    personTitle: nonBlankStringSchema.nullable(),
                    profileUrl: httpUrlSchema.nullable(),
                    messagedAt: isoDateTimeSchema,
                }),
            ),
        }),
    ),
})

const updateId = z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
const updateDateTime = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/)
    .pipe(isoDateTimeSchema)
const updateText = z.string().regex(/\S/)
const updateUrl = z
    .string()
    .regex(/^https?:\/\/\S+$/)
    .pipe(httpUrlSchema)
const evidence = {
    jobPostId: updateId,
    externalId: updateText,
    summary: updateText,
    sourceUrl: updateUrl.nullable(),
    occurredAt: updateDateTime,
}

const jobUpdateCheckResultSchema: z.ZodType<JobUpdateCheckResult> = z
    .strictObject({
        warnings: z.array(updateText),
        updates: z.array(
            z.discriminatedUnion('kind', [
                z.strictObject({
                    ...evidence,
                    kind: z.literal('application-status'),
                    source: z.literal('gmail'),
                    status: z.enum(['awaiting-response', 'interviewing', 'rejected', 'hired']),
                }),
                z.strictObject({
                    ...evidence,
                    kind: z.literal('outreach-response'),
                    source: z.enum(JOB_UPDATE_SOURCES),
                    outreachContactId: updateId,
                }),
                z.strictObject({
                    ...evidence,
                    kind: z.literal('review-needed'),
                    source: z.enum(JOB_UPDATE_SOURCES),
                    outreachContactId: updateId.nullable(),
                }),
            ]),
        ),
    })
    .transform((result) => ({
        ...result,
        updates: result.updates.map((update) => ({
            ...update,
            externalId: update.externalId.trim(),
        })),
    }))

const savedJobUpdatesSchema: z.ZodType<SavedJobUpdates> = z.looseObject({
    createdActivities: z.number().int().nonnegative(),
})
const recordedJobUpdateSchema: z.ZodType<RecordedJobUpdate> = z.looseObject({
    id: z.uuid(),
    jobPostId: z.uuid(),
    company: nonBlankStringSchema.nullable(),
    roleTitle: nonBlankStringSchema,
    summary: nonBlankStringSchema,
    occurredAt: isoDateTimeSchema,
    read: z.boolean(),
})
const recordedJobUpdateChangeSchema: z.ZodType<RecordedJobUpdateChange> = z.strictObject({
    ids: z.array(z.uuid()).min(1).max(100),
    state: z.enum(['read', 'cleared']),
})
export const parseJobUpdateCheckContext = createParser(
    'Job update check context',
    jobUpdateCheckContextSchema,
)
export const parseJobUpdateCheckResult = createParser(
    'Job update check result',
    jobUpdateCheckResultSchema,
)
export const parseSavedJobUpdates = createParser('Saved job updates', savedJobUpdatesSchema)
export const parseRecordedJobUpdates = createParser(
    'Recorded job updates',
    z.array(recordedJobUpdateSchema),
)
export const parseRecordedJobUpdateChange = createParser(
    'Recorded job update change',
    recordedJobUpdateChangeSchema,
)
