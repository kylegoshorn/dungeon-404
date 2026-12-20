import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stageForLevel, resolveEvolutionAppearance, type AppearanceEntry } from '../src/lib/ascension/evolution.ts'

const art: AppearanceEntry[] = [
  { raceId: 'race-human', variant: 'boy', stage: 'initiate', path: '/base.webp', availability: 'available' },
  { raceId: 'race-human', variant: 'boy', stage: 'adventurer', path: '/five.webp', availability: 'available' },
  { raceId: 'race-human', variant: 'boy', stage: 'vanguard', path: '/ten.webp', availability: 'available' },
  { raceId: 'race-human', variant: 'boy', stage: 'champion', path: '/future.webp', availability: 'upcoming' },
  { raceId: 'race-human', variant: 'boy', stage: 'vanguard', path: '/scout.webp', availability: 'available', loadout: 'scout' },
]

test('evolution milestones respect the existing level and clamp invalid values', () => {
  assert.deepEqual([0,1,4,5,9,10,14,15,19,20,25,NaN].map(stageForLevel),
    ['initiate','initiate','initiate','adventurer','adventurer','vanguard','vanguard','champion','champion','ascended','ascended','initiate'])
})

test('highest available unlocked art is used, not upcoming, other variants or future milestones', () => {
  assert.deepEqual(resolveEvolutionAppearance(art, {raceId:'race-human',variant:'boy',level:19,fallbackPath:'/base.webp'}), {path:'/ten.webp',stage:'vanguard',fallback:true})
  assert.equal(resolveEvolutionAppearance(art, {raceId:'race-human',variant:'boy',level:4,fallbackPath:'/base.webp'}).path, '/base.webp')
  assert.equal(resolveEvolutionAppearance(art, {raceId:'race-human',variant:'girl',level:20,fallbackPath:'/girl.webp'}).path, '/girl.webp')
})

test('previous unlocked stages and optional visual themes are explicit, with safe missing-art fallbacks', () => {
  assert.equal(resolveEvolutionAppearance(art,{raceId:'race-human',variant:'boy',level:20,requestedStage:'adventurer',fallbackPath:'/base.webp'}).path,'/five.webp')
  assert.equal(resolveEvolutionAppearance(art,{raceId:'race-human',variant:'boy',level:10,loadout:'scout',fallbackPath:'/base.webp'}).path,'/scout.webp')
  assert.equal(resolveEvolutionAppearance(art,{raceId:'race-human',variant:'boy',level:10,fallbackPath:'/base.webp'}).path,'/ten.webp')
  assert.equal(resolveEvolutionAppearance(art,{raceId:'race-human',variant:'boy',level:4,requestedStage:'vanguard',fallbackPath:'/base.webp'}).path,'/base.webp')
  assert.equal(resolveEvolutionAppearance([], {raceId:'race-human',variant:'boy',level:10,fallbackPath:'/base.webp'}).path,'/base.webp')
})

test('manifest reuses registered starter portraits without inventing additional artwork', async () => {
  const { appearanceManifest } = await import('../src/lib/ascension/manifest.ts')
  const entries = appearanceManifest()
  assert.equal(entries.length, 66)
  assert.equal(entries.filter(e => e.raceId === 'crawler-recruit').length, 2)
  assert.equal(new Set(entries.map(e => e.path)).size, 66)
  assert.equal(entries.filter(e => e.stage === 'initiate').length, 62)
  assert.ok(entries.every(e => e.availability === 'available' && e.path.startsWith('/art/crawl/')))
  assert.equal(resolveEvolutionAppearance(entries, {raceId:'race-slime',variant:'boy',level:20,fallbackPath:'/base.webp'}).path, '/art/crawl/race-slime-boy-ascended.webp')
})
