# Round 72 — saved drafts and the recent runs breakdown (1.15.0)

## Saved drafts
The composer saves named drafts in `localStorage` under `ds.drafts.v1`. A draft is a name (trimmed, control characters collapsed, 40 characters max) and the MESSAGES text (CRLF normalised to LF). `draft name` plus `save draft` stores up to 50 lines; the newest draft is first, duplicate names replace in place and the list caps at 20. Each row shows name, `N lines · M chars`, `load` and `delete`. `load` writes the text back to MESSAGES and runs the normal `commitForm()` path so the queue board, preflight and runway see it immediately. Drafts never touch the token and never send.

## Recent runs breakdown
`core.historyStats(rows)` counts the same stored receipt rows as `historyLine` and `historyCsv`: runs, sent, failed, done, stopped, error, dry and live. RECENT RUNS paints that as a single mono line under the header and hides it when there are no rows. A bad or empty list returns `no runs yet` with zero counts.

## Safety and ToS
No new API call, no change to pacing, slowmode, windows, caps or retries. Drafts are local strings only; the exported history CSV is unchanged and the token never appears in either feature.

## Verification
- Unit: `tests/round72.test.js` (history bucket counts, draft cleaning/dedupe/removal/cap, panel contract, version agreement).
- Browser: `tools/round72-check.js` headless Chromium — save/load/reload/delete drafts, persisted `ds.drafts.v1`, summary line from saved rows, no token in page text, layout at 1920x1080, 1366x768 and 360x800 with screenshots in `docs/renders/panel-drafts-*.png`.
