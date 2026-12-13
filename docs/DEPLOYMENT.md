# Deploying Dungeon 404 (separate accounts only)

Dungeon 404 must run in its **own** GitHub repository, **own** Supabase project and **own** Vercel project. Never point it at the OASIS database, reuse OASIS environment variables, or add it to the OASIS Vercel project.

Everything below fits within free tiers: a Supabase free project, a Vercel Hobby project and a free GitHub repository. Nothing needs a paid plan. The optional AI drafting feature is the only thing that can cost money, and it is off by default.

## 1. GitHub repository
1. On GitHub, create an **empty** repository named `dungeon-404`. Choose private or public; don't add a README.
2. From this folder:
   ```bash
   git remote add origin https://github.com/<you>/dungeon-404.git
   git push -u origin main
   ```

## 2. Supabase project "Dungeon 404"
1. In Supabase, choose **New project**, name it `Dungeon 404` and select the free plan. Save the database password somewhere safe.
2. Open **Connect** and copy the **Transaction pooler** connection string (port `6543`), then replace `[YOUR-PASSWORD]` in it.
3. Create the schema and the demo data **once**, from your computer:
   ```bash
   DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres" npm run db:setup
   ```
   This applies `db/migrations/*.sql`, enables RLS on every table, revokes table access from the `anon`/`authenticated` API roles and seeds the content library and the fictional demo classroom. You can safely run it again; it skips anything already done.
4. Dungeon 404 does **not** use Supabase Auth or the Supabase client keys. The server connects with the database connection string only. You don't need to copy the publishable or anon key anywhere.

## 3. Vercel project `dungeon-404`
1. In Vercel, choose **Add New → Project** and import the `dungeon-404` repository. Make sure **Framework Preset = Next.js** and **Node.js 22.x** (Settings → Build and Deployment); a blank preset deploys but every page returns 404.
2. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Dungeon 404 transaction pooler string from step 2 |
   | `DEMO_MODE` | `true` while demonstrating; `false` to hide the one-click demo logins |
   | `DEMO_PASSCODE` | recommended: any phrase. The public demo login then needs this passcode. |
   | `ADMIN_PASSCODE` | **required for any admin access on a deployment**: 12+ characters. Without it, admin sign-in is disabled. Changing it signs every admin out. |
   | `AUTO_MIGRATE` | `false` normally. `true` makes the first request apply pending migrations and seed an empty database (safe to repeat and safe under concurrent cold starts: both steps take a Postgres advisory lock). |
   | `ANTHROPIC_API_KEY` | *optional*, leave unset unless you approve AI drafting costs |

3. Deploy. The URL will be `https://dungeon-404-<something>.vercel.app`, or `dungeon-404.vercel.app` if that name is free.

## 4. After the first deploy
- Sign in as `demo.overseer` / `overseer-404` **plus your `ADMIN_PASSCODE`** in the *Administrator passcode* field. On a public URL, also set `DEMO_PASSCODE`.
- Check `/api/health`: it reports database connectivity, applied migrations and whether the demo is seeded (no secrets).
- Open **Settings** to check the expectations, grade weights and game rules.
- Optional AI: set `ANTHROPIC_API_KEY` in Vercel, then in **Settings → AI drafting**, enable it and set a **monthly request limit**. Every request is billed by Anthropic to the account that owns the key. The model defaults to `claude-opus-5-5` and can be changed in Settings.

## Resetting the demo
**Demo Controls → Reset demo** (admin only, type `RESET DEMO`) wipes and reseeds everything. It refuses to run if any non-demo account exists or if `DEMO_MODE` is not `true`.

## Local development against Supabase
Put `DATABASE_URL` in `.env.local` (gitignored). Without it, the app uses the embedded local database in `.data/`.
