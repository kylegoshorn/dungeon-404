# Dungeon 404 · Premium Experience Design System

There are two audiences and two design layers, and both use the same Dungeon 404 identity: graphite surfaces and an amber hazard accent.
Each layer is a single stylesheet loaded last and scoped to one audience, so a change to one cannot affect the other.

| Layer | File | Scope | Direction |
|---|---|---|---|
| Teacher | `src/app/teacher/premium.css` | `.workspace.staff` | Calm, Apple‑inspired productivity software. Content first, chrome recedes. |
| Student | `src/app/crawler/premium.css` | `.workspace.player` | Apple Arcade polish on a AAA RPG. The game's art, H.A.L.L., races and worlds lead. |

Nothing in either layer changes routes, data, permissions or the projector protocol.

## 1. Teacher

### Tokens (`.workspace.staff`)
| Group | Tokens | Notes |
|---|---|---|
| Type | `--t-xs` .75 · `--t-sm` .8125 · `--t-md` .9375 · `--t-base` 1 · `--t-lg` 1.1875 · `--t-xl` 1.5 · `--t-2xl` 1.875 rem | ~1.2 ratio. h1 is `clamp(1.5rem, 2.1vw, 1.95rem)` with tight tracking. |
| Space | `--s1`…`--s10` = 4, 8, 12, 16, 20, 24, 32, 40 px | A 4‑point grid. |
| Radius | `--rad-xs` 6 · `sm` 9 · `md` 12 · `lg` 16 · `xl` 22 px | Controls use `sm`, groups `md`, panels `lg`. |
| Surfaces | `--chrome` (translucent bar), `--hair`/`--hair-strong` (hairlines), `--fill-1/2/3` (rest / hover / selected), `--raised` (popovers) | There is one material per role. |
| Colour | `--accent` #ffc177 (amber), `--accent-ink`, `--accent-soft`, `--accent-line`; `--ok` `--warn` `--bad` (+ `-soft`) | Amber marks the single primary action and the current selection. Status colours always appear with words. |
| Motion | `--ease` cubic‑bezier(.2,.8,.2,1), `--quick` 140 ms, `--calm` 220 ms | All motion is disabled under `prefers-reduced-motion`. |
| Touch | `--hit` 36 px; 44 px under `pointer: coarse` | iPads get 44 px targets automatically. |

### Toolbar (Phase M)
The toolbar keeps its horizontal concept. It is one bar with two groups and no new sidebars.

```
[≡][◫] ◆404  ( Morning Setup | Teach Live | CFU | Broadcast | Timer )  [8th Grade · Period 1 ▾]     [▣ preview][On screen: 8th Grade ▾][↗ Open Display] ● Display live [⋯]  [🔊] (MD)
└──────────── left: my workspace ──────────────────────────────────────────────┘     └────────────── right: what students see ─────────────────────────────────────┘
```

- **Left group: teacher navigation.**
  - A segmented control with icon and label.
  - The active page gets an amber‑tinted fill.
  - The period selector appears only where it applies, as before.
- **Right group: projector control.**
  - **Preview:** a live miniature of the display at ≥ 1200 px when the display is live. Otherwise it shows the channel icon. Clicking it opens a large preview.
  - **On screen ▾:** a popover listing all seven channels (6th, 7th and 8th Grade lessons, Live CFU, Music, East Time, Timer). Each channel shows its hint, a ✓ marks the current one, and choosing a channel closes the popover.
  - **Open Display:** opens or focuses the single shared window named `d404-shared-projector`.
  - **Status:** comes from a new display heartbeat. It reads *Display live*, *Display closed*, *Popup blocked* or *Not connected*, and stays correct after a teacher‑page reload.
  - **⋯ Display options:** Reconnect, which re‑attaches to an open display without reloading it; Full screen, which asks the display for a one‑click full‑screen prompt because browsers require a click in that window; Preview; and Display settings, which links to `/teacher/display#display-settings`.
  - **Sound and Account:** the account popover holds Preferences and Sign out.
- **Responsive.**

  | Width | Behaviour |
  |---|---|
  | ≥ 1600 | Everything is labelled. |
  | ≤ 1599 | The status and Sound labels become screen‑reader‑only. |
  | ≤ 1280 | Open Display becomes an icon. |
  | ≤ 1180 | Navigation shows text only; the period selector is capped at 12 rem. |
  | ≤ 1080 | The sidebar toggle is hidden; the drawer menu remains. |
  | ≤ 1000 | Two rows: tools and projector on row 1, the five workspaces as full‑width segments on row 2. |
  | ≤ 640 | Short labels, and popovers are fixed to the viewport. |

- **Continuity.**
  - Changing teacher pages never touches the projector. The display window is separate, and the channel lives in per‑teacher `localStorage`.
  - `unified-cockpit-browser.mjs` asserts that no new window opens on channel switches, and that the reloaded page still reports *Display live*.

### Surfaces (Phase N)
- **Panels:** hairline border, a faint top light, and padding of `clamp(16px, 1.6vw, 24px)`. A nested panel drops to `--fill-1`.
- **Buttons:**
  - Neutral by default, with one amber primary per area.
  - `aria-pressed="true"` uses the primary look.
  - Danger is tinted rather than solid.
  - Buttons press in to 0.98 on activation.
- **Fields:** a dark well, a hairline border, and an amber focus halo of 3 px.
- **Notices:** a 3 px left rule on a soft tint. The demo notice is now a compact pill with the same words.
- **States:** designed empty states (`.empty-state`) and a shimmer skeleton (`loading.tsx` → `Skeleton`).
- **Tables:** quiet uppercase headers and row hover.
- **Tabs:** a segmented control, and `.subnav` uses an amber underline.
- **Focus:** a single 2 px `--focus` ring everywhere.

## 2. Student

### Tokens (`.workspace.player`)
`--p-hair`, `--p-glass`, `--p-cyan` #67e8f9 (the crawler UI's existing cyan), `--p-cyan-soft`, `--p-rad` 18 px, `--p-ease`.

### Components (Phase O)
- **Header:**
  - Frosted glass.
  - The Dungeon 404 mark and the crawler name are a single home link, replacing the old text "Crawler interface".
  - H.A.L.L., Loot, the avatar and Exit are unchanged.
- **Primary tabs** (Today · Character · Activities · Collection · Profile): the active tab is a lit cyan pill with a glowing underline.
- **Empty states:** read as part of the world. A pulsing beacon ring sits above the message, for example "Waiting for a live checkpoint from your teacher."
- **H.A.L.L. transmission card:**
  - On tablets (601–1100 px) it is compact, with a 56 px portrait and smaller copy.
  - While a transmission is showing, the page gets extra bottom room so content under the card can always be scrolled into view.
  - Skip, voice, the parts list and the timing are unchanged.
- **Buttons:** tactile press at 0.97.
- **Preserved without change:** all artwork (race portraits, H.A.L.L. portrait, world art, loot and keycards), dialogue, world identity and character systems.

## 3. Accessibility and motion (Phase P)
- Every interactive element has a visible focus ring, and popovers close with Escape and return focus to their trigger.
- Popovers are `role="dialog"` with names. Channel buttons expose `aria-pressed` and have short accessible names; hints are `aria-hidden`.
- The projector status is `role="status"`, with the explanation in the title.
- Touch targets are 44 px on coarse pointers (teacher) and 44 px minimum on student nav (existing rule).
- `prefers-reduced-motion` turns off popover entrance, button press, skeleton shimmer and the empty‑state pulse.
