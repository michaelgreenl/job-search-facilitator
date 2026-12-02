import type { IsoDateTime } from './jobs.ts'

export const OUTREACH_RUN_STATUSES = ['pending', 'running', 'completed', 'failed'] as const

export const OUTREACH_CONTACT_COUNTS = [2, 3] as const

export type OutreachRunStatus = (typeof OUTREACH_RUN_STATUSES)[number]

export type OutreachContactCount = (typeof OUTREACH_CONTACT_COUNTS)[number]

export interface OutreachRun {
    id: string
    jobPostId: string
    requestedContactCount: OutreachContactCount
    status: OutreachRunStatus
    agentTaskId: string | null
    agentThreadId: string | null
    agentTurnId: string | null
    error: string | null
    completedAt: IsoDateTime | null
    createdAt: IsoDateTime
    updatedAt: IsoDateTime
}

export interface CreateOutreachRunInput {
    jobPostId: string
    requestedContactCount: OutreachContactCount
}

export type UpdateOutreachRunInput =
    | {
          status: 'running'
          agentTaskId: string
          agentThreadId: string
          agentTurnId: string
      }
    | {
          status: 'completed'
      }
    | {
          status: 'failed'
          error: string
      }

export interface OutreachContact {
    id: string
    jobPostId: string
    personName: string
    personTitle: string | null
    profileUrl: string | null
    email: string | null
    phone: string | null
    relevanceRationale: string | null
    draftMessage: string | null
    messaged: boolean
    messagedAt: IsoDateTime | null
    respondedAt: IsoDateTime | null
    createdAt: IsoDateTime
    updatedAt: IsoDateTime
}

/** A contact to save. The Agent does not look for a phone number, so only the user's form sends one. */
export type OutreachContactInput = Pick<
    OutreachContact,
    'personName' | 'personTitle' | 'profileUrl' | 'email' | 'relevanceRationale' | 'draftMessage'
> &
    Partial<Pick<OutreachContact, 'phone'>>

/** The details of a contact that the user enters or edits. Only the name is required. */
export type OutreachContactDetailsInput = Pick<
    OutreachContact,
    'personName' | 'personTitle' | 'profileUrl' | 'email' | 'phone' | 'relevanceRationale'
>

export type ContactDiscoveryResult =
    | { outcome: 'contact'; contact: OutreachContactInput; error: null }
    | { outcome: 'failed'; contact: null; error: string }

export interface DraftRevisionResult {
    draftMessage: string
    response: string
}

export interface UpdateOutreachContactInput extends Partial<OutreachContactDetailsInput> {
    draftMessage?: string
    messaged?: boolean
    responded?: boolean
}
