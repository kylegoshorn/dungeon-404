import { rehearsalClock } from '@/lib/rehearsal/clock'
import { RehearsalPill } from './rehearsal-pill'
/** Shown on every teacher, student and projector page of the local sandbox. Renders nothing anywhere else. */
export function RehearsalBanner({ controls = false }: { controls?: boolean }) {
  const c = rehearsalClock()
  return c ? <RehearsalPill initial={c.read()} controls={controls} /> : null
}
