# Physical acceptance checklist (updated for the Premium Experience)

**Everything in this file needs real hardware: classroom iPads, the teacher laptop, the projector, school Wi‑Fi and classroom speakers.**
Claude verified layouts only in **browser emulation**: Playwright Chromium 158 and WebKit 26.6 at 1440×900, 1024×768 and 768×1024.
Emulated WebKit is not iPad Safari. It has no real touch, keyboard, VoiceOver, Wi‑Fi, sleep or display hardware.

Run sections C1 to C3 at the January 4 rehearsal, together with P1–P10 in `docs/classroom-experience/ACCEPTANCE_GUIDE.md` §C, which are all still required and unchanged.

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
