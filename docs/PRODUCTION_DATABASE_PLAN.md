# Production database separation plan

**Status: plan only.** Nothing in this document has been created, purchased or changed. Each step marked **Approval** needs the teacher (and where noted the district) to decide first.

## Why

The Supabase project `jlcadmjgqupqjjjfajma` is, and stays, the **demonstration database**:
- fictional students only;
- `DEMO_MODE=true`;
- shared by staging and every preview deployment.

Real students need a database that only the production deployment can reach. A preview build of any branch, or a public repository change, must never be able to read real student records.

## 1. Recommended arrangement

| Option | Cost | Ownership | Notes |
|---|---|---|---|
| **A. A second Supabase project on the free plan** ("Dungeon 404 Production") | $0 while within free limits (500 MB database, 2 projects per free organization) | Teacher's own Supabase organization, or a district organization (see §2) | Same engine and migrations as today, so the tested scripts apply unchanged. **Free projects pause after about a week with no activity**, and the free plan has **no downloadable backups**: our own `pg_dump` (runbook §4) is then the only backup. |
| B. Supabase Pro for the production project | about $25/month per organization (verify current pricing) | Same | Daily backups, no pausing. **Paid service: needs approval.** |
| C. A district-provided PostgreSQL 15+ database | District | District IT | Best for ownership and retention policy. The app needs only a standard `postgres://` connection string with TLS. Needs IT to allow inbound connections from Vercel. |

**Recommendation:** ask the district first whether they want to own the database (option C, or option A/B created inside a district-owned Supabase organization). If the district has no preference and accepts Supabase as a processor, start with option A. Move to B once real classes depend on it, because of the pausing and backup limits.

## 2. Ownership and access

- Owner: a district account or the teacher's school account, not a personal email. Record who the owner is.
- Two people with dashboard access at most: the teacher and one named district contact.
- No other application, and no OASIS project, shares this database.
- The database password and `DATABASE_URL` live only in Vercel **Production** environment variables and in the teacher's password manager. They never go in the repository or in chat.
- Supabase Data API: keep RLS on every table with no `anon`/`authenticated` grants, exactly as on the demo project. The app connects server-side only.

## 3. Environment separation

| Setting | Demo (today) | Production (planned) |
|---|---|---|
| `DATABASE_URL` | demo project | **production project, Production scope only** |
| `DEMO_MODE` | `true` | **unset / `false`** |
| `AUTO_MIGRATE` | `false` | `false` |
| `DEMO_PASSCODE` | set | **removed** |
| `ADMIN_PASSCODE`, session secret | demo values | **new values**, generated for production only |
| Preview and staging deployments | demo database | still the **demo** database. They must never receive the production URL. |

Check before go-live: in Vercel ▸ Settings ▸ Environment Variables, the production `DATABASE_URL` must be ticked for **Production only**. Then open a preview deployment's *Admin ▸ System* page and confirm it reports the demo project.

## 4. Initial schema installation

1. Create the empty project (**Approval**).
2. From the teacher's Mac, in a fresh clone at the approved release commit, run `npm run db:migrate` against the new URL once. All migrations 001–012 apply in order; the script refuses the OASIS project.
3. Run the read-only post-checks from `docs/HOSTED_UPGRADE_RUNBOOK.md` §7:
   - 15 migrations;
   - RLS on every table;
   - zero Data API grants;
   - the Supabase security advisor shows only "RLS enabled, no policy".

## 5. Required content seeding

Production needs the content library (races, classes, items, achievements, worlds, floors, bosses), **not** the fictional students.
- Use `npm run db:content` (`syncContent`). It adds the library and curriculum templates and never adds students. Do **not** use `db:seed` / `db:setup`: they create the fictional demo roster.
- With `AUTO_MIGRATE=false` and a `DATABASE_URL`, the app never seeds by itself (`src/lib/db.ts`).
- **Still to verify on a local copy before go-live:**
  - how the first administrator account and the `settings` row are created in an empty production database (`db:content` creates neither);
  - the resulting row counts.
- The 6 Bell Work achievements stay unpublished at 0 XP until the teacher reviews them.

## 6. Teacher accounts

- Create the real administrator and teacher accounts through *Administration ▸ Accounts*, with strong passwords and a new `ADMIN_PASSCODE`.
- No demo teacher accounts exist in production, because the demo seed is not run.

## 7. Student roster import

1. Export from the student information system: first name, last name, grade, period, plus district ID or school email for matching.
2. *Roster Import*: dry-run preview → resolve "Needs decision" rows → approve. Do this only after the district student-data approval (**Approval**).
3. Print the sign-in cards. Codes are shown once and stored only as a hash.

## 8. Classroom creation

- Create one classroom per period through the Quarterly Setup Wizard.
- Set the Bell Work schedule for each period: standard, Wednesday and two-hour delay. **Sixth-grade times must come from the teacher; none are invented.**

## 9. Curriculum import

- Upload `Computer_Science_Pacing_Guide_Final.xlsx` through *Pacing Guide & Curriculum*.
- Review, apply, and create a plan for each class.
- The workbook stays out of the repository.

## 10. Backups

| What | When | How |
|---|---|---|
| Full logical backup | Before every migration or release; weekly during the quarter | `pg_dump` 17+ from the teacher's Mac (runbook §4) into an encrypted folder |
| Restore check | Every backup used before a change | Restore into local Postgres 17 and compare the fingerprint (runbook §5) |
| Exports | Each grading week | Canvas CSV and Excel exports are kept as part of the normal workflow |

On Supabase Pro, daily platform backups add to (not replace) the `pg_dump` routine.

## 11. Data retention and deletion

- **Approval (district):** how long records are kept after a student leaves; who may request deletion; how deletion is confirmed.
- The app deactivates students and never deletes them. A deletion procedure will need a reviewed SQL script, run by the teacher after a backup. It has not been written.
- Backups follow the same retention period. Old dump files are deleted when they expire.

## 12. Production deployment

1. Acceptance test passes on staging (CLASSROOM_ACCEPTANCE_TEST.md, including the device sections).
2. **Approval:** the release commit and the production environment variables (§3).
3. Fast-forward `main` to the approved commit. Vercel deploys production.
4. Smoke test: sign-in, Today's Classroom, the projector, and one student sign-in on an iPad.

## 13. Rollback

- **App:** Vercel *Instant Rollback* to the previous production deployment (recorded in HANDOFF.md before each release).
- **Database:**
  - Migrations are additive, so the previous app version keeps working on the newer schema.
  - For 011/012 specifically, `db/ops/rollback-curriculum-011-012.sql` removes the new tables only while they are empty.
  - Otherwise, restore the pre-release `pg_dump` into a new project and repoint `DATABASE_URL`. This is approval-only.

## Open questions (cost and ownership)

1. Does the district want to own the production database or its Supabase organization?
2. Are Supabase and Vercel on the district's approved processor list?
3. Is a paid tier (about $25/month) acceptable once real classes depend on it, and who pays?
4. What retention period applies, and who handles deletion requests?
5. Should the repository become private before real use? Private repositories on Vercel's free tier have deployment limits; check before switching.
6. Is a district-hosted PostgreSQL available and reachable from Vercel?
