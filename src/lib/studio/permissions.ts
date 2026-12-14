// Convergence H: Content Studio ownership. Teachers work on their own drafts and submit them for review;
// approving, publishing, retiring or restoring shared content (and its rewards) needs an administrator.
import type { SessionUser } from '../auth.ts'
import { StudioError } from './schema.ts'

export type ContentRow = { status: string; created_by: string | null; origin: string }
export const ADMIN_ONLY_STATUSES = ['approved', 'published', 'retired']

/** May this user move this content to `status`? Throws a teacher-readable reason when not. */
export function assertTransition(user: SessionUser, row: ContentRow, status: string) {
  if (user.role === 'admin') return
  if (user.role !== 'teacher') throw new StudioError('Staff authorization required')
  if (ADMIN_ONLY_STATUSES.includes(status) || ADMIN_ONLY_STATUSES.includes(row.status))
    throw new StudioError('An administrator approves, publishes and retires shared content. Submit your draft for review.')
  if (row.created_by !== user.id) throw new StudioError('You can only change drafts you created')
}

/** Editing or deleting: teachers only touch their own unpublished drafts. */
export function assertEditable(user: SessionUser, row: ContentRow) {
  if (user.role === 'admin') return
  if (user.role !== 'teacher') throw new StudioError('Staff authorization required')
  if (row.created_by !== user.id || !['draft', 'review'].includes(row.status))
    throw new StudioError('You can only edit your own drafts; an administrator manages shared and published content')
}
