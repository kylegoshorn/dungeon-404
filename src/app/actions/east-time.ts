'use server'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { assertRole, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import * as et from '@/lib/east-time/core'

export type EtState = { ok?: string; error?: string; secrets?: { label: string; value: string }[] }

async function origin() {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}
const s = (f: FormData, k: string) => String(f.get(k) ?? '')
const fail = (e: unknown): EtState => ({ error: e instanceof GameError ? e.message : 'Something went wrong. Nothing was changed.' })

/** Every owner/administrator East Time change goes through here; each library call re-checks ownership. */
export async function eastTimeAction(_: EtState, f: FormData): Promise<EtState> {
  const user = await assertRole('teacher', 'admin').catch(() => null)
  if (!user) return { error: 'Please sign in again.' }
  if (await rateLimited(`east-time:${user.id}`, 120, 1)) return { error: 'Too many changes in one minute.' }
  const kind = s(f, 'kind'), team = s(f, 'team')
  const db = await getDb()
  try {
    // P2-F: new credentials are hashed before the transaction opens (no hashing while holding locks or a connection).
    const resetPw = kind === 'account.reset' ? await et.prepareTeacherReset() : null
    const memberCode = kind === 'member.code' || kind === 'member.new' ? await et.prepareMemberCode() : null
    const newAccount = kind === 'account.create' ? await et.prepareTeacherAccount() : null
    const out = await db.tx<EtState>(async q => {
      switch (kind) {
        case 'team.create': await et.createTeam(q, user, f.get('name')); return { ok: 'Team created.' }
        case 'team.update': await et.updateTeam(q, user, team, { name: f.get('name'), weekdays: f.getAll('weekdays').join(','), holidays: f.get('holidays'), deadline: f.get('deadline'), notifyTime: f.get('notifyTime'), copyOwner: f.get('copyOwner') === 'on', emailEnabled: f.get('emailEnabled') === 'on', active: f.get('active') === 'on' }); return { ok: 'Team settings saved.' }
        case 'teacher.save': await et.saveTeacher(q, user, { id: f.get('id'), name: f.get('name'), email: f.get('email') }); return { ok: 'Teacher saved.' }
        case 'team.assign': for (const subj of et.CORE_SUBJECTS) await et.assignTeacher(q, user, team, subj, f.get(`t:${subj}`)); return { ok: 'Core teachers assigned.' }
        case 'account.create': { const r = await et.createTeacherAccount(q, user, s(f, 'teacher'), newAccount!); return { ok: 'Account created. Give these to the teacher privately; the password must be changed at first sign-in and is not shown again.', secrets: [{ label: 'Username', value: r.username }, { label: 'Temporary password', value: r.temporaryPassword }] } }
        case 'account.reset': { const r = await et.resetTeacherAccount(q, user, s(f, 'teacher'), resetPw!); return { ok: 'Password reset; the teacher’s sessions were signed out.', secrets: [{ label: 'Username', value: r.username }, { label: 'Temporary password', value: r.temporaryPassword }] } }
        case 'account.disable': await et.setTeacherAccountActive(q, user, s(f, 'teacher'), false); return { ok: 'Account disabled and signed out.' }
        case 'account.enable': await et.setTeacherAccountActive(q, user, s(f, 'teacher'), true); return { ok: 'Account enabled.' }
        case 'member.existing': await et.addExistingMember(q, user, team, s(f, 'student'), { firstName: f.get('firstName') || undefined, lastInitial: f.get('lastInitial') || undefined }); return { ok: 'Student added to East Time.' }
        case 'member.new': { const r = await et.addNewMember(q, user, team, f.get('firstName'), f.get('lastInitial'), memberCode!); return { ok: 'East Time-only account created. The student signs in on the main page with these.', secrets: [{ label: 'Sign-in name', value: r.signInName }, { label: 'Access code', value: r.accessCode }] } }
        case 'member.code': { const r = await et.resetMemberCode(q, user, team, s(f, 'student'), memberCode!); return { ok: 'New access code issued; the student was signed out. Give it to them privately.', secrets: [{ label: 'Sign-in name', value: r.signInName }, { label: 'Access code', value: r.accessCode }] } }
        case 'member.remove': await et.removeMember(q, user, team, s(f, 'student')); return { ok: 'Student removed. Past reports are kept.' }
        case 'notify.queue': await et.queueNotification(q, user, team, s(f, 'date'), await origin(), false); return { ok: 'Queued. It is sent at the next Apps Script run.' }
        case 'notify.simulate': { const m = await et.queueNotification(q, user, team, s(f, 'date'), await origin(), true); return { ok: `Simulated — nothing was sent. Would go to: ${m.recipients.join(', ') || '(no core teachers assigned)'}`, secrets: [{ label: 'Subject', value: m.subject }, { label: 'Body', value: m.body }] } }
        case 'notify.retry': await et.resolveNotification(q, user, s(f, 'id'), 'retry'); return { ok: 'Queued for the next Apps Script run.' }
        case 'notify.not-sent': await et.resolveNotification(q, user, s(f, 'id'), 'confirm-not-sent'); return { ok: 'Marked as failed. You can retry it now.' }
        case 'notify.was-sent': await et.resolveNotification(q, user, s(f, 'id'), 'confirm-sent'); return { ok: 'Marked as sent.' }
        case 'mail.settings': await et.saveMailSettings(q, user, { domain: f.get('domain'), approved: f.get('approved') === 'on', note: f.get('note'), enabled: f.get('enabled') === 'on' }); return { ok: 'Mail settings saved.' }
        case 'mail.key': { const k = await et.rotateMailKey(q, user); return { ok: 'New connection key. Paste it into the Apps Script project’s Script properties as D404_KEY. The previous key stops working now. It is not shown again.', secrets: [{ label: 'D404_KEY', value: k }] } }
        default: throw new GameError('Unknown action')
      }
    })
    revalidatePath('/teacher/east-time')
    return out
  } catch (e) { return fail(e) }
}

export async function submitEastTimeReport(_: EtState, f: FormData): Promise<EtState> {
  const user = await assertRole('student').catch(() => null)
  if (!user) return { error: 'Please sign in again.' }
  if (await rateLimited(`east-time-report:${user.id}`, 10, 5)) return { error: 'Too many attempts. Wait a few minutes.' }
  const db = await getDb()
  try {
    await db.tx(q => et.submitReport(q, user, {
      subjects: f.getAll('subjects'), assignments: f.get('assignments'), accomplishments: f.get('accomplishments'), progress: f.get('progress'),
      neededAssistance: f.get('neededAssistance'), assistance: f.get('assistance'), remaining: f.get('remaining'),
    }))
  } catch (e) { return fail(e) }
  revalidatePath('/east-time')
  return { ok: 'Submitted. Your report is final for today.' }
}
