# Discord Spammer

A Tampermonkey panel for Discord Web. It finds the Discord token in the page, then sends queued messages by **Channel ID** through Discord API v9. The target channel does not need to be open in the window.
[![Download the userscript](https://img.shields.io/badge/Download-discord--spammer.user.js-63d69b?style=for-the-badge&logo=tampermonkey&logoColor=0b1a11)](https://github.com/ezurinho/discord-spammer/releases/latest/download/discord-spammer.user.js) [![Install](https://img.shields.io/badge/Install-Tampermonkey-2f6b4f?style=for-the-badge)](https://www.tampermonkey.net/) [![Latest release](https://img.shields.io/badge/Release-latest-1f6feb?style=for-the-badge)](https://github.com/ezurinho/discord-spammer/releases/latest)

Release 1.49.0 adds **safe retries**, **quiet send** and **clear errors**. Every live send now carries a short nonce with `enforce_nonce`, so a retry after a network timeout or a 5xx reply cannot post the same message twice: Discord returns the first message instead. TIMING has two new switches: `no pings` sends with `allowed_mentions` set to `parse: []`, so user and role mentions show as text and ping nobody; `silent send` adds the `SUPPRESS_NOTIFICATIONS` flag, so the message shows with no push notification. A 400 or 404 reply now shows the real reason from Discord (for example `Must be 2000 or fewer in length.`) instead of only the status code and is not retried, a global 429 says `global rate limit` and the bucket line reads `global limit`, and a line that grows past 2000 characters after render is skipped with a clear log line instead of a failed request. Importing a config with an empty queue works again.

Release 1.48.0 fixes **start delay**, **clear queue** and **save draft**. A run with a Start delay no longer stays on STARTING forever: it waits the delay and then runs. Clearing the queue (or removing the last line) now stays cleared after a reload; a box with broken text still keeps the last good queue. `save draft` shows the real queue error instead of crashing on a bad queue. `{channel}` in Next up and the preview shows the channel name right after **Check channel**. The preview and preflight cards now cache their last render, so a running queue does not rebuild them on every send; `refresh preview` still forces a fresh render.

Release 1.47.0 adds **find & replace** and **undo** to the queue box. The `find & replace` button in the queue tools opens a small row with `find`, `replace with`, `Aa` (match case), `replace all` and a live count (`3 hits in 3 lines`). The search is plain text, ignores case by default, works on whole queue rows and keeps fenced code blocks whole. A result that breaks the queue rules (a line over 2000 characters or more than 50 rows) is refused and the old text stays. Enter runs replace all and Escape closes the row. The `undo` button puts back the text from before the last queue edit (remove, move, clear, dedupe, drop long, split long, import, replace all, load draft, load template, retry failed and the preview drop buttons), keeps up to 10 steps in this tab and names the last action (`Undo clear queue`). Typing, pasting or inserting a token clears the list. The dry-run preview also gets a `discord look` toggle: it shows the lines as Discord formats them (bold, italic, underline, strike, hidden spoiler, inline code, code blocks, quotes, headings, subtext, lists and links). The choice is saved in the config.

Release 1.46.0 adds **auto-update** from GitHub releases. The script header now points at the release `.meta.js` and `.user.js` files, so Tampermonkey updates by itself when a new release is out. The panel checks the release API first and the release `.meta.js` as fallback, downloads the script in byte Range chunks, checks its SHA-256 against the release digest (or `SHA256SUMS.txt`), checks the `@version` and full userscript shape, and only then opens the release page in Tampermonkey. A missing hash, a wrong hash, a digest that disagrees with `SHA256SUMS.txt`, a wrong version or a file over 4 MiB stops the install and leaves the script and data alone. The last good check is cached for 5 minutes, and a failed check keeps a newer version on screen. The old chunk download used string length as a byte offset and broke on the 649 non-ASCII characters in the script; it now reads raw bytes.

Release 1.45.0 adds **queue reorder** to the queue board: every row has ↑ / ↓ buttons, so the send order can be fixed without cutting and pasting the composer. A move keeps fenced code blocks whole, repaints the board, next up, preview and budget at once, says `Line 2 moved up.` and keeps focus on the moved row's arrow so several presses work from the keyboard. The Rage copy is truthful again: the TIMING fineprint and the README no longer say Rage waits on a 429 or stops after 3 failures (since 1.32.0 Rage has no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap).

The panel got a layout pass. The header shows run progress as a thin line. The status card changes its border with the run state and puts the plan lines in a `plan details` fold (open in Advanced). In Simple mode a small `setup: add a token and a channel ID in Compose` hint shows while setup is missing, and a click jumps to the field. The notice now stays at the bottom of the panel, so you see it while you scroll. The TIMING tab groups its fields under `pace`, `typing & breaks`, `limits`, `schedule` and `switches`, and the time fields get a dark box on Windows. The COMPOSE tab starts with MESSAGES and keeps SEND BY API below the queue. The LOG and CHECK tabs show a small count badge for failed entries and check warnings. `clear queue` empties the composer in one click.

Release 1.44.0 adds a **finish clock** to the run monitor: the ETA now also names the local wall-clock time the run should end (`~2m 10s left · ends 21:04`, or `ends tomorrow 00:12` past midnight; while paused `paused · 3 left · ~12s to finish · ends 21:05`), from `finishClock()` in `core.js` and the same estimate the ETA already shows. Release 1.43.0 adds a **captcha guard**: when Discord answers a send with a captcha challenge (`captcha_key` plus `captcha_service`), the line is not retried and not counted as failed; the run pauses at once with `Discord asked for a captcha. Solve it in Discord, then press Resume.`, and the same line is retried on Resume. The receipt error breakdown gains the `captcha` label. Release 1.42.0 adds **template export and import**: under the template picker, `export templates` downloads the saved templates as `discord-spammer-templates.json` (a versioned envelope of names and lines, never a token) and `import templates` reads a JSON file back, checks every entry with the same cleaning rules (junk dropped, names deduplicated, 30 max) and merges each template under its name while the queue in the box stays untouched. Release 1.41.0 makes the update bar **verified and active**: the check now runs at open and every 30 minutes (also when a stale tab comes back), the bar opens only for a newer release, and a new **Install** button downloads the new script in Range chunks with retries, checks its SHA-256 against the release digest (or `SHA256SUMS.txt`), and only then hands the verified text to Tampermonkey. A missing or wrong hash stops the install, and settings and queue stay in the browser. Release 1.40.0 adds **export json** to the recent-runs card (`discord-spammer-runs.json`, pretty array of `finished_at`, `outcome`, `sent`, `failed`, `mode` newest first, same rules as the CSV, never the token). Release 1.39.0 adds a **rate-limit bucket meter** under the run monitor (`bucket 4/5 · resets 0.4s`, `bucket empty · resets 5.0s` in red) read from Discord's `X-RateLimit-*` headers and counted down live; a 429 marks it empty until the reset. Release 1.38.0 adds an **error breakdown** to the run receipt (`errors: 429 ×3 · 403 ×1`) and hardens the send loop: `429` reads `Retry-After` from the header too, `5xx`/`408` and network timeouts (15 s `AbortController`) are retried up to 3 tries, and an expired token pauses the run instead of failing the queue. Release 1.37.0 adds a **run pacing summary** to the receipt (`pacing 162.5 msg/s avg · peak 175/s · 600 sent`), measured from the run's own send timestamps and shown in the receipt note and the copied receipt. Release 1.36.0 makes **rage truly endless**: a real headless run sent 2,104 identical messages in 11.9 s with no `STOPPED`, no rate-limit pause and no 2000-send safety cap, and adds a live **storm meter** under the run monitor (`storm 179.9 msg/s · peak 192/s · 600 in 5s`). Legit still keeps the 60 s repeat skip. Release 1.35.0 added a **by-channel tally** (`by channel: #general 12 · #other 3`) in the receipt and copied receipt. Release 1.34.0 adds **`Alt+Shift+P`** to pause or resume a run from the keyboard, the same as the Pause button (with its tooltip and the footer badge naming every chord). Release 1.33.0 makes the **rage** pace unlimited: no 429 wait, no 60 s repeat guard (the burst stop), no auto pause, no failed-send stop and no per-run cap; only legit keeps those limits. Release 1.32.0 adds a **queue reading load** line under the queue stats (`read ~1.6s · 3 words avg · longest 14 chars`): `queueReadTime()` in `core.js` counts words, average words per line, the longest line and the reading time at 220 words a minute, so a heavy queue is named before the run starts. Release 1.31.0 adds a **next send** line under the run monitor (`next send 21:30`): it reads the saved start time, send window and start delay and prints the local wall-clock time of the first send (`next send 09:15` when a start time rolled to tomorrow, `next send 20:00 (window opens 20:00)` when the window is closed). Release 1.30.0 names the repeated queue lines under the queue stats (`repeats: 2× "hello world" · 3× "gg"`), so `dedupe queue` is never a blind click. Release 1.29.0 adds **message templates** and a **scheduled start line**: a `TEMPLATE` picker under the messages box fills the queue from a saved template (`save template` stores the current lines under a name, `delete` drops the active one and keeps its lines), and with a start time set a line reads `starts at 21:30 (in 2h 14m)`. The update check now asks the GitHub release API first (release asset links carry no CORS header) and names the script asset, with the raw main script as a retried fallback.

Release 1.28.0 adds a **send timeline** line under the run mix: built from `timeline()` in `core.js`, it runs one schedule with the saved timing and prints how many sends land in each of the first minutes and when the run ends (`timeline 0:00 3 sends · ends 0:42`). Release 1.27.0 adds a **run mix** line (`mix · 3 sends · 3 lines · 1× each`).

Release 1.26.0 adds a **dry-run send estimate** under the run monitor: one line (`#dryRun`) built from `dryRun()` in `core.js` reads the saved timing and prints the hourly rate, the run cap, the average gap and the time of the last send in the span (`dry-run 1h · rate ~378 sends · cap 30/run · avg gap 3.9s · last at 59m 42s`); a shorter send window cuts the span, and rage mode names the `429 retry_after` pace instead of a rate.

Release 1.25.0 adds a **Simple / Advanced** toggle in the header: Simple is the default and keeps the run monitor, the preview and the tabs; Advanced adds the cadence, pace, runway and readiness strips, and the choice is saved. The run monitor also ends with a **gap range** line (`gap 3.4s–5.2s · jitter ±20% · typing 0.5s–1.3s`) built by `gapRange()` from the saved timing. The update bar stays hidden unless a newer release truly exists.

Release 1.24.0 adds a **Copy plan** button to the `DRY-RUN PREVIEW` tools: it copies the shown lines of the first pass (`01  hi ana`), then the queue stats line and the run estimate, as plain text for a note or a channel post. The estimate line from 1.23.0 stays.
- **Copy plan**: `planText()` in `core.js` builds the text from the `renderPreview()` items, then `copyPlan()` in `ui.js` puts it on the clipboard with the same textarea fallback the receipt copy uses; local only, no new key.
- **Run estimate**: `scheduleLine()` in `core.js` feeds the composer lines and the saved timing into `runwayPlan()` and prints the duration and the finish time in `#queueSched`; local only, no new key.
- **Queue stats**: `queueStats()` + `statsLine()` in `core.js` count the composer lines once: unique vs repeated, empty, token/spintax/variable lines, average and longest rendered length; the preview card paints it in `#queueStats`. Local only: no new storage key, API call or token read.
Release 1.14.0 adds **window-aware runway and ETA** (the runway, the status ETA and the preflight now subtract the daily send window and pin the exact per-message spacing; the label names the hold, the detail names the projected finish clock, the ETA follows the held time and the gap already ticking, and a gap that crosses the window close no longer lets a send out) and **Legit jitter** (TIMING `LEGIT JITTER` spreads each Legit gap ±0 to 50 % of the delay, never below 1 s, while the plan keeps the base delay). Release 1.13.0 adds a **Preflight** card in COMPOSE (mode, planned sends, estimated duration, send window and the notes that matter before Start: long lines, repeats, mass mentions, slowmode above the delay, window hold and send cap) and **Export recent runs** (`export csv` in RECENT RUNS downloads `discord-spammer-runs.csv`; no token). Release 1.12.0 adds a **Send window** (TIMING `send from` and `send until`, HH:MM local: outside the window a run shows WAITING with the opening time in NEXT IN and resumes by itself; an overnight window wraps midnight and the held time does not spend the run time cap), **Spintax** (nested `{a|b|c}` choices with a live variation count on the queue line and a `spintax` insert button) and a **Themes panel** with night, rgb and paper swatches where the rgb swatch cycles its own hue, plus a **Check update** button in CHECK. Release 1.11.0 adds **Match slowmode** (when a checked channel carries a slowmode above the Legit delay, TIMING shows a small strip with one `match slowmode` button that raises the Legit delay to the slowmode, capped at 3600 s; Rage ignores it and no button shows when the timing is already slow enough). Release 1.10.0 adds **Slowmode check** (Check channel reads the channel slowmode and names it; Legit warns in the notice, the run log and Check my setup when its delay is shorter than the slowmode) and **Dedupe queue** (one click removes repeated lines from MESSAGES, keeping the first copy and fenced blocks whole). Release 1.9.0 adds **Run time cap** (TIMING `run time cap`, minutes, 0 = off: a run stops at the deadline even with repeat 0 and a long gap waits only until then) and **Recent channels** (the last five channel IDs you checked or started show as chips under CHANNEL ID with the name Discord returned; one click fills the ID and the list holds no token). Release 1.8.0 adds **Queue row remove** (a × on each row deletes that line), **Import/export queue** (`.txt` one line per message and `.csv` first column with RFC-4180 quoting), **Scheduled start** (`start at` HH:MM in TIMING: state SCHEDULED with a live countdown and Cancel start, and a passed time rolls to tomorrow), and **Skip repeats for 60 s** (live runs skip the same line to the same channel inside a minute; dry run never records). Release 1.7.0 adds a **Log filter** (`all`, `sent`, `failed`, `info` with a saved choice and a shown-of-total count) and **Queue line status** (each queue row shows `sending`, `sent`, `dry` or `failed` during the run). Release 1.6.0 adds **Pause after N sends** in TIMING (0 off, 1 to 500: PAUSED at every Nth send, Resume continues, Stop ends) and fixes the stale DONE state during the channel check and Stop during STARTING. Release 1.5.9 adds **Stop after failed sends** (1–10, default 3, in TIMING) and **Next up fills the template** (`{n}`, `{total}`, `{date}`, `{pick:...}` filled as the next send will go out). Release 1.5.8 adds the **RGB skin** (theme button cycles dark, rgb, light; the hue animates the accent, frame and title) and **Export log** in the Log tab. [Release 1.5.7](https://github.com/ezurinho/discord-spammer/releases/tag/v1.5.7) adds **Retry failed** and fixes a failed line that blocked the rest of the queue. [Release 1.5.6](https://github.com/ezurinho/discord-spammer/releases/tag/v1.5.6) opens dark on every machine, adds **Run again** to the run receipt, fixes a run that stuck on pause during a retry, and gives the panel 10 px lowercase labels, 14 px body and 38 px controls. Full-page renders at 1920 and 1366 are in docs/renders. [Release 1.5.5](https://github.com/ezurinho/discord-spammer/releases/tag/v1.5.5) adds **Recent runs**: the last five runs stay in the browser with sent, failed, mode and finish time, and a **Clear** button. It never stores the token. Release [1.5.4](https://github.com/ezurinho/discord-spammer/releases/tag/v1.5.4) adds a **Next up** preview under the queue budget. It shows the next line, its length, the line number and the repeat pass, so you can check the paste before Start. It keeps the **queue budget** band. A new **Queue repeats** line names the first repeated pair, because a repeated line sends the same message twice. The header shows the shipped version, and a test ties it to `package.json`. It shows the queue size, the run limit and the busiest planned minute, and names the state `no queue`, `fits`, `hot pace` or `over limit`. The 1.5.0 **run receipt** stays: sent, failed, average rate, elapsed time, channel, mode and reason, with **Copy receipt** and no token. The panel is 404 px on a desktop and fits 360 px with no sideways scroll or overlap. **Check my setup** has a **Queue budget** row and a **Last run** row. The 1.4.1 light-DOM mount, boot guard, retry and background worker stay.

Dry run is on by default and returns on every page load. Dry run makes no API call. It only writes the planned message to the log.

![Discord Spammer panel over a mock Discord page](docs/panel.png)

## Features
- **Safe retries**: each live send carries a short `nonce` (run id + queue index) and `enforce_nonce: true`. Discord keeps the nonce for a few minutes and returns the first message when the same nonce arrives again, so a retry after a network timeout or a 5xx reply cannot post the same message twice. A 429 retry and the 5xx/network retry loop reuse the same nonce for the same line; the next line gets a new one.
- **Quiet send**: TIMING has two switches, both off by default. `no pings` sends with `allowed_mentions: { parse: [] }`, so `<@id>` and `<@&id>` mentions show as text and ping nobody (`@everyone` and `@here` are still defused). `silent send` adds `flags: 4096` (`SUPPRESS_NOTIFICATIONS`), so the message shows in the channel with no push notification. Both are saved in the config.
- **Clear errors**: a 400 or 404 reply shows the real reason from Discord (`Discord answered 400: Invalid Form Body: content: Must be 2000 or fewer in length.`) instead of only the status code and is not retried: only a retryable reply (5xx, 408, network) gets another try. A wrong channel ID on Check channel says `Channel not found. Check the channel ID.` A global 429 is named (`429 global · wait Ns`, `Discord global rate limit. Waiting Ns...`) and the bucket line reads `global limit · resets Ns`. A line that grows past 2000 characters after render is skipped with `over 2000 chars after render · skipped` instead of a failed request.
- **Queue and run fixes**: clearing the queue stays empty after a reload; a Start delay runs after the wait instead of staying on STARTING; `save draft` shows the queue error instead of crashing; `{channel}` shows the channel name right after Check channel; the preview and preflight cards cache their render and `refresh preview` forces a new one.
- **Find & replace**: the `find & replace` button in the queue tools opens a row with `find`, `replace with`, `Aa` (match case), `replace all`, a live hit count (`3 hits in 3 lines` or `no matches`) and a close button. The search is plain text, not a pattern; it ignores case by default and works on whole queue rows, so a fenced code block stays one block. A result that breaks the queue rules (line over 2000 characters, more than 50 rows) is refused with the error in the notice and the old text stays. Enter runs replace all, Escape closes the row, and the notice reads `Replaced 3 in 3 lines.`. `core.replaceMessages` and `core.countMatches` hold the rules.
- **Undo queue edits**: the `undo` button in the queue tools puts back the messages text from before the last edit: remove, move, clear, dedupe, drop long, split long, import, replace all, load draft, load template, retry failed and the preview drop buttons. It keeps up to 10 steps in this tab, names the last action (`Undo clear queue`) and says `Undid clear queue.` after a click. Typing, pasting or inserting a token clears the list, so undo never puts old text over a newer edit.
- **Discord look preview**: the `discord look` button in the dry-run preview tools shows each rendered line with Discord formatting: bold, italic, underline, strikethrough, hidden spoiler (shown on hover), inline code, code blocks with a language, quotes (`>` and `>>>`), headings (`#` to `###`), subtext (`-#`), bullet and numbered lists, masked links and plain URLs. `core.markdownBlocks` returns plain data and the panel builds the nodes with `textContent`, never HTML. The choice is saved in the config as `formatPreview`, off by default, and never touches the send path.
- **Panel layout**: the header carries a thin progress line that fills with the run. The status card border follows the run state (green while running, amber while paused, red on error). The plan lines (`gap`, `dry-run`, `mix`, `timeline`) sit in a `plan details` fold that opens in Advanced. The setup hint in the status card names a missing token or channel in Simple mode and jumps to the field. The notice stays at the bottom of the panel while you scroll. The TIMING tab groups its fields under `pace`, `typing & breaks`, `limits`, `schedule` and `switches`. The LOG tab badge counts failed entries and the CHECK tab badge counts doctor warnings. `clear queue` empties the composer in one click.
- **Queue reorder**: each row of the queue board has ↑ and ↓ buttons (`Move line N up` / `Move line N down`). The first row has no ↑ and the last row has no ↓. A move swaps two adjacent rows and keeps fenced code blocks whole; the composer is rebuilt from the parsed rows, the log says `Line N moved up.` or `Line N moved down.`, and focus stays on the moved row's arrow (or its × at the end).
- **Repeated lines named**: the composer prints `repeats: 2× "hello world" · 3× "gg"` under the queue stats when lines repeat (top four, `+N more` beyond), so `dedupe queue` is never a blind click.
- **Dry-run preview**: the `DRY-RUN PREVIEW` card under QUEUE BOARD paints each line with its built-in tokens, spintax, custom variables and first channel filled in, and flags a line that renders empty (`renders empty · skipped at send`) or over the 2000-character limit. The tool row carries `refresh preview`, plus `drop empty · N` and `drop over 2000 · N` only while such a line exists; one click drops those lines from MESSAGES and the notice names how many left. It reads the composer and the saved channel field only: no token, no storage key, no API call. `core.renderPreview`, `core.rendersEmpty` and `core.previewFixes` hold the rule.
- **Channel tokens**: `{channel}` fills in with the channel a send really lands on (`#general` when the name was read, else `channel <id>`) and `{channelid}` fills in with the numeric channel ID. Both resolve per send, so one queue over the rotation can name each channel it reaches; the `channel` and `channel id` insert buttons drop them at the caret, and the next-up preview fills them with the first channel in the rotation. Without a channel context the tokens stay literal, and no new storage key, API call or token read is added.
- **Split long lines**: when a queue line is over Discord's 2000-character limit, the queue tools show a `split over 2000` button. One click turns each over-limit line into messages under the limit, breaking at line ends then at the last space that fits (and at the last whole character for a word that is longer, never inside a surrogate pair). A fenced block is closed and reopened around each piece so every piece still renders as code. The notice reads `Split N long line(s) into M messages.`, the board error clears, the button hides, and `core.splitLongMessages(text, limit)` holds the rule.
- **Queue filter**: the `filter lines` search box under QUEUE BOARD shows only the rows whose text holds every typed word (any case) and adds `· N shown` to the meta line; row numbers and `×` remove buttons keep the original indexes. With no match the board says `No lines match "..."`, Escape or the native search clear empties the box, and `core.filterQueue(items, query)` holds the rule. The composer text, queue count, next up and saved config are untouched and the filter is not stored.
- **Long-line cleanup**: when the queue board flags a line over 1800 characters, a `drop over 1800` button sits beside the filter. One click removes those lines (fenced blocks stay whole), repaints the board, repeats and budget, hides the button, and the notice reads `Removed N long line(s).` `core.dropLongMessages(text, limit)` holds the rule. No new storage key, no token read and no Discord request.
- **Channel rotation**: `EXTRA CHANNELS` under CHANNEL ID takes optional extra channel IDs (comma, space, semicolon or newline separated, 15 to 22 digits, duplicates collapse, 10 channels max with the primary first). Every send moves to the next channel and wraps; pacing, breaks, the send window, retries, 429 waits, pause, caps and stops are unchanged. The list is frozen at Start, saved with the channel ID in `ds.api.v1` as `extraChannels` (no token in it), the 60 s repeat guard is keyed per channel, and each log row, retry, 429 wait and failure names the channel it happened on. Live runs read every extra channel once before the first send (a 401, 403 or a direct message stops the run before a send, naming the channel; an extra slowmode above the Legit delay warns in the log). The receipt reads `#general + 2 more`, the preflight adds `sends rotate over N channels`, the doctor shows `N channels` and the checked line says `rotates over N channels`. `core.parseChannelList`, `core.targetList`, `core.targetAt` and `core.rotationText` hold the rules. Dry run makes no API call; one channel behaves exactly as before.
- **Window-aware runway and ETA**: `core.sendSchedule(config, count, now, options)` is one plan behind the runway, the status ETA and the preflight: it pins the start delay, the legit delay plus the mean typing pause, the planned breaks, and the daily send window (a send that would land outside the window holds until the next opening). The RUNWAY label names the hold (`5 sends · ~23h 00m · hold 23h 00m`), the detail names the finish clock (`Ends ~tomorrow 09:00.`), the status ETA subtracts the window and the gap already ticking toward the next send, and the runway, ETA and preflight re-plan when the minute moves. The window is checked again right after the gap, so no send lands outside it. The preflight adds `run holds N outside the window` when a run starts inside the window but would cross the close.
- **Legit jitter**: TIMING has `LEGIT JITTER` (±% of the Legit delay, 0 to 50, default 0 = fixed). Each gap moves inside ±jitter% of the delay (`core.nextGap`), never below the 1 s floor; the mode hint reads `10s delay ±20%` and the runway detail names the spread. The plan and the ETA use the base delay (the mean). Saved with the config; no new storage key and no API call.
- **Send window**: TIMING has `send from` and `send until` (HH:MM local, both needed; the line under them names the window or asks for both). Outside the window a run waits in state `WAITING` with the opening time in NEXT IN, writes one `Outside the send window` log line and the notice, and starts by itself when the window opens. Pause and Stop still work, a window that wraps midnight (22:00 to 06:00) is supported, and the held time is added back to the run time cap.
- **Spintax**: `{a|b|c}` picks one choice at random and nests (`{hi|hello} {there|friend}`, `{a|{b|c}}`), alongside the existing `{pick:...}` token. The queue line shows how many variations the queue can produce (`3 in queue · 12 variations`) and the `spintax` insert button drops `{a|b}` at the caret. The next-up preview fills the variation like a real send.
- **Match slowmode**: after **Check channel**, if the channel slowmode is above the Legit delay, TIMING shows `Slowmode is N s; legit delay is M s. Raise it to N s.` with a `match slowmode` button. One click sets the delay to the slowmode (capped at 3600 s), saves it and hides the strip. A slowmode above the cap raises it to 3600 s and the notice says 429 waits still apply. Rage never shows it.
- **Slowmode check**: `Check channel` reads `rate_limit_per_user` from the channel object. The checked line names it (`#general · slowmode 5 s · channel ready`); the notice says `Slowmode 5 s.`, and in Legit when the legit delay is shorter it says `Slowmode is 5 s; legit delay is 3 s.` A live start with too short a delay writes the same warning to the log. **Check my setup** shows the slowmode on the Send channel row and warns when the Legit delay is below it; Rage waits on `retry_after` and never warns. Discord caps slowmode at 6 hours.
- **Dedupe queue**: the `dedupe queue` button under the queue board removes repeated lines from MESSAGES in one click. It keeps the first copy and the original order, keeps fenced blocks whole (same rows the board counts) and repaints the board, next up, repeats and budget. With no repeats it says `Every line is different.`
- **Run time cap**: TIMING has `run time cap` in minutes (0 = off, 1 to 1440). The deadline counts from the moment the run really starts, after a scheduled start or a start delay. A run that reaches the cap stops as `STOPPED` with `Stopped after N min.` in the log and the Stopped receipt; a gap longer than the time left is cut to the deadline, so `repeat 0` has a hard stop that is not the 2000-send safety cap.
- **Recent channels**: the last five channel IDs you checked or started stay in this browser, newest first, as chips under CHANNEL ID with the name Discord returned (`#general`). One click fills the channel ID, moves that channel back to the top and marks the chip as the current target (the pressed chip); the list lives in `ds.channels.v1` and never holds the token.

- **Retry failed**: a send that fails keeps its source line. The receipt shows a `retry failed · N` button; one click puts only those lines back in the composer and opens COMPOSE. A failed line is spent, so the run moves on to the next message.

- **Queue row remove**: each row of the queue board has a small `×` button. It deletes that line from MESSAGES and repaints the board, next up, repeats and budget. A multi-line fenced block stays one row. The button is keyboard reachable and focus moves to the next remove button, or to the textarea when the queue is empty.
- **Import/export queue**: `import queue` reads a `.txt` (one message per line, fenced blocks stay whole) or a `.csv` (first column, RFC-4180 quoting, optional `message` header, BOM and CRLF ok). `export queue` downloads `discord-spammer-queue.txt`.
- **Scheduled start**: TIMING has `start at` (HH:MM, local, empty = now). Start enters `SCHEDULED`, shows a live countdown in the run monitor and turns Stop into **Cancel start**. A time already passed today waits for tomorrow. The worker clock starts the run at the target time, and dry run stays dry.
- **Skip repeats for 60 s**: on by default for live runs. A line already sent to the same channel inside the last 60 seconds is skipped, the row reads `skipped repeat` and the log says `skipped repeat`. Dry run never reads or writes the record, and turning the switch off restores the old behaviour. The record lives in `localStorage` under `ds.repeats.v1` and never holds the token.

- **Recent runs**: the last five runs stay in this browser, newest first, as `sent · failed · dry run or live · time`. **Clear** empties the list. It never stores the token.

- **Queue repeats**: the queue board counts extra copies of a line and names the first pair, for example `1 repeat · Line 3 repeats line 1`. **Check my setup** has the same row. A repeat is a warning, not a silent pass.
- **Next up**: the run monitor shows the exact line that will send next with its template tokens filled (`{n}`, `{total}`, `{time}`, `{date}`, `{random}`, `{pick:...}`) and mass mentions stripped, its character count, the line number and the repeat pass. An empty queue or a spent run limit shows a word state, not a made-up line. **Check my setup** has the same row, and it never includes the token.
- **Queue budget**: the run monitor compares the queue size, the run limit and the busiest planned minute before Start. The state is a word, not only a colour: `no queue`, `fits`, `hot pace` or `over limit`. **Check my setup** repeats the same three numbers and the state.
- **Run receipt**: after a run, a flat card shows sent, failed, average rate, elapsed time, the channel, the mode and the reason. **Copy receipt** copies the text; it never includes the token. **Dismiss** hides the card. The CHECK tab has a **Last run** row. The panel has a `RUN MONITOR` head and text-only controls; at 360 px the receipt uses two columns.
- **Auto token**: at document-start the script hooks `window.fetch` and `XMLHttpRequest.setRequestHeader`. The first `authorization` header is saved under `ds.token.v1` and never printed. A same-origin iframe reads `localStorage.token` and `.tokens` as the backup. Quoted values and a JSON map with one user ID work.
- **Token detected** shows the time. **Detect again** reads the iframe copy, and the manual field still works. **Clear saved** removes both the detected token and the channel ID.
- A token needs three dot-separated parts. The panel rejects anything else and never stores it.
- **Legit** mode uses a delay from 1 to 3600 seconds, default 3. **Rage** mode has no delay, no repeat guard, no rate-limit wait, no failed-send stop and no run cap; Stop always ends it.
- **Stop after failed sends** in TIMING sets how many failed sends end the run in Legit: 1 to 10, default 3. **Pause after** in the same tab pauses at every Nth successful send (0 = off, up to 500) and waits for Resume; Stop while paused sends nothing more.
- **Repeat 0** runs until you press **Stop**. A 2000-send safety cap still ends a run that nobody watches.
- **PRESETS** tab: 36 short dividers, frames, stars, arrows, spacers and block text pieces, including `EZUR`. Multi-line pieces go in a code block. Each line is 40 columns or fewer. The grid uses one full-width column and a search field, so the art stays whole at 360 px and on a desktop. **Send random order** queues all of them in a random order.
- **Update** reads `@updateURL` from the script header and compares its version. It shows **Update available** with a download link only when a newer version exists, and one short line from the changelog entry of the offered version says what changed. **CHECK → Check update** runs the same check on demand and says `You are on the latest version (vX.Y.Z).` when there is nothing newer.
- **Channel ID** and **Token** fields. The panel saves both in this browser under `ds.api.v1`, so you do not type them again. **Use open channel** fills the channel ID from the channel in the address bar.
- The panel mounts in a normal container in `body` with prefixed CSS and its own id. Shadow DOM is an option, not the main path. A window capture guard stops key and paste events before any document handler. It does not call `preventDefault`, so text stays editable. A paste is cleaned for its field: digits only for a channel ID, line breaks kept in the message box.
- If the boot fails, a small panel shows the error text and **Copy error**. The console prefix is `[Discord Spammer]`. The panel waits for a channel path with a MutationObserver and a top; a history hook catches a channel opened after the page load.
- A network or 5xx send is retried twice with a short wait. The run does not freeze and still stops after the configured failed-send limit (default 3).
- **Show** and **Hide** for the token field.
- **Check channel** reads `GET /api/v9/channels/{id}` and shows the channel name and slowmode. Use it to confirm the target before a run.
- Sends `POST /api/v9/channels/{id}/messages` with the token in the `Authorization` header. The token is never in the URL.
- The token is never written to the log, the panel text or the repo. The field is a password input.
- A `429` response reads `retry_after`. The run waits that long, then tries the same message. A rate limit is not a failed send.
- `401` says **Token expired or invalid**. `403` says **No permission in that channel**.
- The log names the channel, the time, the result and the message for each try: dry run, sent, 429, 401, 403 or other. The Log tab filters rows by `all`, `sent`, `failed` (errors and retry warnings) or `info` and keeps the choice.
- Each queue row shows its state for the run: `sending`, `sent`, `dry` or `failed`.
- Start is blocked with a red warning when the token is empty or the Channel ID is not valid.
- Queue up to 50 lines and repeat them up to 50 times. `0` means until Stop, with a 2000-send safety cap.
- Three orders: in order, shuffle each pass, or pick at random.
- Legit delay from 1 second to 1 hour. Default is 3 seconds.
- Optional typing pause, start delay and a real messages-per-minute value in the status card. The value uses a 60 second sliding window. A `429` wait is not a send and does not raise it.
- Long break after a set number of messages. The default is 45 seconds after every 8.
- Templates: `{n}`, `{total}`, `{time}`, `{date}`, `{random}`, `{channel}`, `{channelid}`, `{pick:red|blue}` and nested spintax `{red|blue|green}`; `{hi|hello} {there|friend}` gives four variations, `{a|{b|c}}` gives three, and the queue line shows the count. `{channel}` and `{channelid}` resolve at send time from the channel that send goes to. Custom variables in VARIABLES (`name=value` per line, `#` comments, up to 20, duplicate names keep the last value) fill `{{name}}` case-insensitively; values can nest variables, built-in tokens and spintax, unknown names stay literal, and mass mentions from a value are neutralised at render time.
- Dry run, live mode, and an end sound.
- Progress, next-send countdown, time left, and sent/failed counts.
- **CADENCE** chart: the real gap between the last sends, with the average, the low, the last and the peak in text.
- **PACE** chart: the real sends in the last 60 seconds, in twelve 5-second bars, next to the planned peak minute. A local soft cap of 20 per minute turns the bars red. It is not a Discord limit.
- **RUNWAY** strip: the planned sends, their breaks, the total time and the projected finish clock from the current queue and timing, including any time held outside the daily send window.
- **PREFLIGHT** card in COMPOSE: read-only plan before Start with dry run/live mode, planned sends, estimated time, window state and notes (long lines, repeats, mass mentions, slowmode mismatch, cap).
- **Export recent runs**: `export csv` in RECENT RUNS downloads `discord-spammer-runs.csv` (`finished_at,outcome,sent,failed,mode`); no token.
- The queue keeps running when the tab is hidden. A Web Worker clock posts the tick; a silent AudioContext with gain 0 keeps the page active. The scheduler stores `nextAt` and catches up without a burst above the rate cap. No `requestAnimationFrame` is used. If the worker fails, a periodic same-origin fetch runs the fallback tick.
- **CHECK** tab: installed version, newer release, browser, browser storage, preset data, update source, API access, send channel, queue data, last run, safety mode, pace and the last error.
- Keyboard tabs: Left/Right Arrow, Home and End move between Compose, Timing, Presets, Log and Check.
- Draggable panel, compact mode, and a themes panel in TIMING with three themes: night, rgb, light. The pressed swatch is the current skin, the rgb swatch slides its own rainbow so the cycle is visible before picking it, and the head theme button still cycles. Reduce-motion stops the strip and the lifts.
- Config export and import as JSON. The export does not include the token.
- Shortcut `Alt+Shift+S` to show or hide the panel. `Alt+Shift+X` stops a run. `Alt+Shift+P` pauses a run or resumes it, the same as the Pause button.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome, Edge, Firefox, or another browser that supports userscripts.
2. Open the [raw userscript](https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js). Tampermonkey opens the install page.
3. Open `https://discord.com/channels/` in the same browser. Any Discord page works; the target channel can stay closed.
4. The panel sits at the bottom right. Press `Alt+Shift+S` if it is hidden.

The script runs on `discord.com`, all `*.discord.com` channel pages, `ptb.discord.com`, and `canary.discord.com`. It does not run in the Discord desktop app.

## Updates

The script updates from GitHub releases. The header points `@updateURL` at `releases/latest/download/discord-spammer.meta.js` and `@downloadURL` at `releases/latest/download/discord-spammer.user.js`. Tampermonkey reads the small meta file, compares `@version`, and installs the new release by itself when its update check runs. The first update after 1.46.0 may ask once because the update URL and the `@connect` list change; after that, simple updates install without a prompt when "Don't ask me for simple script updates" is on in Tampermonkey.

The panel also checks the latest release at boot, every 30 minutes while the tab is visible, and when a stale tab comes back to the front. The check reads the GitHub release API first and the release `.meta.js` as fallback, compares the tag with the running version and never sends a message. With the current version there is no bar, no notice and no sound.

- When a newer version exists, an **Update available vX.Y.Z** bar appears above the composer with a short changelog line from the release notes, an **Install** button and a **Download** link.
- **Install** downloads the new script in 64 KiB byte Range chunks with retries, checks its SHA-256 against the digest GitHub publishes for the release asset (or against `SHA256SUMS.txt`), checks that the file is a full userscript with the release `@version`, and only then opens the release `.user.js` URL in a new tab so Tampermonkey shows its update page. The bar shows the short hash. A missing hash, a wrong hash, a digest that disagrees with `SHA256SUMS.txt`, a wrong version, a non-HTTPS URL or a file over 4 MiB applies nothing and says why; the Download link stays.
- The last good check is saved for 5 minutes, so a reload paints the bar at once and does not call GitHub again. A failed check keeps a newer version on screen.
- The update keeps your data: settings, queue, templates, drafts and history stay under the same keys in this browser.
- **CHECK → Run check** asks GitHub immediately and shows the local and latest version, the tag source and the error state when the network or the URL fails.
- **Rollback**: never move or delete a release tag. If a release is bad, publish a new higher version. The panel only offers a version newer than the running one, so it never downgrades by itself.
- A failed check stays quiet and retries on the next boot, the next 30-minute tick or a manual check.

## Find the channel ID

1. Open Discord **User Settings**.
2. Open **Advanced** and turn on **Developer Mode**.
3. Right-click the target channel and press **Copy Channel ID**.
4. Paste the number in **Channel ID**. It is a long number, not the `#name`.

## What the token is

The token is the secret string that Discord Web sends in its `Authorization` header. It is not a bot token and it is not the channel ID. It gives full access to your Discord account, so treat it as a password.

- The script tries to capture it for you. If the status says **No token detected**, press **Detect again** or paste it by hand.
- Read a manual token from your own browser only. Open DevTools, open **Network**, pick a Discord request and read its `Authorization` header.
- Never share it, never paste it in a chat, and never put it in a file or a screenshot.
- Discord can expire or revoke it. The panel then shows **Token expired or invalid**.
- Automated user messages can break Discord's rules. Use a test server that you own. Do not use this to harass people, raid a server, or send ads.

The panel stores the token in this browser's `localStorage`. A script on the Discord page can read that storage. Use the **Clear saved** button on a shared computer.

## Quick start

1. Paste the **Channel ID** in **Compose**. Wait for **Token detected**, or paste a token by hand.
2. Press **Check channel**. The name appears under the fields. If the API says `401` or `403`, fix the token or the permission first.
3. Write one message per line.
4. Keep **Dry run** on. Press **Start**. The log shows `dry run` for each try, and no API call is made.
5. Turn dry run off only in a test server where you have permission.
6. Press **Clear saved** when you finish on a shared computer.

## Safety rails

- Dry run is the default, and it makes no API call.
- Start needs a valid Channel ID and a token. The panel shows a red warning and does not run without them.
- Direct messages are blocked. A live run reads an unchecked channel type first and refuses type 1 and 3. The open page can be a DM; only the target channel ID matters.
- `@everyone` and `@here` become `@ everyone` and `@ here` after the templates are filled, right before the text reaches Discord. A `{pick:...}` choice cannot bring a mass ping back.
- Legit delay cannot go below 1 second. The cap is 200 sends per run in Legit; Rage has no cap.
- Legit stops after 3 failed sends, keeps the 60 s repeat skip, auto pause and the 200 cap. Rage has no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap; Stop always ends it.
- In Legit, a `429` waits for the `retry_after` value from Discord before the next try. In Rage the next try fires at once (after 20 in a row it moves to the next line).
- The token never appears in the log, in the panel text, in an export or in the userscript.
- The message box is no longer used, so the target channel does not need an open window.

## Limits

- The token is a user token. Discord bans self-bots, and this mode sends as your account. [Discord rate limits](https://support.discord.com/hc/en-us/articles/115002192352-Rate-Limits-and-How-to-Avoid-Them) and [community guidelines](https://discord.com/guidelines) still apply.
- A missing permission, slowmode or a server block can stop a send. The log names the cause. Three real errors stop the run.
- The channel name check needs a token that can read the channel. A send may still fail if the token cannot post.
- The script cannot tell whether a message is welcome. You must do that.
- This project is not affiliated with Discord or Tampermonkey.

## How it compares

I checked the public options on 13 December 2026. Most are selfbots outside the browser. This one keeps the panel in Discord Web, sends by API for one channel ID, and adds dry run.

| Tool | Form | Targets | Modes | Dry run | Panel | Token |
| --- | --- | --- | --- | --- | --- | --- |
| [Vencord AutoMessageSender](https://github.com/Ar7340/Discord-Auto-Messages-Vencord) | Vencord plugin | Up to 10 channels | Sequence, random interval | No | Yes, in Discord | No |
| [kyan Spammer](https://github.com/kyan0045/Spammer) | Node selfbot | Many channels | Random list, delete after send | No | Terminal | Yes |
| [fanesz Discord-Spam-Bot](https://github.com/fanesz/Discord-Spam-Bot) | Node selfbot | Many channels | Repeat, undo | No | Terminal | Yes |
| [T-D Message Spammer](https://github.com/T-D-Organization/Discord-Message-Spammer) | Python | One channel | Single, list, sequential | No | Terminal | Yes |
| [nonrice discord-auto-message](https://github.com/nonrice/discord-auto-message) | Python | One channel | One message, random sleep | No | None | Yes |
| **Discord Spammer** | **Userscript** | **One channel ID** | **Order, shuffle, random** | **Yes** | **Yes, light DOM** | **Yes, saved in this browser** |

What this adds: a browser panel, dry run, a real queue, planned breaks, a channel name check, a rate-limit wait and hard stops. The target channel can stay closed. What it gives up: multiple channels at once and message deletion. This one sends to one channel ID.

## Development

```sh
npm run build   # build discord-spammer.user.js from src/
npm test        # 399 tests, no dependencies
npm run check   # build check, syntax check, tests
npm run test:browser  # real Chromium panel checks (needs Playwright)
npm run test:discord  # fake discord.com channel, light DOM, retry and clean parse
npm run test:round66  # recent channels and the run time cap in Chromium
npm run test:round67  # slowmode check and dedupe queue in Chromium
npm run test:round68  # match slowmode strip and saved delay in Chromium
npm run test:round69  # send window, spintax variations, themes panel and update button in Chromium
npm run test:round73  # channel rotation over extra channels in Chromium
npm run test:round76  # channel tokens and split long lines in Chromium
npm run test:round77  # custom template variables in Chromium
npm run test:round103 # panel layout pass in Chromium
npm run test:round104 # auto-update from releases in Chromium
npm run test:round106 # start delay, clear queue and preview cache in Chromium
npm run check:release # unit checks plus both Chromium checks (needs Playwright)
```

`preview.html` is a mock Discord page. Open it with `?preview=1` to see the panel without Discord. Dry run works there. A live API send needs a real Discord page.

Files:

- `src/core.js`: config, queue, templates, limits, cadence, runway, pace, hidden-tab hold. Has no DOM code.
- `src/token.js`: document-start fetch and XHR hooks, iframe backup, token sanity and redaction.
- `src/presets.js`: 36 short text pieces with names and a code-block payload for multi-line pieces.
- `src/api.js`: channel ID and token checks, request builder, 429/401/403 results, channel name read. The token only goes in the header.
- `src/doctor.js`: read-only setup report, update header parse and version comparison. It shows if a token is saved, never the token.
- `src/ui.js`: light DOM panel, API fields, modes, presets, run loop, charts, update bar, doctor UI.
- `src/boot.js`: channel wait, navigation hook, boot error panel, panel mount and API send path.
- `tools/build.js`: joins the files and writes `discord-spammer.user.js`, `discord-spammer.meta.js` and `SHA256SUMS.txt`.
- `tests/core.test.js`: limits, repeat 0, modes, rate, fenced messages, order, runway, hold and metadata tests.
- `tests/api.test.js`: header request, 429 wait, dry-run no call, start gate, live channel check, 401/403 and channel name.
- `tests/doctor.test.js`: saved-data doctor, release comparison, update header, error cause and cadence.
- `tests/token.test.js`: fetch hook, XHR hook, quoted iframe token, JSON map, invalid token and redaction.
- `tests/presets.test.js`: count, width, code blocks and the EZUR block.
- `tests/round65.test.js`: row remove, queue files, start at, repeat guard and the panel contract.
- `tests/round66.test.js`: run time cap, recent channels and the panel contract.
- `tests/round67.test.js`: dedupe queue, slowmode read, warning and the panel contract.
- `tests/round68.test.js`: slowmodeMatch helper and the match slowmode panel contract.
- `tests/round69.test.js`: send window helpers, nested spintax, countVariants, the themes panel, the update button and the CRLF-safe build check.
- `tests/round73.test.js`: channel list parse/dedupe/cap, rotation wrap, paste cleaning, preflight note, doctor row and the panel contract.
- `tests/round76.test.js`: channel tokens, split long messages, the split button contract and the docs agreement.
- `tests/round77.test.js`: custom variable parsing/caps, nested expansion, cycles, mass-mention strip, config shape and the panel contract.
- `tests/round103.test.js`: panel layout pass: progress line, plan details fold, setup hint, sticky notice, grouped timing, dark time inputs, clear queue, tab badges and state borders.
- `tests/round104.test.js`: auto-update: release meta and script assets, API and meta fallback, byte Range chunks with non-ASCII text, SHA-256/digest/sums/version/shape checks, cache rules and the panel wiring.
- `tests/round106.test.js`: empty queue persistence, start delay, save draft error, channel name in tokens, preview and preflight caches and the docs agreement.
- `docs/RESEARCH-R51.md`: the three sources used for the 1.1.2 UI and safety work.
- `docs/RESEARCH-R52.md`: the sources and fit for PACE, the size cut and the chart text.
- `docs/RESEARCH-R53.md`: the sources and fit for the mobile preset grid, the rate window and the new setup rows.
- `docs/ROUND55.md`: the sources and three ideas for the run receipt and the run monitor.
- `docs/ROUND65.md`: sources and decisions for row remove, queue files, scheduled start and skip repeats.
- `docs/ROUND66.md`: decisions for the run time cap and recent channels.
- `docs/ROUND67.md`: decisions for the slowmode check and dedupe queue.
- `docs/ROUND68.md`: decisions and sources for match slowmode.
- `docs/ROUND69.md`: sources and decisions for the send window, spintax, themes panel and update button.
- `docs/ROUND73.md`: sources and decisions for channel rotation.
- `docs/ROUND76.md`: sources and decisions for channel tokens and split long lines.
- `docs/ROUND77.md`: sources and decisions for custom template variables.
- `docs/ROUND103.md`: sources and decisions for the panel layout pass.
- `docs/ROUND104.md`: sources and decisions for auto-update from GitHub releases.
- `docs/ROUND106.md`: sources and decisions for the start delay, clear queue and preview cache fixes.
- `docs/research/round-1.46.0.md`: update docs, security notes and the sources behind 1.46.0.
- `docs/research/round-1.48.0.md`: sources and notes behind 1.48.0.
- `docs/VERIFY.md`: manual checks for a real browser.

## License

MIT. See [LICENSE](LICENSE).

Made by [ezurinho](https://github.com/ezurinho).
