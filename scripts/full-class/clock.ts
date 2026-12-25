/** Moves the rehearsal clock: writes how far "now" is from the real time, for the rehearsal's own processes only. */
import { writeFileSync } from 'node:fs'
import { schoolInstant } from '../../src/lib/bell-work/schedule.ts'
export function setClock(file: string, day: string, time: string) {
  const s = Math.ceil((schoolInstant(day, time).getTime() - Date.now()) / 1000) + 1
  writeFileSync(file, `${s >= 0 ? '+' : ''}${s}\n`)
}
if (process.argv[1]?.endsWith('clock.ts')) setClock(process.argv[2], process.argv[3], process.argv[4])
