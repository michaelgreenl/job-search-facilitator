/** @vitest-environment jsdom */

import type { JobPostDetailsInput, UserAddedJobPost } from '@job-search-facilitator/core'
import { createPinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import JobPostDetailsForm from '@/components/job-posts/JobPostDetailsForm.vue'
import { makeJobPost } from '@/test/fixtures/job-post'
import { jsonResponse, requestParts } from '@/test/support/http'
import { cleanupVueMounts, mountVue } from '@/test/support/mount'

const titleOnly: JobPostDetailsInput = {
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
const titleOnlyPost = makeJobPost({ ...titleOnly, sourceKey: 'manual:1' })
const savedManualPost: UserAddedJobPost = {
    agentLabel: null,
    fitRationale: null,
    applicationFlow: null,
    keyLegitimacySignals: null,
    recommendedResume: null,
    recommendedAction: null,
    legitimacyNotes: null,
    criteriaBlockers: [],
    post: titleOnlyPost,
    jobPostSnapshot: null,
    addedAt: titleOnlyPost.createdAt,
    updatedAt: titleOnlyPost.updatedAt,
}

const mountForm = (props: Record<string, unknown> = {}) => {
    const onSaved = vi.fn()
    const { root } = mountVue(JobPostDetailsForm, {
        props: { post: null, description: null, onSaved, ...props },
        install: (app) => app.use(createPinia()),
    })
    const field = (testId: string) =>
        root.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!
    const enter = async (testId: string, value: string) => {
        field(testId).value = value
        field(testId).dispatchEvent(new Event('input'))
        await nextTick()
    }
    const save = () =>
        root.querySelector<HTMLButtonElement>('[data-testid="save-job-post-details"]')!.click()

    return { enter, field, onSaved, save }
}

afterEach(() => {
    cleanupVueMounts()
    vi.unstubAllGlobals()
})

describe('JobPostDetailsForm', () => {
    it('saves a post that the user entered with only a role title', async () => {
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
            jsonResponse(savedManualPost, 201),
        )
        vi.stubGlobal('fetch', fetchMock)
        const { enter, onSaved, save } = mountForm()

        await enter('job-post-role-title', '  Software Engineer ')
        save()

        await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
        const [input, init] = fetchMock.mock.calls[0]!
        expect(requestParts(input, init)).toEqual({
            method: 'POST',
            url: expect.stringMatching(/\/job-posts\/manual$/),
        })
        expect(JSON.parse(init?.body as string)).toEqual(titleOnly)
    })

    it('does not save a post without a role title', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        const { field, onSaved, save } = mountForm()

        save()
        await nextTick()

        expect(fetchMock).not.toHaveBeenCalled()
        expect(onSaved).not.toHaveBeenCalled()
        expect(field('job-post-role-title').getAttribute('aria-invalid')).toBe('true')
    })

    it('replaces the details of the post that the user edits', async () => {
        const post = makeJobPost()
        const editedPost = makeJobPost({
            company: 'Edited Co',
            updatedAt: '2026-07-21T12:00:00.000Z',
        })
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
            jsonResponse({ post: editedPost, jobPostSnapshot: null }),
        )
        vi.stubGlobal('fetch', fetchMock)
        const { enter, onSaved, save } = mountForm({ post, description: null })

        await enter('job-post-company', 'Edited Co')
        save()

        await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
        const [input, init] = fetchMock.mock.calls[0]!
        expect(requestParts(input, init)).toEqual({
            method: 'PUT',
            url: expect.stringContaining(`/job-posts/${post.id}/details`),
        })
        expect(JSON.parse(init?.body as string)).toMatchObject({
            roleTitle: post.roleTitle,
            company: 'Edited Co',
            postUrl: post.postUrl,
        })
    })
})
