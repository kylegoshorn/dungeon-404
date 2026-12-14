# Stable web addresses (production and development)

**Status:** plan only. No domain was purchased, no DNS was changed, no Vercel domain or environment setting was changed, and nothing here bypasses school filtering.

## The problem
The school's filter blocks Vercel **preview** URLs (`dungeon-404-<hash>-degenrates.vercel.app` and `dungeon-404-git-<branch>-degenrates.vercel.app`). Each push creates a new hash URL, so asking IT to allow them one at a time doesn't work. Students and teachers need addresses that never change.

## Current state (checked read-only on 2026-12-14)
| Address | What it is | Stable? |
|---|---|---|
| `https://dungeon-404.vercel.app` | Production domain of the Vercel project (only domain attached) | **Yes** — the classroom address today |
| `dungeon-404-git-feature-convergence-degenrates.vercel.app` | Branch alias for `feature/convergence` previews | Stable per branch, but a preview (blocked at school) |
| `dungeon-404-<hash>-degenrates.vercel.app` | Per-commit previews | No |

## Recommended setup (needs your approval for each step)

### Option A: no purchase (recommended first)
1. **Production:** keep `https://dungeon-404.vercel.app`. Ask district IT to allow this one hostname (not `*.vercel.app`).
2. **Development:** in Vercel, attach a second free `*.vercel.app` name, e.g. `dungeon-404-dev.vercel.app`, to a fixed branch (Project → Settings → Domains → Add → choose the Git branch, e.g. `develop` or `feature/convergence`). It always shows that branch's latest successful build. Ask IT to allow it **only if** you want to test at school, and only with demo data.
3. The development address must use **Preview** environment variables: `DEMO_MODE=true`, its own `DEMO_PASSCODE`, and a **separate, fictional-data database**, never the production `DATABASE_URL`. Production keeps `DEMO_MODE` off and `AUTO_MIGRATE=false`.

### Option B: a custom domain (later, if the district prefers)
- Buy a domain (e.g. `dungeon404.example`). This costs money and needs your approval.
- Use `app.<domain>` for production and `dev.<domain>` for development. Both are added in Vercel; DNS is either CNAME `cname.vercel-dns.com` or Vercel nameservers.
- Some districts allow-list whole school-owned domains more easily. Ask IT which they prefer before buying.

## What IT needs (template)
> Please allow `https://dungeon-404.vercel.app` (classroom web app for Mr./Ms. ___'s computer science classes). It serves only this application. Student data is stored with Vercel/Supabase under [district approval reference]. Optional: `https://dungeon-404-dev.vercel.app` (teacher testing, fictional data only).

## Rules
- Do not share preview hash URLs with students.
- Do not use proxies, alternate DNS, or other workarounds to get past the filter.
- Promote to production only after you approve, and only from a reviewed branch (never by merging into `main` without review).
