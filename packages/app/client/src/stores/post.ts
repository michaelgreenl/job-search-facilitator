import {
    type ApplyQueueItem,
    type CreateUserAddedJobPostInput,
    type JobPost,
    type JobPostDetailsInput,
    type UpdateJobPostInput,
    type UserAddedJobPost,
} from '@job-search-facilitator/core'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import {
    createManualJobPost,
    createUserAddedJobPost,
    fetchApplyQueue as requestApplyQueue,
    fetchJobPost as requestJobPost,
    fetchJobPosts as requestJobPosts,
    fetchUserAddedJobPosts,
    removeUserAddedJobPost as requestUserAddedJobPostRemoval,
    updateJobPost as requestJobPostUpdate,
    updateJobPostDetails,
} from '@/services/job-posts'

export const usePostStore = defineStore('posts', () => {
    const posts = ref<JobPost[]>([])
    const userAddedPosts = ref<UserAddedJobPost[]>([])
    const loading = shallowRef(false)
    const error = shallowRef<string | null>(null)
    const userAddedMutationRevisions = new Map<string, number>()
    let userAddedMutationRevision = 0

    function savePost(post: JobPost) {
        const currentPost = posts.value.find(({ id }) => id === post.id)

        if (currentPost === undefined) {
            posts.value.push(post)
            return posts.value.at(-1)!
        }

        // Equal or older responses cannot replace a canonical revision already in memory.
        if (Date.parse(currentPost.updatedAt) < Date.parse(post.updatedAt)) {
            Object.assign(currentPost, post)
        }

        return currentPost
    }

    const upsertPost = (post: JobPost) => savePost(post)

    const upsertPosts = (loadedPosts: JobPost[]) => loadedPosts.map(upsertPost)

    const upsertApplyQueue = (items: ApplyQueueItem[]) =>
        items.map((item) => ({
            ...item,
            post: upsertPost(item.post),
        }))

    const canonicalizeUserAddedPost = (item: UserAddedJobPost) => ({
        ...item,
        post: upsertPost(item.post),
    })

    const sortUserAddedPosts = (items: UserAddedJobPost[]) =>
        items.sort(
            (left, right) =>
                Date.parse(right.addedAt) - Date.parse(left.addedAt) ||
                left.post.id.localeCompare(right.post.id),
        )

    const replaceUserAddedPosts = (
        items: UserAddedJobPost[],
        requestMutationRevision = userAddedMutationRevision,
    ) => {
        const itemsByPostId = new Map(items.map((item) => [item.post.id, item]))

        const currentItemsByPostId = new Map(
            userAddedPosts.value.map((item) => [item.post.id, item]),
        )

        for (const [postId, mutationRevision] of userAddedMutationRevisions) {
            if (mutationRevision > requestMutationRevision) {
                const currentItem = currentItemsByPostId.get(postId)

                if (currentItem === undefined) {
                    itemsByPostId.delete(postId)
                } else {
                    itemsByPostId.set(postId, currentItem)
                }
            }
        }

        userAddedPosts.value = sortUserAddedPosts(
            [...itemsByPostId.values()].map(canonicalizeUserAddedPost),
        )

        return userAddedPosts.value
    }

    const saveUserAddedPost = (item: UserAddedJobPost) => {
        const savedItem = canonicalizeUserAddedPost(item)
        userAddedMutationRevisions.set(savedItem.post.id, ++userAddedMutationRevision)
        userAddedPosts.value = sortUserAddedPosts([
            ...userAddedPosts.value.filter(
                (currentItem) => currentItem.post.id !== savedItem.post.id,
            ),
            savedItem,
        ])

        return userAddedPosts.value.find(
            (currentItem) => currentItem.post.id === savedItem.post.id,
        )!
    }

    async function load<T>(getValue: () => Promise<T>, saveValue: (value: T) => T) {
        loading.value = true
        error.value = null

        try {
            return saveValue(await getValue())
        } catch (requestError) {
            error.value = requestError instanceof Error ? requestError.message : 'Request failed'
            throw requestError
        } finally {
            loading.value = false
        }
    }

    const fetchPosts = () => load(requestJobPosts, upsertPosts)

    const fetchApplyQueue = () => load(requestApplyQueue, upsertApplyQueue)

    const fetchUserAddedPosts = () => {
        const requestMutationRevision = userAddedMutationRevision

        return load(fetchUserAddedJobPosts, (items) =>
            replaceUserAddedPosts(items, requestMutationRevision),
        )
    }

    const addUserAddedPost = (input: CreateUserAddedJobPostInput) =>
        load(() => createUserAddedJobPost(input), saveUserAddedPost)

    const addManualPost = (input: JobPostDetailsInput) =>
        load(() => createManualJobPost(input), saveUserAddedPost)

    /** Saves the details that the user edited. A user-added post keeps its new description. */
    async function savePostDetails(id: string, input: JobPostDetailsInput) {
        const details = await updateJobPostDetails(id, input)
        const userAddedPost = userAddedPosts.value.find(({ post }) => post.id === id)

        if (userAddedPost !== undefined) {
            userAddedMutationRevisions.set(id, ++userAddedMutationRevision)
            userAddedPost.jobPostSnapshot = details.jobPostSnapshot
        }

        return { ...details, post: savePost(details.post) }
    }

    const removeUserAddedPost = (id: string) =>
        load(
            async () => {
                await requestUserAddedJobPostRemoval(id)
                return id
            },
            (removedId) => {
                userAddedMutationRevisions.set(removedId, ++userAddedMutationRevision)
                userAddedPosts.value = userAddedPosts.value.filter(
                    ({ post }) => post.id !== removedId,
                )
                posts.value = posts.value.filter(({ id: postId }) => postId !== removedId)
                return removedId
            },
        )

    const fetchPost = (id: string) => load(() => requestJobPost(id), upsertPost)

    async function updatePost(id: string, input: UpdateJobPostInput) {
        loading.value = true
        error.value = null

        try {
            const result = await requestJobPostUpdate(id, input)
            return {
                ...result,
                post: savePost(result.post),
            }
        } catch (requestError) {
            error.value = requestError instanceof Error ? requestError.message : 'Request failed'
            throw requestError
        } finally {
            loading.value = false
        }
    }

    const findPost = (id: string) => posts.value.find((post) => post.id === id) ?? null

    return {
        posts,
        userAddedPosts,
        loading,
        error,
        fetchPosts,
        fetchApplyQueue,
        fetchUserAddedPosts,
        addUserAddedPost,
        addManualPost,
        savePostDetails,
        removeUserAddedPost,
        fetchPost,
        updatePost,
        findPost,
        upsertPost,
    }
})
