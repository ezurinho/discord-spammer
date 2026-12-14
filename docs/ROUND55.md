# Round 55 research

Checked 2026-12-14.

## Sources

1. Agriculture Design System, **Loading, empty and error states**.
   https://design-system.agriculture.gov.au/patterns/loading-error-empty-states
   The pattern keeps the last useful content visible, names the failure in plain words, and gives the user a way to retry. A short action changes the button label while it works.

2. W3C Web Accessibility Initiative, **ARIA22: Using role=status to present status messages**.
   https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22.html
   A status region with polite announcements tells screen-reader users that a result changed without moving focus away from the controls.

3. Nielsen Norman Group, **Designing Empty States in Complex Applications: 3 Guidelines**.
   https://www.nngroup.com/articles/empty-state-interface-design
   A new screen should say what will appear there and what the user can do next. A running process should show progress, not a blank area.

4. Boreal UI, **Dashboard Loading, Empty, and Error State Design**.
   https://www.borealui.ca/blog/dashboard-loading-empty-error-states
   Match the loading cue to the wait, keep useful old data visible while it refreshes, and make every error recoverable.

## Three ideas for this repo

1. **Run receipt.** Add a flat card after a run with sent, failed, average rate, elapsed time, mode, channel label and the reason the run ended. Add one **Copy receipt** button. The text never includes the token. The card is a polite status region. This round implements it.

2. **Run monitor with a named band.** Replace the unlabeled status block with a short `RUN MONITOR` head and a safe/live band. The count, progress and metrics stay, but the eye reads state first, then number, then controls. This round implements it.

3. **Queue budget ribbon.** A single flat ribbon that compares the current queue length, the run limit and the planned peak minute before a run starts. It would make the local soft cap visible before Start. This is a later round; the current PACE and RUNWAY cards already hold the data.

## Why this fits

The panel is a tool for a run with a clear end. The current UI shows live numbers but leaves the end state in the log. A receipt gives the run a visible finish, and a copy gives the user a record without exposing the token. The new band and text controls keep the panel readable at 360 px. The doctor gets a **Last run** row so the setup check shows the same receipt.
