import { requireStudent } from '@/lib/auth'
import { getCrawler, getSelectionData } from '@/lib/crawler-data'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { CharacterSelect } from './select'
import { AscensionPanel } from './ascension'
import { getDb } from '@/lib/db'
import { ascensionReady, ownProgress } from '@/lib/ascension/server'
import { appearanceManifest } from '@/lib/ascension/manifest'
import { resolveEvolutionAppearance } from '@/lib/ascension/evolution'
import { crawlerPortraitPath } from '@/lib/art/painted'
import { borderOf } from '@/lib/art/customize'
import { isAppearance } from '@/lib/art/appearance'

export const metadata = { title: 'Character Selection' }

export default async function CharacterPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const data = await getSelectionData(c)
  const strip = (r: Record<string, unknown>) => ({ id: r.id as string, kind: r.kind as string, name: r.name as string, rarity: r.rarity as string, description: r.description as string, data: r.data as Record<string, unknown>, available: r.available as boolean, requirement: r.requirement as string })
  const appearance = appearanceFromPrefs(c.s.prefs)
  const db = await getDb()
  // Review L-2: both Ascension tables (080) must exist; otherwise the panel is simply not shown (XP is unaffected).
  const progress = (await ascensionReady(db)) ? await db.tx(q => ownProgress(q,user)) : null
  const fallbackPath = crawlerPortraitPath((c.race?.data?.art as string) ?? null, appearance) ?? null
  const preview = progress && isAppearance(appearance) && c.s.race_id && fallbackPath ? resolveEvolutionAppearance(appearanceManifest(), {raceId:c.s.race_id,variant:appearance,level:progress.highestLevel,fallbackPath,requestedStage:progress.selectedStage ?? undefined}) : null
  return (
    <div className="stack">
    <CharacterSelect
      appearance={appearance}
      cosmetics={{backdrop:c.backdrop,border:borderOf(c.s.prefs).color,frameArt:(c.equipped.frame?.data?.art as string)??null,backgroundArt:(c.equipped.background?.data?.art as string)??null,headwear:c.equipped.headwear as never,accessory:c.equipped.accessory as never}}
      crawler={{ name: c.s.crawler_name, level: c.s.level, palette: c.s.palette, raceId: c.s.race_id, classId: c.s.class_id }}
      races={data.races.map(strip)} classes={data.classes.map(strip)}
      raceLock={data.raceLock} classUnlock={c.cfg.classUnlockLevel}
      cooldownUntil={data.cooldownUntil} cooldownDays={c.cfg.identityChangeCooldownDays}
    />
    {progress && <AscensionPanel initial={progress} level={c.s.level} xp={c.s.xp} race={c.race?.name ?? 'No race selected'} klass={c.klass?.name ?? 'No class selected'} portrait={preview?.path ?? fallbackPath} actualStage={preview?.stage ?? 'initiate'} fallback={preview?.fallback ?? false}/>}
    </div>
  )
}
