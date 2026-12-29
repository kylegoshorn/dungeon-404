# Local acceptance on the Mac with physical iPads (fictional data, no hosted database)

There is no separate hosted test database, and the staging site may share the production database, so **all fictional acceptance happens here**. It costs nothing and needs no new service.

The sandbox:
- is a copy of the approved commit running on the Mac;
- uses its own embedded database in `./.rehearsal`;
- sets its clock to the instant you choose;
- loads fictional data only.

It refuses to start if `DATABASE_URL` or `VERCEL` is set in the shell, so it cannot reach the hosted database.

## 1. Start it (home, before Jan 4)
Open a **fresh** Terminal window. Do not reuse the one from the migration runbook, which may have `DATABASE_URL` set.

```bash
cd ~/dungeon-404 && git checkout --detach e614036bc4b8281ca91621ba7288e48c8c59d66d && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z reset
```
The time is launch day, 9:20 a.m. in Indianapolis.

| Where | Address |
|---|---|
| Mac | http://127.0.0.1:3098 |
| iPad (same home Wi-Fi) | the `https://<Mac Wi-Fi address>:3443` line the script prints |

- On the iPad, Safari warns that the connection is not private. That warning is expected: the certificate was made by the sandbox on your Mac, lasts 30 days and is stored in `./.rehearsal/tls`. Tap **Show Details ▸ visit this website**.
- HTTPS is needed because the app keeps sign-ins in secure (HTTPS-only) cookies, exactly as in production.
- The app itself still listens only on the Mac (127.0.0.1). The HTTPS front door forwards to it and stops when you press Ctrl-C.
- Use it on your home network only, not on school Wi-Fi.
- To start again with fresh fictional data: the same command with `reset`.
- To change the clock, use **Change time** in the yellow REHEARSAL bar (teacher sign-in). No restart is needed, and no student data, on-time record or XP changes. The controls exist only in this sandbox; the hosted site has no such page or address.
- Always use the `https://` address on an iPad. With `http://<Mac address>` the sign-in returns to the sign-in page, because the app's sign-in cookie is HTTPS-only (kept on purpose).

Checked in the build container on 23 Dec 2026:
- an emulated iPad (WebKit) signed in over the LAN HTTPS address, and the secure cookie was kept;
- Teach Live chose **8th Grade · Period 1** automatically;
- the plain app port was not reachable from the network address.

**Claude has not tested a physical iPad.** Mr. Goshorn completed a physical Mac and iPad pass on 23 Dec 2026 against `b8ba79e`; the corrections from it are in `docs/classroom-acceptance/`, with a new checklist in `docs/classroom-acceptance/ACCEPTANCE_CHECKLIST.md`.

## 2. Fictional accounts (already in the sandbox)
| Who | How to sign in |
|---|---|
| Teacher | Landing page ▸ **Enter as Teacher** (`demo.teacher`) |
| Administrator | **Enter as Admin** (`demo.overseer`) |
| Team teacher | **Enter as Team teacher** |
| Students | **Enter as Student** cards, or create new fictional students through `/join` after unlocking a class on Enrollment (teacher) |

Rules for every name you type:
- use made-up names only, for example "Ada L." or "Ben K.";
- never type a real student's name, PIN or school ID into the sandbox;
- the sandbox data stays in `./.rehearsal` on the Mac, and `reset` deletes it.

## 3. What to check
- **On the Mac and an iPad**, work through `ACCEPTANCE_GUIDE.md` §B: Morning Setup, Teach Live, CFU, Cookbook, Academic Calendar, Enrollment, Rehearsal.
- **On physical iPads**, work through the **Home before Jan 4** section of `PHYSICAL_ACCEPTANCE_CHECKLIST.md`.
- Record any failure with:
  - the iPad model;
  - the iPadOS version;
  - the orientation;
  - the sandbox clock time;
  - a screenshot.

Stop the sandbox with Ctrl-C.
