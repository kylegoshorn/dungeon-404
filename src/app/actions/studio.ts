'use server'
// Content Studio: generate → preview → edit → review art → set unlocks → approve → publish → retire.
// Staff only. Students can never create content or send prompts; they only ever see published content.
import { randomInt } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { getDb, j, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { audit, getConfig, activeSeasonId } from '@/lib/game/engine'
import { cleanContent, StudioError, ID_PREFIX, slugify, STUDIO_KINDS, type StudioInput, type StudioKind } from '@/lib/studio/schema'
import { generate } from '@/lib/studio/generator'
import { aiDrafts } from '@/lib/studio/ai'
import { assertEditable, assertTransition } from '@/lib/studio/permissions'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function run<T>(fn: (q: Queryable, u: SessionUser) => Promise<T>, limit = 120): Promise<Result<T>> {
  try {
    const u = await assertRole('teacher', 'admin')
    if (await rateLimited(`studio:${u.id}`, limit, 1)) return { ok: false, error: 'Too many studio actions in one minute.' }
    const db = await getDb()
    const data = await db.tx(q => fn(q, u))
    revalidatePath('/', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof StudioError) return { ok: false, error: e.message }
    const m = (e as Error).message ?? ''
    if (m === 'Not authorized') return { ok: false, error: 'Please sign in again.' }
    if (m.startsWith('AI drafting') || m.startsWith('The AI')) return { ok: false, error: m }
    console.error('[studio]', e)
    return { ok: false, error: 'The studio could not save that. Nothing was changed.' }
  }
}

const GRADES = ['6th', '7th', '8th']
type Extra = { grades?: string[]; seasonal?: boolean }

async function insertDraft(q: Queryable, u: SessionUser, input: StudioInput, origin: 'template' | 'ai' | 'teacher', extra: Extra = {}) {
  const c = cleanContent(input)
  const id = `${ID_PREFIX[c.kind]}-${slugify(c.name)}-${randomInt(1000, 9999)}`.slice(0, 64)
  const grades = (extra.grades ?? GRADES).filter(g => GRADES.includes(g))
  const season = extra.seasonal ? await activeSeasonId(q) : null
  const [{ n }] = await q.query<{ n: number }>('select coalesce(max(sort_order), 0)::int + 1 as n from content where kind = $1', [c.kind])
  await q.query(`insert into content(id, kind, name, rarity, slot, description, data, status, origin, grades, season_id, sort_order, created_by)
    values ($1,$2,$3,$4,$5,$6,$7::jsonb,'draft',$8, array(select jsonb_array_elements_text($9::jsonb)), $10, $11, $12)`,
  [id, c.kind, c.name, c.rarity, c.slot, c.description, j(c.data), origin, j(grades.length ? grades : GRADES), season, n, u.id])
  return id
}

export async function generateDraftsAction(kind: string, theme: string, count: number, useAi: boolean) {
  return run(async (q, u) => {
    if (!STUDIO_KINDS.includes(kind as StudioKind)) throw new StudioError('Unknown content type')
    const n = Math.min(useAi ? 5 : 10, Math.max(1, Math.trunc(count) || 1))
    const inputs = useAi ? await aiDrafts(q, await getConfig(q), u.id, kind as StudioKind, theme, n) : Array.from({ length: n }, () => generate(kind as StudioKind, theme))
    const ids: string[] = []
    for (const i of inputs) ids.push(await insertDraft(q, u, i, useAi ? 'ai' : 'template'))
    await audit(q, u.id, useAi ? 'studio.ai_generate' : 'studio.generate', 'content', kind, { count: ids.length })
    return { ids }
  }, useAi ? 10 : 60)
}

export async function createContentAction(input: StudioInput, extra: Extra = {}) {
  return run(async (q, u) => {
    const id = await insertDraft(q, u, input, 'teacher', extra)
    await audit(q, u.id, 'studio.create', 'content', id)
    return { id }
  })
}

export async function updateContentAction(id: string, input: StudioInput, extra: Extra = {}) {
  return run(async (q, u) => {
    const [row] = await q.query<{ kind: string; status: string; created_by: string | null; origin: string }>('select kind, status, created_by, origin from content where id = $1 for update', [id])
    if (!row) throw new StudioError('Content not found')
    assertEditable(u, row)
    if (row.kind !== input.kind) throw new StudioError('Content type cannot be changed')
    const c = cleanContent(input)
    // The form does not show the collection, so keep it: losing it would put an unreleased item into the loot pool.
    const [was] = await q.query<{ collection: string | null }>(`select data->>'collection' as collection from content where id = $1`, [id])
    if (was?.collection) c.data.collection = was.collection
    const grades = (extra.grades ?? GRADES).filter(g => GRADES.includes(g))
    const season = extra.seasonal ? await activeSeasonId(q) : null
    // Editing approved content sends it back to review. Edits to published content apply immediately and are audited.
    const status = row.status === 'approved' ? 'review' : row.status
    await q.query(`update content set name=$2, rarity=$3, slot=$4, description=$5, data=$6::jsonb, grades=array(select jsonb_array_elements_text($7::jsonb)), season_id=$8, status=$9, updated_at=now() where id=$1`,
      [id, c.name, c.rarity, c.slot, c.description, j(c.data), j(grades.length ? grades : GRADES), season, status])
    await audit(q, u.id, 'studio.update', 'content', id, { status })
    return { id }
  })
}

const NEXT: Record<string, string[]> = {
  draft: ['review', 'retired'],
  review: ['draft', 'approved', 'retired'],
  approved: ['draft', 'published', 'retired'],
  published: ['retired'],
  retired: ['draft', 'published'],
}

export async function setContentStatusAction(id: string, status: string, checks: { artReviewed?: boolean; unlocksReviewed?: boolean } = {}) {
  return run(async (q, u) => {
    const [row] = await q.query<{ status: string; kind: string; data: Record<string, unknown>; created_by: string | null; origin: string }>('select status, kind, data, created_by, origin from content where id = $1 for update', [id])
    if (!row) throw new StudioError('Content not found')
    assertTransition(u, row, status)
    if (!NEXT[row.status]?.includes(status)) throw new StudioError(`Cannot move from ${row.status} to ${status}`)
    if (status === 'approved' && (!checks.artReviewed || !checks.unlocksReviewed)) throw new StudioError('Confirm you reviewed the art and the unlock rules before approving')
    if (status === 'published' && row.kind === 'achievement' && row.data?.reward) {
      const [r] = await q.query<{ status: string }>('select status from content where id = $1', [row.data.reward])
      if (!r || r.status !== 'published') throw new StudioError('Publish the reward collectible first')
    }
    await q.query(`update content set status = $2, published_at = case when $2 = 'published' then coalesce(published_at, now()) else published_at end, updated_at = now() where id = $1`, [id, status])
    await audit(q, u.id, `studio.${status}`, 'content', id, { from: row.status })
    return { status }
  })
}

export async function deleteDraftAction(id: string) {
  return run(async (q, u) => {
    const [row] = await q.query<{ status: string; created_by: string | null; origin: string }>('select status, created_by, origin from content where id = $1 for update', [id])
    if (row) assertEditable(u, row)
    const rows = await q.query(`delete from content where id = $1 and status in ('draft','review') and origin <> 'library' and published_at is null returning id`, [id])
    if (!rows.length) throw new StudioError('Only unpublished drafts can be deleted. Retire published content instead.')
    await audit(q, u.id, 'studio.delete', 'content', id)
  })
}
