# Known limitations: Premium Experience Sprint

1. **The Phase L–R specification was unavailable.** The phases were derived from the authorization message (see `PHASE_PLAN.md`). A reviewer should compare them against the original.
2. **Emulation only.** Every visual check used Playwright Chromium and WebKit. Physical iPad Safari, VoiceOver, school Wi‑Fi, the projector, pop‑up policy and sound are still to be checked (`PHYSICAL_ACCEPTANCE_CHECKLIST.md`).
3. **The H.A.L.L. card overlaps the page visually during transmissions** (most visible during the 6‑part first‑login orientation on iPads).
   - Taps pass through the card to the controls underneath: `.toasts{pointer-events:none}`, and only Skip and Voice are interactive. Verified by a hit test on `/crawler/preferences` at 1024×768.
   - H.A.L.L. also holds its messages during Bell Work typing, Live Checkpoint answering and review submission.
   - The card is smaller on tablets, and the page gets extra bottom room.
   - A minimizable card was deferred as cosmetic.
4. **Full screen needs a click on the projector computer.** Browsers allow full screen only from a user gesture in that window, so the teacher's "Full screen" shows a one‑click prompt on the display rather than switching it directly.
5. **Status depends on the same browser profile.** The heartbeat uses `localStorage`, so the status is accurate when the display window is opened from the same browser and profile as the teacher page, which is the supported setup. A display opened on a different computer reads "Not connected"; it still works, but it is not monitored.
6. **The live thumbnail runs only at ≥ 1200 px while the display is live.** It is a second, scaled `/display/remote?preview=1` frame that sends no heartbeat and shows no controls. Narrower screens show the channel icon instead, to save battery and bandwidth on iPads.
7. **The projector pages' type was not restyled.** The display pages kept their tested readability; only the remote's chrome changed.
8. **Duplicate in‑page projector buttons.** The Dashboard and Morning Setup still have their own projector buttons in addition to the toolbar control. They were kept for continuity and because `morning-setup-browser` exercises them. Removing them is cosmetic and deferred.
9. **The dashboard's quarter tile depends on a quarter covering today.** Until Quarter Setup has been run for January, it reads "No quarter covers today", which is accurate for the demo data.
10. **Intermittent browser failures:** see `TEST_RESULTS.md`, section "Intermittent failures".
