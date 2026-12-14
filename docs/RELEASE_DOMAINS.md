# Stable web addresses (production and testing)

**Status (Sprint 17):** configured with the teacher's approval. Branch `staging` exists, and `dungeon-404-staging.vercel.app` is assigned to it (free; no DNS, no purchase). Deployment protection and environment variables are **unchanged**. Still open: whether the address asks for a Vercel login on school devices, and IT allow-listing. Nothing bypasses the school filter.

## The problem
The school filter blocks Vercel **preview** addresses: `dungeon-404-<hash>-degenrates.vercel.app` changes with every push, and `dungeon-404-git-<branch>-degenrates.vercel.app` changes with every branch. IT can't allow-list a moving target, and must not be asked to allow all of `*.vercel.app`.

## Current state (read-only check, 14 Dec 2026)
| Address | What it is | Notes |
|---|---|---|
| `https://dungeon-404.vercel.app` | **Production** (branch `main`) | The only address students should use today. Still the pre-Sprint-5 release |
| `dungeon-404-degenrates.vercel.app`, `dungeon-404-git-main-degenrates.vercel.app` | Automatic aliases of production | Don't share; use the short one |
| `dungeon-404-git-feature-launch-candidate-degenrates.vercel.app` | This sprint's preview (branch alias) | Blocked at school; behind Vercel login |
| Deployment protection | **Standard Protection** (`all_except_custom_domains`): previews and generated URLs require a Vercel login | Unchanged |
| Password protection, trusted IPs | off | Unchanged |

## Proposed stable testing address

**`https://dungeon-404-staging.vercel.app`**, always showing the latest build of one long-lived branch, `staging`.

| Setting | Proposed value | Why |
|---|---|---|
| Git branch | `staging`: created from the approved launch candidate. Feature branches merge **into `staging`** after review; `staging` is never merged into `main` automatically | One address that moves forward only when the teacher decides |
| Vercel domain | Add `dungeon-404-staging.vercel.app` in Project → Settings → Domains, **assigned to Git branch `staging`** (free; no DNS, because Vercel owns `vercel.app`). If the name is taken, use `dungeon-404-test.vercel.app` | Fixed hostname for IT to allow |
| Environment | Vercel **Preview** scope: `DEMO_MODE=true`, `AUTO_MIGRATE=false`, the demo database, its own passcodes | Fictional data only. Never the real-student database |
| Search engines | Vercel already sends `X-Robots-Tag: noindex` on preview deployments (seen on the launch-candidate preview). Confirm it on the new domain | Testing site stays out of search results |
| Deployment protection | **Decide after adding the domain.** Open it in a private window: if it asks for a Vercel login, school devices can't use it. Making it reachable without a Vercel login is a deployment-protection change and **needs your approval**. The app's own demo passcode still guards every sign-in either way | Don't weaken protection without a decision |

**What IT is asked to allow:** exactly two hostnames, `dungeon-404.vercel.app` and `dungeon-404-staging.vercel.app`. That's not a wildcard, and nothing else.

**Zero-setup fallback:** pushing a `staging` branch already gives the stable alias `dungeon-404-git-staging-degenrates.vercel.app`. It never changes, but it has the preview pattern the filter blocks and it's behind the Vercel login. It's useful only for the teacher at home.

### Steps (after approval; none done)
1. Create and push the `staging` branch from the approved launch-candidate commit.
2. Vercel → dungeon-404 → Settings → Domains → Add `dungeon-404-staging.vercel.app` → connect it to Git branch `staging`.
3. Confirm the Preview environment variables point at the **demo** database, not a real-student database (HOSTED_UPGRADE_RUNBOOK.md §9).
4. Check the address in a private window: it shows the right build, and whether it needs a Vercel login.
5. Send IT the request below.

## Option B: a district or custom domain (later, only if the district prefers it)
- `app.<domain>` for production and `test.<domain>` for staging. A domain costs money, and DNS needs IT.
- Some districts prefer allow-listing a school-owned domain. Ask IT before buying anything.

## Request for IT (template)
> Please allow these two hostnames for Mr./Ms. ___'s computer science classes:
> - `https://dungeon-404.vercel.app`: the classroom app.
> - `https://dungeon-404-staging.vercel.app`: the teacher's testing copy, with fictional data only.
>
> Both serve only this application. Please don't allow `*.vercel.app` as a whole. The technical summary is attached (docs/IT_TECHNICAL_SUMMARY.md).

## Rules
- Don't share preview hash URLs with students.
- Don't use proxies, alternate DNS, VPNs or any other workaround for the filter.
- Production changes only through a reviewed merge into `main`, after the teacher approves. Never promote a preview by hand.
