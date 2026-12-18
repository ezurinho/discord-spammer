# Round 83 — Dry-run send estimate

## Sources checked

- Discord's rate-limit docs state that per-route limits are not fixed and must be read from the `X-RateLimit-*` headers, honouring `retry_after` on a 429 (docs.discord.com/developers/topics/rate-limits, 2026). So the line gives the timing's own rate and names the 429 pace in rage mode instead of promising a per-channel quota.
- Discord sending-limit summaries (sendinglimits.com/discord, 2026) list the documented global limit of 50 requests per second and the per-route buckets reported in headers; no hourly per-channel number is published.
- The gap math already lives in `core.js` (`gapRange`, `nextGap`, `sendSchedule`); the estimate only uses those two ends of the same math.

## What changed

- `core.js`: `dryRun(config)` returns `{ perHour, spanMin, meanMs, text }`: mean gap from `gapRange`, break share (`breakFor * 1000 / breakEvery`), span cut by a shorter send window, `cap N/run` when the hourly rate is above `maxSends`, last send time from the start delay; rage mode names the 429 pace.
- `ui-shell.js`: `#dryRun` line under `#gapRange` (`.dry-run` style, 9 px monospace, muted).
- `ui.js`: `refs.dryRun` and the paint in `summary()` next to `gapRange`.
- Update bar and Simple / Advanced mode unchanged; `tests/round82.test.js` still locks them.

## Checks

- `node --test tests/*.test.js`
- `node tools/build.js --check`
- `node tools/round83-check.js` (headless Chromium; renders in `docs/renders/panel-round83-*.png`)
