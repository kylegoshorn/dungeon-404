# Phase F — Teach Live

## F1 · Five workspaces
The top quick menu is exactly **Morning Setup · Teach Live · CFU · Broadcast · Timer**. Attention is no longer a primary workspace: its check-ins, technical problems, help requests, missing Bell Work and sign-in lockouts now appear in a **Needs attention** panel inside Teach Live (7th/8th). `/teacher/attention` still works and stays in the sidebar (Command Center).

## F2 · One classroom selector, directly above the seating chart
- The redundant top-right class controls are gone from Teach Live: the "Current period" button (removed everywhere; the Teach Live link selects the current class itself), the top-right period dropdown, and the grade/period chooser.
- The selector above the chart shows the **current class** and its state: **Automatic** (from the schedule), **Manual override** (with **Return to automatic**), or **Not scheduled now** (your last class).
- An open page **never switches class by itself**. When the schedule moves on, it shows "P2 is now in session · Switch to P2". If a seating action is unsaved (unsaved chart, open Bell Work Excused selection, save in progress), switching asks first.
- The 26-seat paired-desk layout is unchanged.

## F3 · 7th and 8th grade: exactly three modes
| Mode | Behaviour |
|---|---|
| **Award XP** | Unchanged: XP rules, quick amounts and custom amount, reason, private student tools, bulk selection with review, undo (single and bulk), duplicate-protected retries, Ascension sync (same server paths). |
| **Bell Work Excused** | Tap absent or excused students to select them, then **Excuse N selected**. Only the selected students change. Nobody is marked present, attendance is unchanged, and accommodation and exception notes are kept. A student who already submitted is never excused (grading protection) and is named in the result. **Undo last excused group** restores all of them or none: if any changed on another device, the undo is refused. Finalized recaps refuse. Timing exceptions, makeup windows and technical problems stay in the private student tools, with a link to the Bell Work page. |
| **Project Help** | Unchanged: project choice, free-request allowance, exempt requests, Canvas deductions, undo, overrides and history. |

**Mark Attendance is removed from Teach Live**, together with the attendance buttons in its student tools. Classroom attendance is not deleted. It stays on the seating page's Attendance mode (`/teacher/seating?mode=attendance`, sidebar) and the Bell Work page, for every grade including 6th.

## F4 · 6th grade
Award XP and Project Help only. No Bell Work Excused, no Bell Work submission panel or filters, no Needs attention panel, no "Present / On-time Bell Work" bulk shortcuts (no Bell Work XP). A Typing.com reminder replaces the Bell Work panel.

## Verification
- `tests/teach-live-excuse.test.ts` (2 tests): the batch changes only the selected students and keeps notes; submissions are protected; nobody is marked present; stale undo restores nobody; another teacher is refused; finalized recaps are refused; mode lists.
- `tests/auto-class.test.ts` (4 tests): automatic, manual and pinned selection (see Phase G).
- `tests/navigation.test.ts`: the toolbar is exactly five workspaces. The Teach Live link no longer carries a class (an intentional requirement change).
- Browser: `scripts/qa/teach-live-browser.mjs` and `scripts/qa/unified-cockpit-browser.mjs` updated for the new requirement. Teach Live checks now assert the five-item toolbar, the exact modes per grade, Needs attention, excuse plus undo, and the 6th-grade Typing.com view. The attendance assertions they held (present, absences batch, late arrival, undo, 6th-grade absent) were **moved to the seating page's Attendance mode**, not deleted.
