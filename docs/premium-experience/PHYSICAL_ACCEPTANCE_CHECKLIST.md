# Physical acceptance checklist (final release corrections)

**Everything in this file needs real hardware:**
- classroom iPads;
- the teacher laptop;
- the projector;
- Wi‑Fi;
- classroom speakers.

Claude verified layouts only in **browser emulation**: Playwright Chromium and WebKit at 1440×900, 1024×768 and 768×1024. Emulated WebKit is not iPad Safari. It has no real touch, keyboard, VoiceOver, Wi‑Fi, sleep or display hardware.

The checklist is split by **when** each part happens. The tables C1–C3 below are referenced from these three phases.

## Phase 1 · Home, before January 4 (Mac sandbox + your own iPad; fictional data only)
Start the sandbox with `LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z reset` (`LOCAL_ACCEPTANCE_MAC_IPAD.md`). Nothing here touches the hosted site.

| # | Check | Pass? |
|---|---|---|
| H1 | The iPad opens the sandbox's `https://<Mac address>:3443` address after accepting the sandbox certificate, and the teacher sign-in stays signed in across pages | |
| H2 | **Teach Live** on the iPad in portrait and landscape: the **Classroom** selector (Automatic, 8th Grade · Period 1) sits directly above the seat grid, with nothing between them; the 26 seats, teacher desk, door and board are where they always were | |
| H3 | Switch class manually, then **Return to automatic**; with an unsaved seat swap, switching asks first and stays put when you cancel | |
| H4 | Award XP, Bell Work Excused and Project Help on a fictional student from the seat chart | |
| H5 | C1 rows T1, T2, T9 and T11 (toolbar layout and keyboard) on the Mac and the iPad | |
| H6 | C2 rows S1–S6 on the iPad with a fictional student | |
| H7 | Cookbook on the iPad: open a lesson, reorder with touch drag and with ↑/↓ | |
| H8 | **Migration runbook:** steps 1–4 of `LAUNCH_RUNBOOK_MAC.md` pass (read-only preflight, `vault-check`, `production-prepare`). Step 6 runs only after written authorization | |

## Phase 2 · School rehearsal, January 4 (classroom hardware, school Wi‑Fi)
| # | Check | Pass? |
|---|---|---|
| J1 | All of C1 (T1–T11) on the teacher laptop and the classroom projector | |
| J2 | C3 rows R1–R3 from the back row | |
| J3 | `ACCEPTANCE_GUIDE.md` §C, P1–P10, on 3+ student iPads on school Wi‑Fi. Use the hosted site with your **real teacher account**, and create no fictional records there; student-side checks use the sandbox or wait for Phase 3 | |
| J4 | Teach Live selector placement (H2) at the teacher laptop's real resolution and on the projector-mirrored screen | |
| J5 | Read-only hosted smoke (runbook step 8) after the deployment, if it happened before Jan 4 | |

## Phase 3 · Mandatory before the first student signs in, January 5
| # | Check | Pass? |
|---|---|---|
| M1 | `production-verify` passed (25 migrations, marker, accounts as acknowledged); the deployment is **Ready** on https://dungeon-404.vercel.app | |
| M2 | The latest verified encrypted backup receipt is from the migration window; the vault is unmounted afterwards | |
| M3 | Enrollment shows every class **LOCKED** until you unlock the first period | |
| M4 | During Period 1: Teach Live shows **Automatic** for the class in session; the selector sits directly above the seats | |
| M5 | First real student registration on one iPad: `/join` works, the PIN keypad appears, character creation fits | |
| M6 | CFU countdown agrees on the projector and 3 iPads within about 1 s | |
| M7 | Fallbacks are ready: paper Bell Work, the standalone projector and timer routes, and the Vercel **Instant Rollback** target (`ab6e745`) | |

## C1. Teacher toolbar and projector control (new)
| # | Check | Pass? |
|---|---|---|
| T1 | On the teacher laptop at its real resolution, the toolbar is one row: five workspaces on the left, projector control on the right, nothing overlapping or cut off | |
| T2 | On the teacher iPad in portrait, the toolbar is two rows and the five workspaces are easy to tap; in landscape, it is one row | |
| T3 | **Open Display** opens the shared display. Drag it to the projector, then click **Open Display** again: no second window, and the same window comes forward | |
| T4 | **On screen ▾**: choose 8th Grade, Music, East Time, Timer and Live CFU in turn. The projector changes each time without reloading or flashing the teacher page | |
| T5 | While the display shows a lesson, move between Morning Setup, Teach Live, CFU, Broadcast and Timer. The projector never changes or blanks | |
| T6 | The status reads **Display live** within ~2 s of opening the display, **Display closed** after closing it, and **Display live** again after reloading the teacher page with the display still open | |
| T7 | Close the display, then use **⋯ → Reconnect**: the display reopens on the current channel. With the display already open, Reconnect focuses it without reloading | |
| T8 | **⋯ → Full screen** shows a "Click to enter full screen" button on the projector; one click (on the projector laptop) makes it full screen | |
| T9 | The preview thumbnail (wide screens only) matches what is on the projector; clicking it opens the large preview and **Close preview** closes it | |
| T10 | If the school browser blocks pop‑ups, the status reads **Popup blocked** and the help text says how to allow it | |
| T11 | Keyboard only: Tab reaches every toolbar control with a visible ring; Escape closes each popover and returns focus | |

## C2. Student experience on real iPads (new)
| # | Check | Pass? |
|---|---|---|
| S1 | The header shows the Dungeon 404 mark and the crawler name on one line, in portrait and landscape | |
| S2 | The five tabs are easy to tap; the active tab is clearly lit | |
| S3 | During H.A.L.L. Crawler Orientation in **portrait**, students can still scroll to and tap the Objectives row (or Skip the message) | |
| S4 | Artwork (race portrait, H.A.L.L., world art) looks sharp, not blurred or stretched | |
| S5 | With iPad *Reduce Motion* on, the waiting‑for‑checkpoint beacon does not pulse | |
| S6 | VoiceOver reads the tabs, the H.A.L.L. message and the Skip button | |

## C3. Seating and classroom usability (regression)
| # | Check | Pass? |
|---|---|---|
| R1 | The seating chart keeps the room arrangement (teacher desk position, rows) exactly as before | |
| R2 | Tapping a seat to award XP is as fast as before (one tap plus the chosen amount) | |
| R3 | From the back row, the projector lesson, timer and CFU board are as readable as before (the projector pages' type was not changed) | |

Write down any failure with the device model, OS version, orientation, browser and time.
