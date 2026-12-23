/** A display grouping only. It never changes the underlying attendance or Bell Work record. */
export type BellFilter = 'all' | 'on-time' | 'late' | 'attention' | 'excused' | 'not-submitted'
export type BellFilterState = { disposition?: string | null; responseStatus?: string | null; checkin?: string | null; technical?: boolean | null }
export function matchesBellFilter(filter: BellFilter, state?: BellFilterState | null): boolean {
 if (filter === 'all') return true
 if (!state?.disposition) return false
 if (filter === 'excused') return state.disposition === 'excused'
 if (state.disposition !== 'required') return false
 if (filter === 'on-time') return state.responseStatus === 'on time'
 if (filter === 'late') return state.responseStatus === 'late'
 if (filter === 'attention') return !!state.technical || (!!state.checkin && !state.responseStatus)
 return !state.responseStatus
}
