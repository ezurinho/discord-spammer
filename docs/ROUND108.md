# Round 108 - review fixes, no link previews and Simple mode (1.50.0)

Date: 2026-12-22.

This round fixes every finding from the independent review
(`discord-spammer-review.md`, score 3/10) and adds a few small extras.

## Review fixes

### 1.1 / 1.2 Templates and edited lines

- `normalizeConfig` fills the queue from an active template only when the
  queue is missing or empty. When the lines differ from the template, the
  lines win and `template` becomes empty. When the lines match the template,
  the template stays active.
- `commitForm` compares the saved lines with the active template and clears
  `template` when they differ. Every edit path goes through `commitForm`:
  typing, paste, `insertToken`, `insertPreset`, `sendRandomPresets`,
  `loadDraft`, `writeQueueText` and the queue tools. The old input-only
  `leaveTemplateIfEdited` helper is gone.
- `importTemplatesFromFile` clears the active template when an imported
  template with the same name changes its lines.
- `saveTemplateFromQueue` sets `config.messages` to the saved lines so the
  template and the queue match.

### 1.3 Next up

- `core.nextUp` accepts `queue`, `index`, `turn` and `rotation`. With a queue
  it reads the real queue slot: shuffle and random order, failed or skipped
  lines and the queue-done state all show the truth. Without a queue it keeps
  the old sent-count preview for the simple tests.
- `ui.nextUpInput` passes the live queue, index, `runTurn` and frozen targets
  during a run. While idle it builds a preview queue once per config, so
  shuffle and random show the true first pick and stay still between paints.
- `paintNextUp` fills `{channel}` and `{channelid}` with the channel the next
  send lands on (`targetAt(rotation, turn)`), not always the first channel.
- `doctorInput` uses the same `nextUpInput()`.

### 1.4 Readiness

- `paintReadiness` requires `board.count > 0 && !board.error` for the queue
  step and for `shell.dataset.ready`. An over-long line shows `invalid`, not
  ready.

### 1.5 Local time

- `historyLine` uses `toTimeString().slice(0, 5)` (local time).
- The receipt `Finished:` line uses a local `YYYY-MM-DD HH:MM:SS` stamp.
- CSV and JSON exports keep ISO.

### 2.1 Pause during the channel check

- New `waitIfPaused(id)` waits while the run is paused and returns false when
  Stop bumps the token.
- `startRun` calls it after every `verifyChannel` await and before the run
  starts. Stop still wins.

### 2.2 Frozen Start

- `startRun` freezes `candidate` with `C.snapshotConfig` before the first
  await, plus the token, channel ID, extra channels, targets and channel
  names. `buildQueue`, `run`, the send token and the receipt read those frozen
  facts.
- The panel only updates `apiChannel` after the check when the channel field
  still holds the frozen channel ID.

### 2.3 Receipt

- `runMeta` holds the frozen dry-run flag, pace mode, repeat, run limit,
  channel label, targets, names and token.
- `showReceipt` reads `runMeta`, never the live form or channel.

### 2.4 Rage repeat

- `buildQueue` does not apply `maxSends` when `paceMode === 'rage'` and
  `repeat > 0`; the whole repeat is built. Legit keeps the cap. Endless rage
  still starts from the run limit size.

### 2.5 Scheduled guards

- `clearApi`, `setRunMode`, `start` and `sendRandomPresets` include
  `state === 'scheduled'`. `clearApi` stops a scheduled run.

### 2.6 Dry run is never saved

- The dry-run switch text and README say: live mode is never saved, every
  reload starts in dry run.

### 3.1 API host

- `api.baseFor(origin)` accepts `https://discord.com` and
  `https://<sub>.discord.com` and returns `origin + '/api/v9'`; any other
  origin falls back to `https://discord.com/api/v9`.
- `messageUrl`, `channelUrl`, `buildRequest`, `send` and `channelInfo` take
  the origin. `boot.send` passes `location.origin`; the panel passes
  `apiOrigin()`.

### 3.2 Token storage

- `token.js` uses `GM_getValue`, `GM_setValue` and `GM_deleteValue` when
  available and falls back to localStorage. An old token in page storage
  moves to GM storage on read.
- `saveApi` stores only `channelId` and `extraChannels`. `loadApi` migrates
  an old `saved.token` and rewrites the record without it. `clearApi` clears
  both stores.
- The header adds `@grant GM_getValue`, `@grant GM_setValue`,
  `@grant GM_deleteValue` and `@grant GM_openInTab`.

### 3.3 Timeouts

- `send` keeps its AbortController timer until `readJson` finishes and
  returns a retryable network timeout when the timer fired.
- `channelInfo` gets the same 15 s timeout and AbortSignal.

### 3.4 Pending token

- A different valid token in an Authorization header is stored under
  `ds.token.pending.v1`; the current token stays in use.
- `paintToken` shows `Another token was seen. Press Detect again to use it.`
- `detectToken` and `syncDetected(true)` adopt the pending token first.

### 4.1 Inline template name

- The template row has a `template name` input (32 chars max) and a
  `save template` button. Enter saves. `window.prompt` is gone.

### 4.2 Background update tab

- Install uses `GM_openInTab(target, { active: false, insert: true, setParent: true })`
  when available, with the `window.open` fallback.

### 4.3 Dead hold code

- `holdHidden` and `shouldHold` are removed from core, UI and tests.
  `visibilityHeld` is removed from the UI.

### 4.4 README count

- The test count in README matches `npm test`.

## Round extras

- **No link previews**: TIMING switch `no link previews` adds
  `SUPPRESS_EMBEDS` (flag 4). With `silent send` the flags combine to 4100.
- **Per-channel rate buckets**: `rateBuckets` keeps one bucket per channel ID
  and `bucketForNext()` shows the bucket of the channel the next send lands
  on.
- **Retry-After HTTP-date**: `headerSeconds` reads delay-seconds or an
  HTTP-date (RFC 9110).
- **Simple mode**: Simple hides the `typing & breaks`, `limits` and
  `schedule` groups in TIMING and shows a short note; Advanced shows them.

## Tests and renders

- `tests/round108.test.js`: unit and source checks for every item above.
- `tools/round108-check.js`: offline Chromium check with mocked routes
  (templates, Next up, pause during check, frozen receipt, token storage,
  pending token, no link previews, per-channel bucket, Simple mode) and
  renders at 1920, 1440 and 390 px plus TIMING in Simple and Advanced.
- Renders: `docs/renders/panel-round108-1920x1080.png`,
  `panel-round108-1440x900.png`, `panel-round108-390x844.png`,
  `panel-round108-template-1440x900.png`,
  `panel-round108-timing-simple-1440x900.png`,
  `panel-round108-timing-advanced-1440x900.png`.
- Research: `docs/research/round-1.50.0.md`.
- Manual checks: `docs/VERIFY.md` section 62.
