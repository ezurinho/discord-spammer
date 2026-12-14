# Round 56 research

Checked 2026-12-14.

## Sources

1. W3C Web Accessibility Initiative, **Understanding Success Criterion 2.5.8: Target Size (Minimum)**.
   https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
   Pointer targets need at least 24 by 24 CSS pixels. The new band is read-only, so it does not add a target. The buttons next to it keep their existing size.

2. Konigi, **Mobile adaptation — dashboard patterns**.
   https://patterns.konigi.com/dashboards/mobile-adaptation
   The phone view needs a deliberate order. Keep the important values and replace hover-only detail with visible text. The queue budget puts the three numbers in one row, and the state word is visible without a tooltip.

3. ux.center, **Dashboard design: UX rules**.
   https://ux.center/en/patterns/dashboard
   An empty state must say what is absent and what to do next. The band says `no queue` and `Queue a message to see the plan` before the first message.

4. designproject.io, **How to redesign status cards**.
   https://designproject.io/resources/guides/redesign-status-cards
   A status card must name the state, show whether attention is needed and offer the next action. The band names `fits`, `hot pace` or `over limit`, so colour is not the only signal.

## Three ideas for this repo

1. **Queue budget band.** A flat line in the run monitor compares the queue size, the run limit and the busiest planned minute. It has four named states: `no queue`, `fits`, `hot pace` and `over limit`. It reads the same parse and the same sliding window as the runway and the pace chart, so it adds no request. **Shipped in 1.5.1.**

2. **Trim to queue.** One button in the band would set the run limit to the queue length when the state is `over limit`. It needs a write path to the timing form and a new test for the changed value. **Not shipped.** The band already names the problem; the limit field is one tab away.

3. **Send window.** A start and end time would pause a long repeat run outside a chosen window. It needs a clock boundary, a saved setting and a new paused state. **Not shipped.** The worker clock and the stop path would need a second timing rule.

## Why this fits

The panel can send a long queue with a limit that is smaller than the queue. Before this round, the limit lived in the Timing tab and the plan peak lived in the cadence chart, so the reader had to join two screens. The band puts the three values together before Start. A missing queue stays `no queue`, not a zero target.

## What changed

- `runBudget()` in `src/core.js` builds the counts, the state and the text.
- The band and its `aria-live` state live in `src/ui.js`; `paintBudget()` writes them on every paint.
- **Queue budget** is a new row in **Check my setup** (`src/doctor.js`).
- The panel is 404 px on a desktop and `min(404px, 100vw - 20px)` under 460 px. A new 360x800 Chromium capture (`docs/panel-360x800.png`) and a layout check prove no sideways scroll and no overlap.
- The preview fixture label no longer overflows at 360 px.

## What this round did not test

- A live send with a real token and a real `429`.
- A real Discord window at 360 px. The capture uses the local preview page in Chromium.
