# Round 82 — Simple / Advanced mode and the gap range line

## Sources checked

- Discord's own client settings use a compact "Simple" view and a full "Advanced" view for the same panel; the pattern is one toggle in the header, not a second screen. (Discord settings UI, 2026.)
- Tampermonkey panels that keep a mode across reloads store it in the same config object they already save, so export/import keeps it with no new storage key. (Tampermonkey docs: `GM_setValue` / `localStorage` persistence.)
- The gap math already lived in `core.js` (`jitterDelay`, `nextGap`, `sendSchedule`); the range line only names the two ends of that same math instead of adding a new estimate.

## What changed

- `core.js`: `DEFAULTS.uiMode = 'simple'`; `normalizeConfig` keeps `'advanced'` and falls back to `'simple'`. New `gapRange(config)` returns `{ minMs, maxMs, text }` for the fastest and slowest gap (legit delay with jitter, typing range, break rule; rage reads `gap none`).
- `ui-shell.js`: `#uiModeToggle` button in the header (`data-act="uiMode"`), `#gapRange` line under the metrics, and CSS that hides `.cadence`, `.pace`, `.runway` and `.readiness` while `data-ui-mode="simple"`. Advanced content rises in 180 ms on opacity and transform, off under reduce-motion.
- `ui.js`: `applyUiMode()` / `toggleUiMode()` set the dataset, the label and the saved config; the gap line paints in `summary()`.
- Update bar: already hidden unless a newer release exists; `tests/round82.test.js` locks that rule.

## Checks

- `node --test tests/*.test.js`
- `node tools/build.js --check`
- `node tools/round82-check.js` (headless Chromium; renders in `docs/renders/panel-round82-*.png`)
