import Link from 'next/link'
import type { getCrawler } from '@/lib/crawler-data'
import {
  Avatar,
  ClassEmblem,
  ContentArt,
  Glyph,
  type ContentLike,
} from '@/components/art'
import { CompanionQuip } from '@/components/ticker'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { weekForFloor, worldForFloor } from '@/lib/worlds'

export function CrawlerIdentity({
  c,
}: {
  c: NonNullable<Awaited<ReturnType<typeof getCrawler>>>
}) {
  const s = c.s,
    companion = c.equipped.companion
  return (
    <section className="panel" aria-labelledby="id-h">
      <h2 id="id-h" className="sr">
        Your crawler
      </h2>
      <div className="identity">
        <div style={{ position: 'relative' }}>
          <Avatar
            size={170}
            raceArt={(c.race?.data?.art as string) ?? null}
            appearance={appearanceFromPrefs(s.prefs)}
            palette={s.palette}
            frameArt={c.equipped.frame?.data?.art as string}
            backgroundArt={c.equipped.background?.data?.art as string}
            headwear={c.equipped.headwear as ContentLike}
            accessory={c.equipped.accessory as ContentLike}
            label={`${s.crawler_name}'s portrait`}
          />
          <span style={{ position: 'absolute', left: -6, bottom: -4 }}>
            <ClassEmblem klass={c.klass as ContentLike} size={54} />
          </span>
        </div>
        <div className="stack" style={{ gap: '.45rem' }}>
          <p className="name">{s.crawler_name}</p>
          <div className="title">« {c.title} »</div>
          <div>
            <strong>{c.race?.name ?? 'Unregistered Crawler'}</strong> ·{' '}
            <strong>{c.klass?.name ?? 'Unemployed'}</strong>
          </div>
          {c.combo && <div className="combo">{c.combo}</div>}
          <div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="mono">
                LEVEL {c.progress.level}
                {c.progress.max ? ' · MAX' : ''}
              </span>
              <span className="mono dim">
                {c.progress.max
                  ? 'Maximum level reached'
                  : `${c.progress.needed} XP to level ${c.progress.level + 1}`}
              </span>
            </div>
            <div
              className="bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={c.progress.pct}
              aria-label="Progress to next level"
            >
              <span style={{ width: `${c.progress.pct}%` }} />
            </div>
          </div>
        </div>
      </div>
      <div className="stats" style={{ marginTop: '1rem' }}>
        <div className="stat">
          <div className="k">Total XP</div>
          <div className="v gold">{s.xp}</div>
        </div>
        <div className="stat">
          <div className="k">Level</div>
          <div className="v portal">{s.level}</div>
        </div>
        <div className="stat">
          <div className="k">{worldForFloor(c.floor).name}</div>
          <div className="v term">Wk {weekForFloor(c.floor)}</div>
        </div>
        <Link
          href="/crawler/loot"
          className="stat"
          style={{ textDecoration: 'none', color: 'inherit' }}
        >
          <div className="k">Unopened Boxes</div>
          <div className="v gold">{c.unopened}</div>
        </Link>
        <div className="stat">
          <div className="k">Keycards</div>
          <div
            className="v"
            role="img"
            aria-label={`Copper ${s.copper_key ? 'earned' : 'not yet'}, Jade ${s.jade_key ? 'earned' : 'not yet'}, Crystal ${s.crystal_key ? 'earned' : 'not yet'}`}
          >
            <span style={{ opacity: s.copper_key ? 1 : 0.25 }}>
              <Glyph glyph="key" color="#d9734e" size={28} />
            </span>
            <span style={{ opacity: s.jade_key ? 1 : 0.25 }}>
              <Glyph glyph="key" color="#4fd18b" size={28} />
            </span>
            <span style={{ opacity: s.crystal_key ? 1 : 0.25 }}>
              <Glyph glyph="key" color="#9cd6ff" size={28} />
            </span>
          </div>
        </div>
        <div className="stat">
          <div className="k">Salvage</div>
          <div className="v">{s.salvage}</div>
        </div>
      </div>
      {companion && (
        <div className="row" style={{ marginTop: '1rem' }}>
          <ContentArt item={companion as ContentLike} size={64} />
          <CompanionQuip
            name={companion.name}
            quips={
              c.cfg.companionQuips
                ? ((companion.data?.quips as string[]) ?? [])
                : []
            }
          />
        </div>
      )}
    </section>
  )
}
