import 'server-only'
// OPTIONAL AI drafting. Off by default. It only runs when ALL of these are true:
//   1. an administrator enabled it in Settings (config.ai.enabled),
//   2. a monthly request limit above 0 is set and not yet reached,
//   3. ANTHROPIC_API_KEY is set as a server-side environment variable (never sent to the browser),
//   4. a signed-in teacher or admin asked for it in the Content Studio.
// The request contains ONLY the content type and the teacher's short theme text: never student names,
// rosters, grades or any classroom data. Every result is saved as a draft for teacher review.
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { Queryable } from '../db'
import type { GameConfig } from '../game/config'
import { generate, cleanTheme } from './generator.ts'
import { KIND_LABEL, type StudioInput, type StudioKind } from './schema.ts'

export function aiStatus(cfg: GameConfig, used: number) {
  const hasKey = !!process.env.ANTHROPIC_API_KEY
  const reasons: string[] = []
  if (!cfg.ai.enabled) reasons.push('AI drafting is turned off in Settings')
  if (cfg.ai.monthlyRequestLimit <= 0) reasons.push('the monthly request limit is 0')
  else if (used >= cfg.ai.monthlyRequestLimit) reasons.push('this month\'s request limit has been reached')
  if (!hasKey) reasons.push('no ANTHROPIC_API_KEY is configured on the server')
  return { available: reasons.length === 0, reasons, used, limit: cfg.ai.monthlyRequestLimit, model: cfg.ai.model }
}

export async function monthlyUsage(q: Queryable) {
  const [r] = await q.query<{ n: number }>(`select count(*)::int as n from ai_usage where created_at >= date_trunc('month', now())`)
  return r.n
}

const Ideas = z.object({
  ideas: z.array(z.object({
    name: z.string(),
    description: z.string(),
    flavor: z.string(),
  })),
})

const SYSTEM = `You write content for "Dungeon 404", an original, school-appropriate classroom game for students aged 11-14.
Tone: playful, sarcastic corporate sci-fi humor, never mean, scary, violent, romantic or edgy. No real brands, people, or franchises.
Rewards are cosmetic only and never affect grades. Keep names under 40 characters and descriptions under 200 characters.
"flavor" is one short extra line: a fictional item effect, a companion quip, a class ability, or an announcement line, depending on the type.`

export async function aiDrafts(q: Queryable, cfg: GameConfig, actorId: string, kind: StudioKind, themeRaw: string, count: number): Promise<StudioInput[]> {
  const status = aiStatus(cfg, await monthlyUsage(q))
  if (!status.available) throw new Error(`AI drafting is unavailable: ${status.reasons.join('; ')}.`)
  const theme = cleanTheme(themeRaw)
  const n = Math.min(5, Math.max(1, Math.trunc(count)))
  const client = new Anthropic({ maxRetries: 1, timeout: 60_000 })
  const response = await client.beta.messages.parse({
    model: cfg.ai.model,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(Ideas) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Write ${n} original ${KIND_LABEL[kind]} ideas${theme ? ` with the theme "${theme}"` : ''}.` }],
  })
  await q.query('insert into ai_usage(actor_id, purpose, input_tokens, output_tokens) values ($1,$2,$3,$4)', [actorId, `studio:${kind}`, response.usage.input_tokens, response.usage.output_tokens])
  if (response.stop_reason === 'refusal' || !response.parsed_output) throw new Error('The AI did not return usable ideas. Try a different theme or use the template generator.')
  return response.parsed_output.ideas.slice(0, n).map(idea => {
    // Art, rarity and unlock rules come from the template generator; the AI supplies only words.
    const base = generate(kind, theme)
    const data = { ...(base.data ?? {}) }
    if (kind === 'item') data.effect = idea.flavor
    if (kind === 'companion') data.quips = [idea.flavor]
    if (kind === 'class' || kind === 'race') data.abilityText = idea.flavor
    if (kind === 'achievement' || kind === 'boss') data[kind === 'boss' ? 'intro' : 'announce'] = idea.flavor
    return { ...base, name: idea.name, description: idea.description, data }
  })
}
