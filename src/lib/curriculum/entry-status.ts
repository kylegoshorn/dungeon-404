// Display status of a pacing entry row: planned rows that are already on the projector read "published".
export function statusOf(r: { status: string; published_at?: unknown }) { return r.status !== 'planned' ? r.status : r.published_at ? 'published' : 'planned' }
