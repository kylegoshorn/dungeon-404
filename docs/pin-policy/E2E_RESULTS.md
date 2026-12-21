# P2-H six-digit PINs and legacy replacement: browser verification

Local only (http://localhost:3404, database d404_p2h); fictional data; Chromium (Playwright), desktop and iPad (gen 7) emulation; 2026-12-20T21:58:04.616Z.
Not a physical iPad and not Safari.

| Step | Result |
|---|---|
| teacher: a 5-digit PIN is refused by the server | Student PINs are exactly 6 digits (leading zeros allowed) and not a simple pattern like 123456 or 000000 |
| teacher: adds the student with a leading-zero six-digit PIN | Added FictionalOdalys. They sign in with their name (or crawler name) and six-digit PIN. |
| database: real account, six-digit marker, no plaintext anywhere | is_demo=false, pin_six_digit_at set, hash only, audit clean |
| student: PIN without its leading zero is refused | First name, last initial or PIN did not match. If needed, use your crawler name or ask your teacher. |
| student: the demo PIN 4040 never works for a real account | refused; counted failures for the account: 2 |
| student: the full leading-zero PIN signs in (first name + last initial) | signed in → /crawler |
| student: the crawler-name path accepts the same PIN | signed in → /crawler |
| teacher: launch readiness and PIN status are shown | Launch readiness: 3 of 4 real student accounts in your classes still need a six-digit PIN (2 legacy 4–5 digit, 1 unknown length). Replace them before classroom launch. |
| teacher: selects the PINs needing replacement and confirms | confirmation: "Replace 3 student PINs with new 6-digit PINs?"; 3 new six-digit PINs shown once |
| database: replaced, signed out, records unchanged, audit without PINs | 3 3; {"count": 3, "studentIds": ["07d129cd-4fd2-4aa3-838e-849cf7cbebc9", "0ca4989c-e547-4558-8d60-079e27b3bd58", "1bf3b0e9-71c7-4eb0-8cdd-1c5161454e4f"]}; readiness: Launch readiness: all 4 real student accounts in your classes have six-digit PINs. |
| direct server-action replay WITHOUT confirmation is refused | refused: "Confirm the replacement of every selected student’s PIN"; hashes unchanged |
| a replaced student: old PIN 4040 fails, new PIN signs in (crawler path) | 3 replaced; LaserFalcon48: 4040 refused, new PIN accepted |
