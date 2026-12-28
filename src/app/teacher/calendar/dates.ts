const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })
export const longDay = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const dayText = (d: string | null) => (d ? fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }) : 'no date yet')
export const plainDay = (d: string) => fmt(d, { month: 'short', day: 'numeric', year: 'numeric' })
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
