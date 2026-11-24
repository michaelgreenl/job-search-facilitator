import { z } from 'zod'
import { applicationArtifactSchema } from './applications.ts'
import {
    AGENT_LABELS,
    APPLICATION_STATUSES,
    POST_STATUSES,
    USER_LABELS,
    type ApplyQueueItem,
    type CreateUserAddedJobPostInput,
    type JobPost,
    type JobPostDetails,
    type JobPostDetailsInput,
    type JobPostInput,
    type JobPostSnapshot,
    type JobRecommendationContext,
    type JobSearchReport,
    type JobSearchResult,
    type StandaloneJobRecommendation,
    type UpdateJobPostResult,
    type UserAddedJobPost,
} from '../types/jobs.ts'
import type { AgentOutputSchema } from '../types/agent.ts'
import { resumeNameSchema } from './resumes.ts'
import {
    createParser,
    httpUrlSchema,
    isoDateTimeSchema,
    nonBlankInputStringSchema,
    nonBlankStringSchema,
    toAgentOutputSchema,
} from './shared.ts'

const httpUrlInputSchema = z
    .string()
    .regex(
        /^https?:\/\/(?:localhost|(?:(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)\.)+[A-Za-z](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?|(?:(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9]))(?::(?:0|[1-9][0-9]{0,3}|[1-5][0-9]{4}|6[0-4][0-9]{3}|65[0-4][0-9]{2}|655[0-2][0-9]|6553[0-5]))?(?:[/?#][^\s]*)?$/,
    )

export const jobPostInputSchema = z.strictObject({
    sourceKey: nonBlankInputStringSchema.max(1_000),
    description: z.string().regex(/\S/),
    roleTitle: nonBlankInputStringSchema.max(500),
    company: nonBlankInputStringSchema.max(500),
    location: nonBlankInputStringSchema.max(500).nullable(),
    compensation: nonBlankInputStringSchema.max(500).nullable(),
    techStack: nonBlankInputStringSchema.max(2_000),
    postSource: nonBlankInputStringSchema.max(500),
    postUrl: httpUrlInputSchema.max(4_096),
    applicationUrl: httpUrlInputSchema.max(4_096),
    postStatus: z.enum(POST_STATUSES),
}) satisfies z.ZodType<JobPostInput>

const jobPostInputShape = jobPostInputSchema.shape

export const jobPostDetailsInputSchema = z.strictObject({
    roleTitle: jobPostInputShape.roleTitle,
    company: jobPostInputShape.company.nullable(),
    location: jobPostInputShape.location,
    compensation: jobPostInputShape.compensation,
    techStack: jobPostInputShape.techStack.nullable(),
    postSource: jobPostInputShape.postSource.nullable(),
    postUrl: jobPostInputShape.postUrl.nullable(),
    applicationUrl: jobPostInputShape.applicationUrl.nullable(),
    description: jobPostInputShape.description.nullable(),
}) satisfies z.ZodType<JobPostDetailsInput>

export const standaloneJobRecommendationInputSchema = z.strictObject({
    agentLabel: z.enum(AGENT_LABELS),
    fitRationale: nonBlankInputStringSchema,
    applicationFlow: nonBlankInputStringSchema,
    keyLegitimacySignals: nonBlankInputStringSchema,
    recommendedResume: resumeNameSchema,
    recommendedAction: nonBlankInputStringSchema,
    legitimacyNotes: nonBlankInputStringSchema.nullable(),
}) satisfies z.ZodType<StandaloneJobRecommendation>

export const createUserAddedJobPostInputSchema = z.strictObject({
    ...standaloneJobRecommendationInputSchema.shape,
    post: jobPostInputSchema,
    criteriaBlockers: z.array(nonBlankInputStringSchema.max(500)).max(20),
}) satisfies z.ZodType<CreateUserAddedJobPostInput>

export const jobPostSchema: z.ZodType<JobPost> = z.looseObject({
    id: z.uuid(),
    sourceKey: nonBlankStringSchema,
    roleTitle: nonBlankStringSchema,
    company: nonBlankStringSchema.nullable(),
    location: nonBlankStringSchema.nullable(),
    compensation: nonBlankStringSchema.nullable(),
    techStack: nonBlankStringSchema.nullable(),
    postSource: nonBlankStringSchema.nullable(),
    postUrl: httpUrlSchema.nullable(),
    applicationUrl: httpUrlSchema.nullable(),
    postStatus: z.enum(POST_STATUSES),
    applicationStatus: z.enum(APPLICATION_STATUSES),
    appliedAt: isoDateTimeSchema.nullable(),
    userLabel: z.enum(USER_LABELS).nullable(),
    notes: z.string(),
    archivedAt: isoDateTimeSchema.nullable(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
})

export const jobPostSnapshotSchema: z.ZodType<JobPostSnapshot> = z.looseObject({
    description: nonBlankStringSchema,
    sourceUrl: httpUrlSchema.nullable(),
    capturedAt: isoDateTimeSchema,
})

const jobPostDetailsSchema: z.ZodType<JobPostDetails> = z.looseObject({
    post: jobPostSchema,
    jobPostSnapshot: jobPostSnapshotSchema.nullable(),
})

const updateJobPostResultSchema: z.ZodType<UpdateJobPostResult> = z.looseObject({
    post: jobPostSchema,
    inApplyQueue: z.boolean(),
})

const standaloneJobRecommendationShape = {
    agentLabel: z.enum(AGENT_LABELS),
    fitRationale: nonBlankStringSchema,
    applicationFlow: nonBlankStringSchema,
    keyLegitimacySignals: nonBlankStringSchema,
    recommendedResume: resumeNameSchema,
    recommendedAction: nonBlankStringSchema,
    legitimacyNotes: nonBlankStringSchema.nullable(),
}
const jobRecommendationShape = {
    agentRank: z.number().int().positive(),
    ...standaloneJobRecommendationShape,
}

const jobRecommendationContextSchema: z.ZodType<JobRecommendationContext> = z.looseObject({
    reportId: z.uuid(),
    reportDate: z.iso.date(),
    ...jobRecommendationShape,
})

const jobSearchResultSchema: z.ZodType<JobSearchResult> = z.looseObject({
    ...jobRecommendationShape,
    post: jobPostSchema,
    jobPostSnapshot: jobPostSnapshotSchema.nullable(),
})

const userAddedJobPostSchema: z.ZodType<UserAddedJobPost> = z.looseObject({
    agentLabel: standaloneJobRecommendationShape.agentLabel.nullable(),
    fitRationale: standaloneJobRecommendationShape.fitRationale.nullable(),
    applicationFlow: standaloneJobRecommendationShape.applicationFlow.nullable(),
    keyLegitimacySignals: standaloneJobRecommendationShape.keyLegitimacySignals.nullable(),
    recommendedResume: standaloneJobRecommendationShape.recommendedResume.nullable(),
    recommendedAction: standaloneJobRecommendationShape.recommendedAction.nullable(),
    legitimacyNotes: standaloneJobRecommendationShape.legitimacyNotes,
    post: jobPostSchema,
    criteriaBlockers: z.array(nonBlankStringSchema),
    jobPostSnapshot: jobPostSnapshotSchema.nullable(),
    addedAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
})

const applyQueueItemSchema: z.ZodType<ApplyQueueItem> = z.looseObject({
    post: jobPostSchema,
    jobPostSnapshot: jobPostSnapshotSchema.nullable(),
    recommendationContext: jobRecommendationContextSchema.nullable(),
    applicationArtifacts: z.array(applicationArtifactSchema),
})

const jobSearchReportSchema: z.ZodType<JobSearchReport> = z.looseObject({
    id: z.uuid(),
    reportDate: z.iso.date(),
    summary: nonBlankStringSchema,
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    archivedAt: isoDateTimeSchema.nullable(),
    results: z.array(jobSearchResultSchema),
})

const userAddedJobPostOutputSchema = toAgentOutputSchema(createUserAddedJobPostInputSchema)
const jobPostImportResultSchema = z.strictObject({
    result: z.union([
        createUserAddedJobPostInputSchema,
        z.strictObject({ error: nonBlankInputStringSchema.max(500) }),
    ]),
})
const jobPostImportOutputSchema = toAgentOutputSchema(jobPostImportResultSchema)
const jobPostImportAgentResultSchema = z.strictObject({
    result: z.union([
        createUserAddedJobPostInputSchema.extend({
            post: jobPostInputSchema.omit({ description: true }).extend({
                descriptionCaptureId: z.string().regex(/^[0-9a-f-]{36}$/),
            }),
        }),
        z.strictObject({ error: nonBlankInputStringSchema.max(500) }),
    ]),
})
const jobPostImportAgentOutputSchema = toAgentOutputSchema(jobPostImportAgentResultSchema)

export const createJobPostImportAgentOutputSchema = (): AgentOutputSchema =>
    structuredClone(jobPostImportAgentOutputSchema)

export const parseJobPostImportAgentResult = createParser(
    'Job post import agent result',
    jobPostImportAgentResultSchema,
)

export const createJobPostImportOutputSchema = (): AgentOutputSchema =>
    structuredClone(jobPostImportOutputSchema)

export const parseJobPostImportResult = createParser(
    'Job post import result',
    jobPostImportResultSchema,
)

export const createUserAddedJobPostOutputSchema = (): AgentOutputSchema =>
    structuredClone(userAddedJobPostOutputSchema)

export const parseCreateUserAddedJobPostInput = createParser<CreateUserAddedJobPostInput>(
    'User-added job post input',
    createUserAddedJobPostInputSchema,
)
export const parseJobPost = createParser('Job post', jobPostSchema)
export const parseJobPostDetails = createParser('Job post details', jobPostDetailsSchema)
export const parseJobPosts = createParser('Job posts', z.array(jobPostSchema))
export const parseUserAddedJobPost = createParser('User-added job post', userAddedJobPostSchema)
export const parseUserAddedJobPosts = createParser(
    'User-added job posts',
    z.array(userAddedJobPostSchema),
)
export const parseApplyQueueItems = createParser('Apply queue', z.array(applyQueueItemSchema))
export const parseUpdateJobPostResult = createParser(
    'Job post update result',
    updateJobPostResultSchema,
)
export const parseJobSearchReport = createParser('Job search report', jobSearchReportSchema)
export const parseJobSearchReports = createParser(
    'Job search reports',
    z.array(jobSearchReportSchema),
)
