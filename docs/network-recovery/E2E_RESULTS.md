# P2-G network recovery: browser verification

Local only (http://localhost:3404, database d404_p2h); fictional data; 2026-12-20T21:58:34.377Z.

| Step | Result |
|---|---|
| admin sees the network recovery section | masked 198.51.x.x (120/120, Locked) and 203.0.x.x (47/120, Near limit) |
| admin opens the form: reason and confirmation required | ok |
| admin clears one network | Cleared 120 counted failures for network 198.51.x.x. Recorded in the audit log. |
| database: only that network changed; audit recorded | {"net":0,"other":47,"pending":2,"student":8,"staffName":5,"staffIp":4}; audit: demo.overseer 198.51.x.x 120 cleared Fictional verification: Period 3 shares one school network |
| admin, iPad viewport | 1 controls, smallest 48 px |
| teacher page has no network recovery section | ok |
| direct server-action call refused: teacher | refused (Not authorized); network 120, pending 2, audit rows 1 |
| direct server-action call refused: student | refused (Not authorized); network 120, pending 2, audit rows 1 |
| direct server-action call refused: no session | refused (Not authorized); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, confirm:false | refused (Confirm the network recovery); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, confirm:"true" (string) | refused (Confirm the network recovery); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, no reason | refused (reason of 5 to 200); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, forged reference (pending row) | refused (no counted sign-in failures); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, forged reference (student account row) | refused (no counted sign-in failures); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, no reviewed count (P2-H) | refused (Refresh the page and choose the network again); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, stale reviewed count (P2-H) | refused (changed since the page loaded); network 120, pending 2, audit rows 1 |
| direct server-action call refused: admin, raw address as reference | refused (Choose a network); network 120, pending 2, audit rows 1 |
| the same direct call as the administrator succeeds (control) | cleared 120; pending reservations still 2 |
