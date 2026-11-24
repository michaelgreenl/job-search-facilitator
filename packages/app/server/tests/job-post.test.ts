import type {
    ApplyQueueItem,
    CreateUserAddedJobPostInput,
    JobPost,
    JobPostDetailsInput,
    TrackedJobPost,
    UpdateJobPostInput,
    UserAddedJobPost,
} from '@job-search-facilitator/core'
import { MAX_JOB_POST_NOTES_LENGTH } from '@job-search-facilitator/core'
import express from 'express'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createJobPostRouter } from '../src/api/routes/job-post.route.ts'
import type { JobPostRepository } from '../src/db/repositories/job-post.repository.ts'

const existingPost = {
    id: '11111111-1111-4111-8111-111111111111',
    sourceKey: 'example-source:123',
    roleTitle: 'Software Engineer',
    company: 'Example Company',
    location: 'Detroit, MI',
    compensation: '$120,000',
    techStack: 'TypeScript, Vue, Node.js',
    postSource: 'Example Source',
    postUrl: 'https://example.com/jobs/123',
    applicationUrl: 'https://apply.example.com/jobs/123',
    postStatus: 'active',
    applicationStatus: 'not-applied',
    appliedAt: null,
    userLabel: null,
    notes: '',
    archivedAt: null,
    createdAt: '2026-07-12T10:00:00.000Z',
    updatedAt: '2026-07-12T10:00:00.000Z',
} satisfies JobPost

const missingPostId = '22222222-2222-4222-8222-222222222222'
const applyQueueItem: ApplyQueueItem = {
    post: { ...existingPost, userLabel: 'P1' },
    jobPostSnapshot: null,
    recommendationContext: null,
    applicationArtifacts: [],
}
const trackedPost: TrackedJobPost = {
    post: {
        ...existingPost,
        applicationStatus: 'awaiting-response',
        appliedAt: '2026-07-12T10:00:00.000Z',
    },
    contacts: [],
    jobPostSnapshot: null,
    applicationArtifacts: [],
    activities: [],
}
const userAddedPost = {
    agentLabel: 'target',
    fitRationale: 'Strong TypeScript experience',
    applicationFlow: 'Direct company application',
    keyLegitimacySignals: 'Listed on the company careers page',
    recommendedResume: 'frontend',
    recommendedAction: 'Apply today',
    legitimacyNotes: null,
    criteriaBlockers: ['Base compensation is below the minimum'],
    post: existingPost,
    jobPostSnapshot: null,
    addedAt: '2026-07-12T10:00:00.000Z',
    updatedAt: '2026-07-12T10:00:00.000Z',
} satisfies UserAddedJobPost
// A post that the user entered with only its role title.
const titleOnlyDetails: JobPostDetailsInput = {
    roleTitle: 'Software Engineer',
    company: null,
    location: null,
    compensation: null,
    techStack: null,
    postSource: null,
    postUrl: null,
    applicationUrl: null,
    description: null,
}
const createUserAddedPostInput: CreateUserAddedJobPostInput = {
    agentLabel: userAddedPost.agentLabel,
    fitRationale: userAddedPost.fitRationale,
    applicationFlow: userAddedPost.applicationFlow,
    keyLegitimacySignals: userAddedPost.keyLegitimacySignals,
    recommendedResume: 'frontend',
    recommendedAction: userAddedPost.recommendedAction,
    legitimacyNotes: userAddedPost.legitimacyNotes,
    criteriaBlockers: userAddedPost.criteriaBlockers,
    post: {
        sourceKey: existingPost.sourceKey,
        description: 'Complete job description',
        roleTitle: existingPost.roleTitle,
        company: existingPost.company,
        location: existingPost.location,
        compensation: existingPost.compensation,
        techStack: existingPost.techStack,
        postSource: existingPost.postSource,
        postUrl: existingPost.postUrl,
        applicationUrl: existingPost.applicationUrl,
        postStatus: existingPost.postStatus,
    },
}

const createFakeRepository = () => {
    const findMany = vi.fn(async () => [existingPost])
    const findApplyQueue = vi.fn(async () => [applyQueueItem])
    const findTracked = vi.fn(async () => [trackedPost])
    const findUserAdded = vi.fn(async () => [userAddedPost])
    const findById = vi.fn(async (_id: string): Promise<JobPost | null> => existingPost)
    const upsertUserAdded = vi.fn(async (_input: CreateUserAddedJobPostInput) => ({
        item: userAddedPost,
        created: true,
    }))
    const createManual = vi.fn(async (_input: JobPostDetailsInput) => userAddedPost)
    const removeUserAdded = vi.fn(async (_id: string) => true)
    const update = vi.fn(async (_id: string, input: UpdateJobPostInput) => ({
        post: { ...existingPost, ...input },
        inApplyQueue: false,
    }))
    const updateDetails = vi.fn(
        async (id: string, { description: _description, ...details }: JobPostDetailsInput) =>
            id === missingPostId
                ? null
                : { post: { ...existingPost, ...details }, jobPostSnapshot: null },
    )
    const repository: JobPostRepository = {
        findMany,
        findApplyQueue,
        findTracked,
        findUserAdded,
        findById,
        upsertUserAdded,
        createManual,
        removeUserAdded,
        update,
        updateDetails,
    }

    return {
        createManual,
        updateDetails,
        findApplyQueue,
        findTracked,
        findById,
        findMany,
        findUserAdded,
        repository,
        removeUserAdded,
        update,
        upsertUserAdded,
    }
}

const createTestApp = (repository: JobPostRepository) => {
    const app = express()
    app.use(express.json())
    app.use(
        '/job-posts',
        createJobPostRouter(repository, {
            save: vi.fn(async () => null),
            findFile: vi.fn(async () => null),
            remove: vi.fn(async () => false),
        }),
    )
    return app
}

describe('job post routes', () => {
    it('lists job posts', async () => {
        const { findMany, repository } = createFakeRepository()

        await request(createTestApp(repository)).get('/job-posts').expect(200, [existingPost])

        expect(findMany).toHaveBeenCalledOnce()
    })

    it('lists posts in the Apply queue', async () => {
        const { findApplyQueue, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .get('/job-posts/apply-queue')
            .expect(200, [applyQueueItem])

        expect(findApplyQueue).toHaveBeenCalledOnce()
    })

    it('lists tracked posts', async () => {
        const { findTracked, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .get('/job-posts/tracked')
            .expect(200, [trackedPost])

        expect(findTracked).toHaveBeenCalledOnce()
    })

    it('lists posts added by the user', async () => {
        const { findUserAdded, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .get('/job-posts/user-added')
            .expect(200, [userAddedPost])

        expect(findUserAdded).toHaveBeenCalledOnce()
    })

    it('adds a new user-added post', async () => {
        const { repository, upsertUserAdded } = createFakeRepository()

        await request(createTestApp(repository))
            .post('/job-posts')
            .send(createUserAddedPostInput)
            .expect(201, userAddedPost)

        expect(upsertUserAdded).toHaveBeenCalledExactlyOnceWith(createUserAddedPostInput)
    })

    it('refreshes an existing user-added post', async () => {
        const { repository, upsertUserAdded } = createFakeRepository()
        upsertUserAdded.mockResolvedValueOnce({
            item: userAddedPost,
            created: false,
        })

        await request(createTestApp(repository))
            .post('/job-posts')
            .send(createUserAddedPostInput)
            .expect(200, userAddedPost)

        expect(upsertUserAdded).toHaveBeenCalledExactlyOnceWith(createUserAddedPostInput)
    })

    it('saves a post that the user entered with only a role title', async () => {
        const { createManual, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .post('/job-posts/manual')
            .send(titleOnlyDetails)
            .expect(201, userAddedPost)

        expect(createManual).toHaveBeenCalledExactlyOnceWith(titleOnlyDetails)
    })

    it('rejects a post that the user entered without a role title', async () => {
        const { createManual, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .post('/job-posts/manual')
            .send({ ...titleOnlyDetails, roleTitle: ' ' })
            .expect(400)

        expect(createManual).not.toHaveBeenCalled()
    })

    it('replaces the details of a post and reports a missing post', async () => {
        const { repository, updateDetails } = createFakeRepository()
        const details = { ...titleOnlyDetails, company: 'Example Company' }

        const edited = await request(createTestApp(repository))
            .put(`/job-posts/${existingPost.id}/details`)
            .send(details)
            .expect(200)

        expect(edited.body).toMatchObject({
            post: { id: existingPost.id, company: 'Example Company', postUrl: null },
        })
        await request(createTestApp(repository))
            .put(`/job-posts/${missingPostId}/details`)
            .send(details)
            .expect(404)

        expect(updateDetails).toHaveBeenNthCalledWith(1, existingPost.id, details)
    })

    it('deletes a user-added job post', async () => {
        const { removeUserAdded, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .delete(`/job-posts/user-added/${existingPost.id}`)
            .expect(204)

        expect(removeUserAdded).toHaveBeenCalledExactlyOnceWith(existingPost.id)
    })

    it.each([
        ['a report-only recommendation field', { ...createUserAddedPostInput, agentRank: 1 }],
        [
            'a user-owned post field',
            {
                ...createUserAddedPostInput,
                post: {
                    ...createUserAddedPostInput.post,
                    applicationStatus: 'interviewing',
                },
            },
        ],
        [
            'an invalid listing URL',
            {
                ...createUserAddedPostInput,
                post: {
                    ...createUserAddedPostInput.post,
                    postUrl: 'ftp://example.com/jobs/123',
                },
            },
        ],
    ])('rejects %s without adding a post', async (_description, invalidInput) => {
        const { repository, upsertUserAdded } = createFakeRepository()

        await request(createTestApp(repository)).post('/job-posts').send(invalidInput).expect(400)

        expect(upsertUserAdded).not.toHaveBeenCalled()
    })

    it('gets a job post by id', async () => {
        const { findById, repository } = createFakeRepository()

        await request(createTestApp(repository))
            .get(`/job-posts/${existingPost.id}`)
            .expect(200, existingPost)

        expect(findById).toHaveBeenCalledExactlyOnceWith(existingPost.id)
    })

    it('forwards an allowed update and returns the updated post', async () => {
        const { repository, update } = createFakeRepository()
        const input: UpdateJobPostInput = {
            applicationStatus: 'interviewing',
            postStatus: 'closed',
            userLabel: 'forgo',
            notes: 'Recruiter call on Friday',
            archivedAt: '2026-07-12T12:00:00.000Z',
        }

        await request(createTestApp(repository))
            .patch(`/job-posts/${existingPost.id}`)
            .send(input)
            .expect(200, {
                post: { ...existingPost, ...input },
                inApplyQueue: false,
            })

        expect(update).toHaveBeenCalledExactlyOnceWith(existingPost.id, input)
    })

    it.each([
        ['an invalid field value', { archivedAt: 'not-a-date' }],
        ['notes over the length limit', { notes: 'n'.repeat(MAX_JOB_POST_NOTES_LENGTH + 1) }],
        ['an extra field', { roleTitle: 'Changed title' }],
        ['an empty body', {}],
    ])('rejects %s without updating', async (_description, input) => {
        const { repository, update } = createFakeRepository()

        await request(createTestApp(repository))
            .patch(`/job-posts/${existingPost.id}`)
            .send(input)
            .expect(400)

        expect(update).not.toHaveBeenCalled()
    })

    it('returns 404 for a missing valid UUID', async () => {
        const { findById, repository } = createFakeRepository()
        findById.mockResolvedValueOnce(null)

        await request(createTestApp(repository)).get(`/job-posts/${missingPostId}`).expect(404)

        expect(findById).toHaveBeenCalledExactlyOnceWith(missingPostId)
    })
})
