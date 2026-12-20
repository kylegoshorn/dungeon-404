# Teacher Cockpit Redesign — work in progress

Base: `feature/january-classroom-readiness` at `fdd31396f0a910295ec5872b673cd7cb1f92a8ce`. Ascension remains on its separate branch; do not overwrite or merge it as part of this work.

## First milestone

The teacher shell now offers Morning Setup, Teach Live, Live CFU, Broadcast and Timer shortcuts to existing authorized workspaces. The header provides a class-period selector and shared-projector controls for assigned grades, CFU, Music, East and Timer. The same projector window is reused; selecting a period does not select a projector channel. The existing room timer's timestamp model supplies the running badge. It is browser-shared storage, not a cross-device server timer.

The new staff-only music presentation queries only song title, artist, release year and publication status for the active season. It does not query video URLs, reviews, student names or grades. No schema, reward or attendance changes were made.

A fictional PGlite demo verified switching the shared window from Music to seventh grade while the teacher remained in the workspace, then changing the teacher's selected period to sixth grade without changing the projected seventh grade. The grade displayed a waiting message because no demo lesson was locked. The existing seating chart, XP modes and help modes are reused.

The configured project help policy is three free helps and then a configured deduction (`src/lib/game/config.ts`). The requested mockup says two. This milestone does not change the policy.

## Verification

- Before changes: 331 tests passed, none failed or skipped (isolated fictional data).
- First milestone: 14 focused navigation and projector tests passed; TypeScript and the production build passed.
- The demo is disposable and is not a protected persistent Vercel preview. No production data, databases, migrations, deployment or Miller application was changed.

## Still required

The classroom-day workflow is not complete. Morning Setup still uses the existing expanded display center, without the requested compact three-card confirmation, editing modal or confirmation badge. Teach Live has the existing seating chart with XP, help and attendance, but does not yet provide the unified Bell Work Excused mode, filters, quick popover or the requested integrated workflow. CFU, Broadcast and Timer remain existing separate pages, not the full redesigned workspaces. Projector connection indicator, comprehensive timer design, all device checks, synthetic end-to-end workflows, a protected isolated preview and final regression are still needed.

Do not deploy this checkpoint to production. Preserve existing reward, timing, classroom ownership and privacy protections. The shared-room timer remains scoped to browser storage. Server-backed class timer behavior and room-timer behavior must not be conflated.
