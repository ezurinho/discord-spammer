# Verify Discord Spammer

Use a test server you own. Keep dry run on for the first checks. Do not paste a real token in a screenshot or a report.

## 1. Install

1. Install the userscript from the raw URL in the README.
2. Open any `https://discord.com/channels/` page. The target channel does not need to be open.
3. The panel shows `DRY RUN` and the **SEND BY API** box. If it is hidden, press `Alt+Shift+S`.

Pass: the panel is visible, the token status is **No token detected** or **Token detected**, and **Channel ID** is empty on the first load.

## 2. Start gate

1. Add two messages.
2. Press **Start** with both fields empty.

Pass: the panel stays `STANDBY`, the notice is red, and it asks for a Channel ID or a token. No run starts.

## 3. Auto token

1. Open DevTools > **Network** and click a Discord channel.
2. Watch the token status. If the page already sent a request, the hook saved the first `authorization` header.
3. Press **Detect again** to try the iframe copy.
4. Press **Clear saved**, then reload. The detected token and channel ID are gone.

Pass: the status shows **Token detected** with a time. The token never appears in the log, a notice, a tooltip or a saved config. An invalid value such as `one.two` is rejected and does not start a run.

## 4. Dry run

1. Paste a valid Channel ID. Use the detected token, or a test token with three dot-separated parts.
2. Keep **Dry run** on. Press **Start**.
3. Open DevTools > **Network** and filter `api/v9`.

Pass: the log shows `channel … · dry run · message` for each line. The Network panel shows no request to `discord.com/api/v9`. The run ends at `DONE`.

## 5. Channel name

1. Press **Check channel**.
2. Read the line under the fields.

Pass: it shows `#name · channel ready`. If it shows `Token expired or invalid` or `No permission in that channel`, stop and fix the token or the permission. A direct message channel shows `Direct messages are blocked`. A live start with an unchecked DM channel ID also shows that message and does not send.

## 6. Live send

Use a private test channel.

1. Turn dry run off. The tag changes to `LIVE`.
2. Queue one short message.
3. Press **Start**.
4. Read the log and the channel.

Pass: one message appears in the target channel even when another channel or a DM is open in the window. The log shows the channel, the time and `sent`. The token is not in the log. When the channel was not checked, one GET reads its type before the first send.

## 7. 401 and 403

1. Paste a wrong token. Press **Check channel** or start a run.

Pass: the panel says `Token expired or invalid` and the log shows `401 token expired`. A token without Send Messages in that channel shows `No permission in that channel` and `403 no permission`.

## 8. 429

This is hard to force by hand. If a run gets a `429`:

Pass: the log shows `429 · wait Ns`, the run stays active, the same message is tried after the wait, and the failed count does not grow. The next real send appears after the wait.

## 9. Clear saved

1. Press **Clear saved**.

Pass: both fields are empty, the token input is back to `password`, the channel name line asks for a channel ID and a token, and the log says the saved token and channel were cleared. A reload keeps them empty.

## 10. Modes, repeat and presets

1. Put three lines in **Messages** and keep dry run on.
2. Set **Legit** with a 1 second delay. Start, pause, resume, then stop.
3. Set **Rage**. Start again and read **RATE** while it runs.
4. Set **Repeat** to `0`, **Run limit** to `1`, and start. Wait for one send, then press **Stop**.
5. Open **PRESETS**. Click a divider and the EZUR block. Press **Send random order** with dry run on.
6. Type `star` in **FIND A PIECE**. Clear it. Set the browser width to 360 px, then to 1400 px.

Pass: Legit waits at least 1 second. Rage sends back to back and shows a real messages-per-minute value. Repeat 0 does not end after the first queue; only Stop ends it. A preset with several lines stays in one code block. Every preset line is 40 columns or fewer. At both widths the art is whole: no letter is cut, the panel does not scroll sideways, and the search finds a piece by name or by the art text.

## 10b. Rate window

1. Use a test channel with dry run off, or the preview page for the layout only.
2. Set **Rage**. Send for 20 seconds, then wait 30 seconds, then send again.
3. Read **RATE · 60S** during the run and after the wait.

Pass: the value counts only sends in the last 60 seconds. It falls after the wait, because old marks drop off. A `429` wait does not add a mark and does not raise the value. The title says `Real sends in the last 60 seconds`.

## 11. Update

1. Read the `@version` in the installed script.
2. Open the script header and read `@updateURL`.
3. When a newer release exists, reload Discord.

Pass: a newer version shows **Update available** with a **Download** link. The same version shows no bar. The check sends no message and never shows the token.

## 12. Existing UI checks

1. Press Right Arrow, End and Home on the tabs.
2. Look at **CADENCE**, **PACE** and **RUNWAY** after two dry-run sends.
3. Switch to another browser tab during a run.
4. Open **CHECK** and press **Run check**.

Pass: focus moves between Compose, Timing, Presets, Log and Check. The charts show real numbers. A hidden tab pauses the run. CHECK shows fifteen rows, including `Browser storage`, `Preset data`, `Update source`, `API access`, `Send channel` and `Queue budget`, and names the first item to fix. It never shows the token.

## 12b. Keyboard and paste (1.3.3)

1. Open `preview.html?preview=1&path=%2Fchannels%2F111%2F222` in Chromium with clipboard permission.
2. Add a document listener in **capture** for keydown, keypress, keyup, paste, cut and input. It calls `preventDefault` when `event.composedPath()[0]` is the channel field, token field or message box. This copies the worst Discord handler that broke the fields.
3. Click **Message** box and type `hola`. Press Backspace. Press Ctrl+A, then Backspace.
4. Copy `copy me` to the clipboard and press Ctrl+V. Press Ctrl+A and Ctrl+C, then Ctrl+X.
5. Copy `one\r\ntwo\nthree` and press Ctrl+V in the message box.
6. Click **Channel ID**, type `hola`, press Ctrl+A and Backspace, then paste ` 123 456 789 `.
7. Press Tab in **Channel ID**. Press Ctrl+C on a selection.
8. Press **Use open channel**.

Pass: the message box holds `hol` after Backspace and is empty after Ctrl+A and Backspace. Ctrl+V reads `copy me`; Ctrl+C copies it; Ctrl+X clears the field and keeps it on the clipboard. The multiline paste reads `one\ntwo\nthree`. The channel paste reads `123456789`. Tab moves to the token field. The document handler sees zero panel events. **Use open channel** fills `222`. The panel keeps dry run on and makes no API call.

## 12c. Background tab (1.4.0)

1. Open `preview.html?preview=1`, set a valid Channel ID and a test token, add two messages, set **Legit** to 1 second and keep dry run on.
2. Press **Start**, then hide the tab. In Chromium, open another tab or minimize the window.
3. Wait 4 seconds and return.

Pass: the state is not `PAUSED`, the log says `Tab hidden. The worker clock keeps the run.`, the sent count grows, and the queue finishes. In DevTools, `window.__dsClock.mode` is `worker` and `ticks` grows. The run uses no `requestAnimationFrame`.

The automated Chromium check forces `document.hidden` and asserts the worker mode, the tick count and the two sends. Headless Chromium keeps both tabs visible, so the check does not use a real OS tab switch. A real Windows or macOS hidden-tab run was not done.

## 12d. Main mount (1.4.1)

1. Open a Discord channel. In Elements, `#discord-spammer-host` is a child of `body`. It has no `#shadow-root`.
2. Open **CHECK**. Read **Panel mount**. It says `light DOM` and names the main mount.
3. Press **Use shadow DOM**. The page reloads and the panel has a shadow root. **CHECK** says `shadow DOM`.
4. Press **Use light DOM**. The page reloads and the panel returns to the normal container.

Pass: the panel looks and works the same in both modes. Keyboard input, paste and **Use open channel** still work. Light DOM is the main mount. Shadow DOM is only an option if page CSS leaks into the panel.

## 12e. Boot guard (1.4.1)

1. Open a Discord channel. The panel must appear in less than 2 seconds.
2. If it does not appear, open DevTools and filter the console for `[Discord Spammer]`.
3. A failed mount paints a small panel with the error text and **Copy error**. Press it and paste the text in the report.
4. In the console, check for a `SyntaxError` first. A syntax error stops the whole userscript. Run `npm run test:discord` to check the built file in an empty page.
5. Check the URL. The panel waits for `/channels/<guild>/<channel>` and mounts after a 15 second top even when the channel path is missing. A channel opened later fires the history hook.

Pass: the console has no `[Discord Spammer]` error. The panel is in the normal DOM. The error panel is readable and **Copy error** copies the text.

## 13. Run receipt and last run (1.5.0)

1. Keep dry run on. Add two messages and set **Run limit** to 2. Press **Start**.
2. Wait for `DONE`. Read the card under the run monitor.
3. Press **Copy receipt** and paste the text in a text editor.
4. Open **CHECK** and press **Run check**. Read **Last run**.
5. Press **Dismiss** on the card. Set the width to 360 px.

Pass: the card shows `2 sent · 0 failed`, a real elapsed time and the average rate. The copy has the header, channel, mode, counts, elapsed, average, result, finish time, version and `Token: not included`; it has no token. CHECK shows `2 sent · 0 failed` and the result. Dismiss hides the card. At 360 px the four stats use two columns, the buttons stay at least 26 px tall and the panel has no side scroll.

The automated `npm run test:browser` checks the card, the copy and the Last run row. The copy fallback for a blocked clipboard was not tested by hand. A live run with a real token and a real 429 was not tested.

## 14. Queue budget (1.5.1)

1. Keep dry run on. Add eight lines and set **Run limit** to 20.
2. Read the band under the mode row. It shows `8`, `20` and the plan peak.
3. Set **Run limit** to 3. Read the band again.
4. Set **Run limit** to 0. Read the band again.
5. Open **CHECK** and press **Run check**. Read **Queue budget**.
6. Set the width to 360 px and open `docs/panel-360x800.png` for the recorded layout.

Pass: the state reads `fits` with 8 of 20, `over limit` with 8 of 3, and `no limit` with 0. The detail names the queue, the limit and the peak per minute. **Check my setup** shows the same counts and state. At 360 px the panel fits inside 360, the page has no sideways scroll, and no section overlaps another.

The automated check `npm run test:browser` sets a 360x800 viewport, writes `docs/panel-360x800.png`, and fails when `document.documentElement.scrollWidth` is over 360, when a section leaves the panel, or when two sections overlap. The core and doctor tests cover `no queue`, `fits`, `over limit`, `no limit` and the warn state.

## Automated check

```sh
npm run check
```

Pass: the build is current, the userscript parses, and all 81 tests pass. The Chromium check covers a hostile document capture handler, the window guard, typing, Backspace, Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+X, Tab, multiline paste, channel paste, **Use open channel**, the start gate, dry-run no API call, the token mask, the log, the queue, the tabs, mode selection, repeat 0, the preset search, preset art at 360 px and 1400 px, the Rage rate, the worker clock under a hidden visibility flag, the light DOM main mount, the optional shadow mount, the run receipt with its copy, the Last run row, PACE and CHECK:

```sh
npm run check:release
npm run test:browser
npm run test:discord
```

The Discord check loads the built userscript in an empty page and fails on `SyntaxError`. It loads a fake `https://discord.com/channels/111/222` page with `#app-mount` and global CSS, asserts that the panel appears in under 2 seconds, checks the normal container, types, deletes and pastes in the fields, runs a dry send, then forces one `500` and checks the retry and the console. It opens `/channels/111` and pushes `/channels/111/222` to check the late channel. It needs Playwright and Chromium.

Checks 5, 6, 7, 8 and 10b need a real Discord account and token. Use a test server. The auto token check needs a Discord page that has sent a request. This round did not use a real token or a real Discord account. The template writer did not force a real `429`; the wait path is covered by fixtures.

## 15. Next up (1.5.2)

1. Put three lines in **Messages** and keep dry run on.
2. Read the **NEXT UP** line under the queue budget.

Pass: it shows the first line, `line 1/3 · pass 1` and the character count. The header says `v1.5.3`.
The title of the line holds the full text. The token is not in the line.
3. Start a dry run. After one send, the line shows the second message. After
   the third send, it wraps to `line 1/3 · pass 2`.
4. Clear **Messages**.

Pass: the line says `no next message` and asks for one message per line.
5. Set **Run limit** to `1`, add two lines and send one.

Pass: the line says `run limit reached`.
6. Set the browser width to 360 px.

Pass: the line stays on one row with an ellipsis, the panel has no sideways
scroll and no section overlaps. The Chromium check covers this path.

## 16. Queue repeats (1.5.4)

1. Put two different lines in **Messages**.
2. Repeat one line, so the queue has three lines and one pair.

Pass: the board shows `1 repeat · Line 3 repeats line 1.` The line is amber.
3. Open **Check my setup**.

Pass: **Queue repeats** says `1 repeat` and the detail names the pair.
4. Remove the repeated line.

Pass: the warning disappears and the doctor row says `no repeats`.
5. Set the browser width to 360 px.

Pass: the warning stays on one row, the panel has no sideways scroll and no
section overlaps. The Chromium check covers this path.

## 18. Run again and the pause hold (1.5.6)

1. Start a dry run with two lines and wait for the receipt.
2. Press **Run again**. The receipt hides and the same queue starts again.
3. Start a run, press **Pause** while the gap counts down, wait ten seconds, then press **Pause** again. The run finishes; the panel never stays on a dead state.
4. The panel opens dark on a light OS. The **theme** button switches to paper and back, and the pick survives a reload.
5. `npm run test:browser` covers both flows in Chromium.

## 17. Recent runs (1.5.5)

Run the queue twice, then reload the page. The **Recent runs** card lists both
runs, newest first, each as `sent · failed · dry run or live · time`. **Clear**
empties the list and hides the card. Open the browser storage: `ds.history.v1`
holds no token.

## 19. Queue row remove, queue files, scheduled start and skip repeats (1.8.0)

1. Put three lines in MESSAGES. Press the `×` on line 2.

Pass: MESSAGES has two lines, the board, next up and budget update, the notice says `Line 2 removed.`, and focus sits on the next `×`. Press Enter on a `×`: the row goes. A fenced block between two lines stays one row when its neighbour is removed.

2. Press `export queue`, then `import queue` on a `.csv` with a header row, a quoted comma, doubled quotes and a line break inside a cell.

Pass: the download is `discord-spammer-queue.txt`; the CSV becomes one row per record and the two-line cell is a fenced row. Import a `.txt` with BOM and CRLF: the rows match. Import a `.json`: the notice says `Queue import failed: Use a .txt or .csv queue file.` and the queue stays as it was.

3. In TIMING set `start at` to one minute ahead and press Start with dry run on.

Pass: state reads `SCHEDULED`, NEXT IN and the status line count down, Stop reads `Cancel start`, Start and Pause are disabled, and nothing is sent. At the target time the run starts and finishes dry. A time already passed shows `23h 59m` and schedules for tomorrow. `Cancel start` ends it as `STOPPED` with `Start cancelled.` in the log.

4. Turn dry run off on a test channel and queue `alpha` twice. Press Start.

Pass: one POST leaves the browser, the first row reads `sent`, the second `skipped repeat`, the log says `skipped repeat`, and the receipt says 1 sent. Turn `skip repeats for 60 s` off and start again: both POSTs go out. A dry run of two equal lines paints both `dry`, never `skipped repeat`.

`tools/round65-check.js` covers all four paths in headless Chromium with a fake page clock; no real request leaves the machine.

## 20. Run time cap and recent channels (1.9.0)

1. In COMPOSE, paste one valid channel ID and press **Check channel**. Then paste a second valid channel ID and press **Check channel** again.

Pass: two chips sit under CHANNEL ID with the names Discord returned (`#name`), the newest first, and the current channel chip is pressed. Click the older chip: the channel ID field fills with that ID, the line under the fields reads `#name · channel ready`, the notice says `Channel set to #name.`, the chip moves to the front and the pressed chip follows it. Reload the page: both chips are still there, and `ds.channels.v1` in the browser storage holds the IDs, names and times but no token.

2. In TIMING set **run time cap** to `1`, put two lines in MESSAGES, set **Repeat** to `0`, keep **Dry run** on and turn the typing pause off.

Pass: the run sends until one minute has passed, then stops as `STOPPED` with `Stopped after 1 min.` in the log and `Stopped` in the receipt, even though the queue is not spent. A long gap that crosses the deadline stops the run right at the deadline. The cap stays in the saved config after a reload.

## 21. Slowmode check and dedupe queue (1.10.0)

1. In COMPOSE, paste a valid channel ID for a channel with slowmode (for example 10 s), add a token and press **Check channel**.

Pass: the line under the fields reads `#general · slowmode 10 s · channel ready`, and the notice reads `Channel checked: #general. Slowmode is 10 s; legit delay is 3 s.` Set the Legit delay to `12` and check again: the notice reads `Channel checked: #general. Slowmode 10 s.` and the Chromium check with a stubbed channel route covers the same text.

2. Open **CHECK** and press **Run check**. Read **Send channel**.

Pass: the detail names the slowmode, and with a Legit delay below it the row is `WARN` and says `Legit delay is 3 s; raise it or use Rage.` In Rage the row stays `OK`.

3. Put `alpha`, `bravo`, `alpha` in MESSAGES and press `dedupe queue`.

Pass: MESSAGES holds `alpha` and `bravo`, the board, next up, repeats and budget repaint and the notice says `Removed 1 duplicate line.` Pressing it again says `Every line is different.` A repeated fenced block is dropped whole.

The automated `tools/round67-check.js` covers the slowmode line and notice and the dedupe button in headless Chromium with a stubbed channel route; no real request leaves the machine.

## 22. Match slowmode (1.11.0)

1. Put a valid channel ID for a channel with a 10 s slowmode and a token, keep **Legit** and the Legit delay at 3 s, press **Check channel**, then open **TIMING**.

Pass: the strip under LEGIT DELAY reads `Slowmode is 10 s; legit delay is 3 s. Raise it to 10 s.` with a `match slowmode` button. Press it: the delay becomes `10`, the strip hides, and the notice reads `Legit delay raised to 10 s to match the slowmode.` Reloading keeps `10` in LEGIT DELAY. In Rage the strip never shows, and a channel with no slowmode never shows it.

2. Check a channel with a slowmode above the 3600 s input max (for example 7200 s) with the delay at 3 s.

Pass: the strip says `Raise it to 3600 s.`. Pressing it sets `3600`, hides the strip, and the notice reads `Legit delay raised to 3600 s. Slowmode is 7200 s, above the 3600 s max; 429 waits still apply.`

The automated `tools/round68-check.js` covers both paths in headless Chromium with a stubbed channel route; it reloads the preview, checks the saved delay, and makes no real request.

## 23. Send window, spintax, themes panel and update button (1.12.0)

1. Open `preview.html?preview=1`, set a Channel ID and a test token, add two messages and keep **Dry run** on. Open **TIMING** and set `send from` to `09:00` and `send until` to `18:00`.

Pass: the line under the fields reads `Sends only between 09:00 and 18:00 local time. Outside it the run shows WAITING until the window opens.` Clear `send until`: the line asks for both times. Reload: both times come back.

2. With the window set and the local clock outside it, press **Start**.

Pass: the state reads `WAITING`, the notice says `Outside the send window (09:00–18:00). Next open in N`, NEXT IN counts down to the opening, the log has one `Outside the send window` line, nothing is sent, and the run starts by itself when the window opens. Pause and Stop still work during the wait. A window that wraps midnight (`22:00` to `06:00`) allows the night and holds the day. `run time cap` does not count the held time.

3. Put `{hi|hello} {there|friend}` in **MESSAGES**.

Pass: the queue count line reads `1 in queue · 4 variations`, NEXT UP shows one of the four filled texts, and each send picks its own combination. `{a|{b|c}}` gives three variations, `{pick:a|b|c}` three, `{n}` none. The `spintax` button under MESSAGES drops `{a|b}` at the caret.

4. Open **TIMING** and press the `rgb` swatch.

Pass: the panel turns rgb, the rgb swatch strip slides its colours, the pressed swatch has the accent border, and the panel keeps rgb after a reload. Pick `paper` and back to `night`: each swatch is pressed in turn. With **prefers-reduced-motion** the strip holds still and the hover lift is off.

5. Open **CHECK** and press **Check update**.

Pass: with a newer release the update bar appears with the short changelog line of that version and the notice says `Update available: vX.Y.Z. Read the notes in the update bar.` With the current version the notice says `You are on the latest version (v1.12.0).` The token is never shown.

The automated `tools/round69-check.js` covers the window hold and opening, the saved times, the variation count, the rgb swatch animation, the update button and the TIMING layout at 1920x1080, 1366x768 and 360x800 in headless Chromium with a fake page clock; no real request leaves the machine.

## 24. Preflight and recent runs CSV (1.13.0)

1. Open COMPOSE with an empty MESSAGES box.

Pass: PREFLIGHT reads `no queue` and `Add one message to see the run plan.`

2. Put `hello` and `world` in MESSAGES, keep Dry run on and Legit at 3 s.

Pass: PREFLIGHT reads `all clear` and a line with `Dry run · 2 sends · ~...` and `all clear`; changing to live says `Live send`.

3. Put `alpha`, `bravo`, `alpha`, `@everyone hi` in MESSAGES and set repeat 20 and max sends 5.

Pass: PREFLIGHT reads `4 notes` and names `1 repeated line`, `1 mass mention will be neutralized`, `run is capped at 5 sends`; with 1800+ characters on a line it adds `long` note.

4. Set `send from` 09:00 and `send until` 18:00 while the local clock is 20:00.

Pass: PREFLIGHT reads `1 note` and `held outside the window until 09:00`; inside the window it says `inside window 09:00–18:00`.

5. Check a channel with 10 s slowmode and Legit delay 3 s.

Pass: PREFLIGHT adds `slowmode 10s is above the 3s delay`; pressing `match slowmode` or using Rage clears it.

6. Run a dry run once, then press `export csv` in RECENT RUNS.

Pass: `discord-spammer-runs.csv` downloads with header `finished_at,outcome,sent,failed,mode` and one row per kept run; the file never contains the token. With no history the notice says `No runs to export yet.`

Automated `tools/round70-check.js` covers the preflight states, the CSV download and the layout at 1920x1080, 1366x768 and 360x800 in headless Chromium.

## 25. Window-aware ETA and legit jitter (1.14.0)

1. Put five lines in MESSAGES, set Legit delay 10 s, typing off, breaks 0, and `send from` 09:00 `send until` 10:00. Put the local clock at 09:59:50 (or work through the numbers: the second send lands on the 10:00 close).

Pass: RUNWAY reads `5 sends · ~23h 00m · hold 23h 00m`, the detail says `held 23h 00m outside the window. Ends ~tomorrow 09:00.`, the axis reads `~23h 00m` and the status ETA reads `~23h 00m planned`. With the clock at 09:00:05 inside the window the same queue reads `5 sends · ~40s` and `~40s planned`.

2. Start that dry run at 09:59:50.

Pass: the first send goes out, then the run holds as `WAITING` (the second send never goes out outside the window), the status ETA reads `~23h 00m left` and the log says `Outside the send window (09:00–10:00).` Once the window opens the rest of the queue finishes as `DONE`.

3. Open TIMING and set `LEGIT JITTER` to 20.

Pass: the mode hint reads `10s delay ±20%`, the runway detail says `±20%`, the ETA keeps the base delay (the mean), and the value is saved with the config.

4. Run `npm run check`.

Pass: the 1.14.0 docs agreement, the spacing arithmetic (start delay, typing pause per message, breaks), the window holds (close, outside, overnight wrap, Rage burst), the jitter bounds and 1 s floor, and the panel contract all pass.

Automated `tools/round71-check.js` covers the runway/ETA hold with a fake page clock, the hold crossing after the gap, the jitter field and the TIMING layout at 1920x1080, 1366x768 and 360x800 in headless Chromium.

## 26. Saved drafts and recent runs breakdown (1.15.0)

1. Put two lines in MESSAGES, type `promo` in `draft name` and press `save draft`.

Pass: a DRAFTS card appears with `promo`, `2 lines · N chars`, `load` and `delete`; the name box clears; the notice says `Draft saved as promo.`; the queue is unchanged.

2. Change MESSAGES, then press `load` on the draft.

Pass: MESSAGES holds the saved lines again, the form and queue board update and the notice says `Draft loaded: promo.`. Nothing is sent.

3. Reload the page.

Pass: the drafts card still lists `promo` (stored in `ds.drafts.v1`, up to 20, newest first, case-insensitive duplicate names replace the old text). Press `delete` removes only that draft.

4. Keep two finished runs in RECENT RUNS (or reload with saved rows).

Pass: a line above the rows reads like `2 runs · 5 sent · 1 failed · 1 done · 1 error · 1 dry · 1 live`; with no runs it stays hidden. `export csv` still exports the same columns and no token.

5. Run `npm run check`.

Pass: the 1.15.0 docs agreement, `historyStats` bucket counts, draft cleaning/dedupe/cap, the panel contract and reduced-motion rules pass.

Automated `tools/round72-check.js` covers save/load/reload/delete of drafts, the history summary and the layout at 1920x1080, 1366x768 and 360x800 in headless Chromium.

## 27. Channel rotation (1.16.0)

1. Fill CHANNEL ID with one channel the token can post in, and EXTRA CHANNELS with two more IDs separated by commas.

Pass: the field saves with the channel ID (`ds.api.v1.extraChannels`), survives a reload and never holds the token. After **Check channel** the checked line reads `#name · rotates over 3 channels · channel ready`. PREFLIGHT adds `sends rotate over N channels`.

2. Put four short lines in MESSAGES, keep Dry run on, switch the pace to Rage (or leave Legit with a short delay) and press Start.

Pass: the log reads `Run started. #name · rotates over 3 channels · 4 in queue. Dry run.` and the four rows name the channels in order: primary, extra 1, extra 2, then primary again. No API call is made. The receipt names the channels (`#name + 2 more`).

3. Turn off Dry run against a real channel set where one extra ID is wrong or a DM.

Pass: the run stops before the first send with the channel named and the Start gate is not left half-open. A 401/403 on an extra stops the run the same way. An extra with a slowmode above the Legit delay writes one warning line per extra in the log.

4. Leave EXTRA CHANNELS empty.

Pass: every send goes to the primary channel exactly as before; the checked line, receipt, preflight and doctor read the single-channel text.

5. Run `npm run check`.

Pass: the 1.16.0 docs agreement, `parseChannelList` / `targetList` / `targetAt` / `rotationText`, paste cleaning, the preflight note, the doctor `N channels` row and the panel contract pass.

Automated `tools/round73-check.js` covers the rotated dry run, the saved `extraChannels`, the preflight note and the layout at 1920x1080, 1366x768 and 360x800 in headless Chromium.

## 28. Queue filter and long-line cleanup (1.17.0)

1. Put four short lines in MESSAGES and open COMPOSE. Type `beta` in the `filter lines` box under QUEUE BOARD.

Pass: only rows holding `beta` stay, the meta line ends with `· 1 shown`, row numbers and `×` remove buttons still point at the original lines, and the MESSAGES box still holds all four lines. Type `ALPHA three`: a row appears only when it holds both words (any case). Type `zzz`: the board says `No lines match "zzz".` and the queue count stays four. Press Escape or the native search clear: all rows return and `· N shown` is gone.

2. Paste one line over 1800 characters beside two short lines.

Pass: the meta line says `1 long` and the `drop over 1800` button appears beside the filter. One click leaves the two short lines in MESSAGES, writes `Removed 1 long line.` in the notice and hides the button; the long line is gone from the board, next up and budget.

3. Run `npm run check`.

Pass: the 1.17.0 docs agreement, `filterQueue`, `dropLongMessages`, the panel contract, reduced-motion rules and the no-token checks pass.

Automated `tools/round74-check.js` covers filter matching, the no-match state, Escape clear, the composer staying intact, the drop-long click and the layout at 1920x1080, 1366x768 and 360x800 in headless Chromium (renders in `docs/renders/panel-queue-filter-*.png`).

## 29. Preflight quick fixes and paused ETA (1.18.0)

1. Paste `same line`, `same line`, one line over 1800 characters and `keep me`.

Pass: PREFLIGHT shows `drop duplicates · 1` and `drop long · 1`. Press `drop duplicates · 1`: the composer keeps one `same line`, the button disappears and the long-line button stays. Press `drop long · 1`: the long line is gone, the notice reads `Removed 1 long line.` and the fixes row hides.

2. Check a channel whose slowmode is above the Legit delay in Legit mode.

Pass: PREFLIGHT adds `match slowmode · Ns`. One click raises the Legit delay to that value, the notice names it and the fix button goes away. In Rage mode no slowmode fix appears; 429 waits still apply.

3. Add four lines, keep dry run on and press Start; press Pause while it is STARTING or RUNNING.

Pass: the state reads `PAUSED` and the ETA chip reads `paused · N left · ~X to finish` with the real remaining lines. Stop still works.

4. Run `npm run check` and `node tools/round75-check.js`.

Pass: the 1.18.0 docs agreement, `preflightFixes`, the paused ETA, the panel contract, reduced-motion rules and the no-token checks pass; the browser check clicks both fixes, reads the paused ETA and renders 1920x1080, 1366x768 and 390x844 in `docs/renders/panel-preflight-fixes-*.png`.

## 30. Channel tokens and split long lines (1.19.0)

1. Open COMPOSE, put `123456789012345678` in CHANNEL ID, `223456789012345678` in EXTRA CHANNELS and a valid token. Type `hello {channel} {channelid}` in MESSAGES, set REPEAT to 2 and keep dry run on.

Pass: NEXT UP shows `hello channel 123456789012345678 123456789012345678` (or `#name` after Check channel). Start: the two log rows name channel A and then channel B with the matching `{channel}` and `{channelid}` filled per send. No token appears in the panel text.

2. Paste `keep`, one line over 2000 characters and `end` into MESSAGES.

Pass: the board shows `A message is longer than 2000 characters.` and the queue tools show `split over 2000`. One click leaves every row under 2000 characters, keeps `keep` first and `end` last without losing words, writes `Split 1 long line into 2 messages.` in the notice, clears the board error and hides the button. A fenced block over 2000 is closed and reopened around each piece so both pieces still render as code.

3. Check the UI rules in TIMING.

Pass: night is the default theme, the themes panel has night, rgb and paper; picking rgb makes the shell hue cycle and the swatch strip slide, and `prefers-reduced-motion` stops both. CHECK → `Check update` stays visible and shows the short changelog line.

4. Run `npm run check` and `node tools/round76-check.js`.

Pass: the 1.19.0 docs agreement, `renderTemplate` channel tokens, `splitLongMessages`, `queueBoard().over`, the panel contract and the no-storage/no-network checks pass; the browser check proves the tokens across a rotated dry run, the split click, the RGB animation and renders 1920x1080, 1366x768, 1280x800, 1024x768 and 360x800 in `docs/renders/panel-round76-*.png`.

## 31. Custom template variables (1.20.0)

1. Open COMPOSE. Type `name=ana` and `msg=hi {{name}} from {channel}` in VARIABLES (one per line), `{{msg}} #{n}` in MESSAGES, set CHANNEL ID and one EXTRA CHANNEL, repeat 2 and keep dry run on.

Pass: the meta reads `2 vars · name +1`; NEXT UP reads `hi ana from channel <A> #1`; Start writes logs `... · dry run · hi ana from channel <A> #1` and `... · dry run · hi ana from channel <B> #2`. A reload keeps both variables and messages. Export/import config keeps the same variables.

2. Put `hey {{missing}}` in MESSAGES: NEXT UP keeps `{{missing}}` literal. Put `x=@everyone` in VARIABLES and `hey {{x}}`: NEXT UP neutralises the mass mention. Values can use `{n}`, `{channel}`, spintax or another `{{name}}`; a cycle stays literal after the depth cap.

3. Run `npm run check` and `node tools/round77-check.js`.

Pass: the 1.20.0 docs agreement, `parseVariables`/`normalizeVariables` caps, `renderTemplate` variables and the panel contract pass; the browser check proves preview, dry run, reload persistence, RGB/reduced motion, Check update changelog and renders 1920x1080, 1440x900 and 390x844 in `docs/renders/panel-round77-*.png`.

## 32. Dry-run preview (1.24.0)

1. Open COMPOSE, put `123456789012345678` in CHANNEL ID and `123456789012345678` in EXTRA CHANNELS as a second value if you want the rotation, `name=ana` in VARIABLES, and `hi {{name}} #{n} {a|b} {channel}` plus a second line in MESSAGES.

Pass: under QUEUE BOARD the `DRY-RUN PREVIEW` card shows `hi ana #1 a channel 123456789012345678` (or `a #name` after Check channel) with its length, NEXT UP shows the same text, and `refresh preview` repaints the card.

2. Put `   ` (spaces) on one line and a line with `{{x}}` while VARIABLES has `x=@everyone`. Put `long=` + 200 `x` characters in VARIABLES and a line `{{long}} {{long}} {{long}}` after it.

Pass: the whitespace line and the mention render as `renders empty · skipped at send`, the long line is amber and shows `3801`, the card note names both counts, and `drop empty · N` / `drop over 2000 · N` appear. One click on each removes those lines from MESSAGES, the notice reads `Removed N empty line(s).` / `Removed N rendered long line(s).`, the buttons go away and the card says the remaining texts render clean.

3. Run `npm run check` and `node tools/round78-check.js` (headless Chromium; needs `PLAYWRIGHT_PATH` or a local `playwright`).

Pass: the 1.24.0 docs agreement, `renderPreview` / `rendersEmpty` / `previewFixes`, the panel contract and the no-token check pass; the browser check proves the preview rows, the empty and long flags and drops, reload persistence, RGB/reduced motion and renders 1920x1080, 1440x900 and 390x844 in `docs/renders/panel-round78-*.png`.

## 33. Queue stats (1.24.0)

1. Open COMPOSE and put three lines: `hi {{name}}`, `hi {{name}}`, `{a|b} #{n}` with VARIABLES `name=ana`.
2. Run `npm run check` and `node tools/build.js --check`.

Pass: under the `DRY-RUN PREVIEW` note a line reads `3 lines · 2 unique · 1 repeated · 1 with spintax · 1 with variables · avg N chars · longest M`; the panel contract and the no-token check pass.

## 34. Run estimate line (1.24.0)

1. Open COMPOSE, put two lines and set the repeat to 1; keep the default timing.
2. Run `npm run check` and `node tools/round80-check.js`.

Pass: under the stats line the card reads `about Ns for 2 sends · ends about HH:MM`; the line changes when a line is added; the layout check passes at 1920, 1440 and 390.

## 35. Copy plan (1.24.0)

1. Open COMPOSE, put three lines and set the repeat to 1; the `DRY-RUN PREVIEW` card shows the `copy plan` button next to `refresh preview`.
2. Click it and paste: the clipboard reads the three shown lines (`01  ...`), then the stats line and the run estimate.
3. Run `npm run check` and `node tools/round81-check.js`.

Pass: the 1.24.0 docs agreement, `planText` rows, the panel contract and the no-token check pass; the browser check proves the copied text, the notice `Plan copied.`, the copy following edits, and the layout at 1920, 1440 and 390.

## 36. Simple / Advanced mode and gap range (1.25.0)

1. Open the panel fresh: the header button reads `simple` and the cadence, pace, runway and readiness strips are hidden; the run monitor, the preview and the tabs stay.
2. Click the header button: it reads `advanced`, the strips show, and the content rises in 180 ms. Reload: the panel comes back in Advanced.
3. In TIMING set jitter to 20: the line under the metrics reads `gap 2.9s–4.9s · jitter ±20% · typing 0.5s–1.3s · break 45s every 8`.
4. Run `npm run check` and `node tools/round82-check.js`.

Pass: the 1.25.0 docs agreement, `uiMode` and `gapRange` tests, the panel contract and the no-token check pass; the browser check proves the toggle, the saved mode, the gap line and the layout at 1920, 1440 and 390.

## 37. Dry-run send estimate (1.26.0)

1. Open the panel fresh: the line under the gap range reads `dry-run 1h · rate ~378 sends · cap 30/run · avg gap 3.9s · last at 59m 42s`.
2. In TIMING set LEGIT DELAY to 10: the line reads `dry-run 1h · rate ~218 sends · cap 30/run · avg gap 10.9s · last at 59m 41s`. Set the delay back to 3.
3. Run `npm run check` and `node tools/round83-check.js`.

Pass: the 1.26.0 docs agreement, `dryRun` tests, the panel contract and the no-token check pass; the browser check proves the dry-run line, its change with the timing, the Simple / Advanced toggle and the layout at 1920, 1440 and 390.

## 38. Run mix (1.28.0)

1. Open the panel fresh: under the dry-run line reads `mix · 3 sends · 3 lines · 1× each`.
2. Set REPEAT to until Stop and MAX SENDS to 20: the line reads `mix · 20 sends · 3 lines · 7× · 7× · 6×`. Set them back (repeat 1, max sends 30): `mix · 3 sends · 3 lines · 1× each`.
3. Set MODE to random: the line reads `mix · 30 sends · 3 lines · random pick each send`.
4. Run `npm run check` and `node tools/round84-check.js`.

Pass: the 1.28.0 docs agreement, `runMix` tests, the panel contract and the no-token check pass; the browser check proves the mix line, its change with the composer and timing, the Simple / Advanced toggle and the layout at 1920, 1440 and 390.

## 39. Send timeline (1.28.0)

1. Open the panel fresh: under the run mix line reads `timeline 0:00 3 sends · ends 0:42`.
2. Raise LEGIT DELAY: the minute counts and the end time move with the new gap.
3. Set MAX SENDS to 2: the line reads `timeline 0:00 2 sends · ends ...`.
4. Run `node --test tests/*.test.js` and `node tools/round85-check.js`.

Pass: the timeline line follows the gap and the cap, the Simple / Advanced toggle works, and the line fits the panel at 1920, 1440 and 390.

## 40. Message templates and scheduled start line (1.29.0)

1. Open the panel fresh: under the messages box reads `template none · free text` and the `TEMPLATE` picker shows `no template`.
2. Type two lines, click `save template`, accept the name `greet`: the picker shows `greet · 2` and the line reads `template greet · 2 lines · fills the queue`.
3. Change the messages by hand: the picker goes back to `no template` and the typed lines stay.
4. Pick `greet` again: the messages box fills with the template lines. Click `delete`: the template is gone and the lines stay in the box.
5. Set `start at` to a time later today: a line under the timeline reads `starts at HH:MM (in ...)`; clear it and the line hides.
6. Run `node --test tests/*.test.js` and `node tools/round86-check.js` (with the Playwright path).

Pass: the template helpers, the panel wiring, the live browser check (save, pick, delete, start line, update bar from the release API with the asset URL, layout at 1920, 1440 and 390) and the no-token check pass.


## 41. Repeated lines named (1.30.0)

1. Put `hello world`, `gg`, `hello world`, `gg`, `hello world` in MESSAGES.
2. Read the line under the queue stats.

Pass: it reads `repeats: 3x "hello world" - 2x "gg"` (top four, then `+N more` for the rest). With every line different the line is hidden. Run `node --test tests/round87.test.js`.

## 42. Next send clock (1.31.0)

1. Open the panel with an empty `start at`: under the run monitor a line reads `next send HH:MM` (now plus the start delay, rounded up).
2. Set `start at` to a time later today: the line names that clock. Set it to a time already passed: it rolls to tomorrow.
3. Set a send window that is closed now: the line reads `next send 20:00 (window opens 20:00)` with the window opening time.

Pass: the clock matches the saved start time, the delay and the window. Run `node --test tests/round88.test.js`.

## 43. Queue reading load (1.32.0)

1. Open the panel fresh: under the queue stats the line reads `read ~1.6s - 3 words avg - longest 14 chars`.
2. Clear MESSAGES: the line hides.

Pass: the numbers follow the rendered queue text and the line uses no token and no network. Run `node --test tests/round89.test.js`.

## 44. Rage unlimited (1.33.0)

1. Switch PACE to Rage: the hint reads `no delay - no limits` / `rage - no cap`.
2. Run Rage against a mocked 429: it retries at once (`429 - rage retries at once`) and after a 20-deep streak moves to the next line.
3. Repeat 0 in Rage: no safety cap, no repeat guard, no auto pause, no failed-send stop.

Pass: only Legit keeps the 429 wait, repeat guard, auto pause, failed-send stop and per-run cap. Run `node --test tests/round90.test.js`.

## 45. Pause shortcut (1.34.0)

1. Start a run and press `Alt+Shift+P`: the run pauses, the same as the Pause button.
2. Press `Alt+Shift+P` again: the run resumes.

Pass: the Pause button tooltip and the footer shortcut badge name the chord. Run `node --test tests/round89.test.js`.

## 46. By-channel tally (1.35.0)

1. Run a dry or live pass over two channels so both appear in the receipt.
2. Read the receipt note.

Pass: it carries `by channel: #general N - #other M`, busiest first, and the copied receipt adds a `By channel:` line. Run `node --test tests/round91.test.js`.

## 47. Rage endless and storm meter (1.36.0)

1. Start a Rage run with repeat 0 and one identical line against a mocked API.
2. Watch the run monitor and the log.

Pass: the run stays `RUNNING` past 2,000 sends with no `STOPPED`, no rate-limit notice and no `skipped repeat`; the line reads `storm N msg/s - peak M/s - K in 5s` while the burst is active and for five seconds after; Legit still stops with `Skipped repeats inside 60 s`. Run `node --test tests/round92.test.js`.

## 48. Run pacing summary (1.37.0)

1. Finish a run, then read the receipt note and the copied receipt.
2. Run a Rage burst and compare the total.

Pass: the receipt prints `pacing N msg/s avg - peak M/s - K sent`, the copied receipt adds a `Pacing:` line, the total matches the real POST count and no pacing line appears when the run has no timestamps. Run `node --test tests/round93.test.js`.

## 49. Error breakdown and send stability (1.38.0)

1. Run against a mocked API: one line gets 503 with `Retry-After: 1` then 200, one gets 403, one gets 200.
2. Read the receipt.

Pass: the receipt reads `2 sent - 1 failed` with `errors: 403 x1`; the 503 is retried up to 3 tries; a hung send times out at 15 s and retries; a 401 pauses the run with `Token expired or invalid. Update the token in Advanced, then press Resume.` and Resume retries the same line. Run `node --test tests/round94.test.js`.

## 50. Rate-limit bucket meter (1.39.0)

1. Send a real or mocked 2xx reply with `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset-After`.
2. Read the line under the run monitor: `bucket 4/5 - resets 0.4s`, then `bucket 5/5 - ready`.
3. Trigger a 429: the line reads `bucket empty - resets 5.0s` in red until the reset.

Pass: the meter counts down and hides when there is no data. Run `node --test tests/round95.test.js`.

## 51. Export recent runs as JSON (1.40.0)

1. Keep at least one saved run in RECENT RUNS.
2. Click `export json`: `discord-spammer-runs.json` downloads as a pretty array newest first (`finished_at`, `outcome`, `sent`, `failed`, `mode`).

Pass: the file never holds a token and the card head wraps at 390 px. Run `node --test tests/round96.test.js`.

## 52. Verified update install (1.41.0)

1. With the latest version installed, reload: no update bar appears.
2. With a newer release whose asset carries a digest (or `SHA256SUMS.txt`), click **Install**: the bar shows the short hash and hands the verified script to Tampermonkey.
3. Break the digest on purpose: the install stops, applies nothing and names the reason.

Pass: settings, queue, templates, drafts and history keep their keys after the install; the bar re-checks every 30 minutes and when a stale tab returns. Run `node --test tests/round97.test.js`.

## 53. Template export and import (1.42.0)

1. Save two templates, then click `export templates`: `discord-spammer-templates.json` downloads as `{ "version": 1, "templates": [{ "name", "lines" }] }`.
2. Delete one, click `import templates` and pick the file: the template merges back by name.
3. Import a junk JSON file: nothing breaks and the queue in the box is untouched.

Pass: names deduplicate case-insensitively, junk entries drop, at most 30 templates stay. Run `node --test tests/round98.test.js`.

## 54. Captcha guard (1.43.0)

1. Send against a mocked 400 with `captcha_key` and `captcha_service`.
2. Read the notice, the log and the receipt.

Pass: the run pauses with `Discord asked for a captcha. Solve it in Discord, then press Resume.`, logs `captcha required - run paused until you solve it in Discord`, does not count the line as failed or retry it, and retries the same line on Resume; the receipt breakdown can show `captcha`. Run `node --test tests/round99.test.js`.

## 55. Finish clock (1.44.0)

1. Start a dry run with a few lines and read the ETA: `~2m 10s left - ends 21:04`.
2. Pause it: `paused - 3 left - ~12s to finish - ends 21:05`.
3. Push the ETA across midnight: it reads `ends tomorrow 00:12`.

Pass: zero or junk remaining time prints no clock. Run `node --test tests/round100.test.js`.

## 56. Queue reorder (1.45.0)

1. Put three lines in MESSAGES, one of them a multi-line fenced code block.
2. Click the up arrow on the second row: the notice reads `Line 2 moved up.`, the rows swap in the board, next up, preview and budget, and focus stays on the moved row's arrow.
3. Press the arrow with the keyboard several times: the row keeps moving.

Pass: the first row has no up arrow and the last row has no down arrow, a fenced block moves as one row, and the composer holds the new order after a reload. Run `node --test tests/round101.test.js`.

## 57. Panel layout pass (1.45.0)

1. Open the panel in Simple mode with no token or channel saved. The status card shows `setup: add a token and a channel ID in Compose`; click it and the token field gets focus.
2. Add a token and a channel ID: the hint hides. Switch to Advanced: the `plan details` fold opens and the readiness strip shows.
3. Scroll down to QUEUE BOARD and click a row arrow: the notice reads `Line 2 moved down.` and stays at the bottom of the panel.
4. Open TIMING: fields sit under `pace`, `typing & breaks`, `limits`, `schedule` and `switches`; the time fields are dark boxes, not white native controls.
5. Click `clear queue`: the composer empties and the notice reads `Queue cleared.`
6. Run a dry run: the thin line under the header fills with progress and the status card border turns green. Stop a run: the LOG tab shows a count badge.
7. Open CHECK and run the check: the CHECK tab shows a count badge for the warnings.

Pass: no sideways scroll at 1920, 1440 and 390 px, queue rows stay one line tall, and no page errors. Run `node --test tests/round103.test.js` and `node tools/round103-check.js` (needs Playwright).

## 58. Auto-update from releases (1.46.0)

1. Open the script header: `@updateURL` ends with `releases/latest/download/discord-spammer.meta.js` and `@downloadURL` ends with `releases/latest/download/discord-spammer.user.js`.
2. Open the latest release page: it has `discord-spammer.user.js`, `discord-spammer.meta.js` and `SHA256SUMS.txt`. `sha256sum -c SHA256SUMS.txt` passes.
3. With the latest version installed, reload: no update bar appears.
4. With a newer release, press **Check update**: the bar shows the version, the note, **Install** and **Download**.
5. Press **Install**: the note shows `SHA-256 <12 chars> verified. Tampermonkey opened the update page. Press Update to finish.` and a new tab opens the release `.user.js` URL. Tampermonkey shows its update page. Settings, queue, templates, drafts and history stay.
6. Break the hash or the `@version` on purpose: the install stops, applies nothing and names the reason. No tab opens.
7. Reload within 5 minutes: the bar paints from the cache without a new GitHub request.

Pass: the chunk download handles the non-ASCII text in the script, a missing hash or a digest/sums mismatch stops the install, and the panel never offers a downgrade. Run `node --test tests/round104.test.js` and `node tools/round104-check.js` (needs Playwright).

## 59. Queue edit tools and Discord look (1.47.0)

1. Put `Hello ana` and `hello bob` in MESSAGES. Open `find & replace`, type `hello`: the hint reads `2 hits in 2 lines`. Type `hi` and press Enter: both lines change and the notice reads `Replaced 2 in 2 lines.`.
2. Press `undo`: the two lines come back and the notice reads `Undid replace all.`. Click `clear queue`, then `undo`: the queue comes back.
3. Type in MESSAGES by hand: the `undo` button hides again.
4. Turn on `Aa`: `hello` no longer matches `Hello`, and the hint drops to `1 hit in 1 line`.
5. Add a line with `**bold**`, `*italic*`, `__under__`, `~~gone~~`, `||secret||`, `` `code` `` and a code block. Press `discord look`: the preview shows the styles, the code box and the hidden spoiler. Reload: the look is still on.

Pass: replace keeps fenced blocks whole and refuses a line over 2000 characters; undo lives in this tab only. Run `node --test tests/round105.test.js` and `node tools/round105-check.js` (needs Playwright).

## 60. Start delay, clear queue and preview cache (1.48.0)

1. Put two lines in MESSAGES, turn dry run on, set TIMING `start delay` to 2 seconds and `legit delay` to 1 second, turn typing off. Press Start: the panel shows STARTING, then RUNNING, and both lines finish. Press Pause during the delay: the panel stays PAUSED until Resume.
2. Put two lines in MESSAGES and press `clear queue`. Reload: the box stays empty and the queue board shows no lines. Add lines, remove the last row with ×, reload: the box stays empty.
3. Put a line over 2000 characters in MESSAGES, type a draft name and press `save draft`: the notice reads `A message is longer than 2000 characters.` and no draft is saved.
4. Fill a channel ID and token, write `hi {channel}` and press `check channel`: Next up and the preview show `hi #general` (the name Discord returned), not `channel <id>`.
5. Run a dry run with a few lines: the preview list and the preflight card do not rebuild on each send. Press `refresh preview`: the preview rebuilds with new random spintax picks.

Pass: no page errors, the queue stays empty after a reload, and the start delay run reaches DONE. Run `node --test tests/round106.test.js` and `node tools/round106-check.js` (needs Playwright).

## 61. Safe retries, quiet send and clear errors (1.49.0)

1. Open DevTools > **Network** and run a live send on a test channel. Read the POST body: it has `nonce` (25 chars or fewer) and `enforce_nonce: true`. Run a second line: the nonce is different.
2. Make the first reply fail with a 503 and the retry pass with 200: both POST bodies carry the same nonce and the channel gets one message.
3. Open TIMING and turn on `no pings` and `silent send`. Run a live send: the POST body has `allowed_mentions: { "parse": [] }` and `flags: 4096`. Reload: both switches stay on. Turn them off: the body has neither field.
4. Make a test reply with a 400 body (for example `Invalid Form Body` with `Must be 2000 or fewer in length.`). The log and notice show the real reason from Discord, not only `Discord answered 400.`. The panel makes one POST for that line, not three.
5. Check a channel ID that does not exist: the line reads `Channel not found. Check the channel ID.`
6. If a 429 reply has `global: true` (or `X-RateLimit-Global: true`), the log reads `429 global · wait Ns`, the notice says `Discord global rate limit.`, and the bucket line reads `global limit · resets Ns`.
7. Export the config with an empty queue, then import it: the notice reads `Config imported from <file>.` and the queue stays empty after a reload.

Pass: no page errors, the nonce is the same on a retry and different on the next line, and the quiet switches change the body only when they are on. Run `node --test tests/round107.test.js` and `node tools/round107-check.js` (needs Playwright).

## 62. Review fixes, no link previews and Simple mode (1.50.0)

1. Save a template `greet` with two lines. Pick it, then edit one line by hand (or press an insert token button, load a draft or add a preset). The template line reads `template none · 1 saved`. Reload and press Start in dry run: the edited line sends, not the old template lines.
2. Put three lines in MESSAGES, pick SHUFFLE and look at Next up: it shows the first line of the shuffled queue. Start a dry run and press Pause: Next up shows the real next line and pass. With EXTRA CHANNELS filled, `{channel}` in Next up names the channel the next send lands on.
3. Put a line over 2000 characters in MESSAGES: the readiness queue step reads `invalid`, not ready.
4. Finish a run and look at RECENT RUNS and the receipt `Finished:` line: both use your local time.
5. Live run on a test channel with a slow channel check: press Pause while the panel says STARTING. It stays PAUSED and sends nothing until Resume. Press Stop during the check: the run stops.
6. Start a live run, then change the channel ID or turn dry run on while it runs. The receipt still names the original channel and `live send`.
7. Rage with `repeat 50` and 50 lines: the queue has 2500 lines, not 2000.
8. With a scheduled run (SCHEDULED state), press Clear saved: the run stops. Pace buttons do nothing while scheduled.
9. Open the panel on `ptb.discord.com` or `canary.discord.com`: the channel check and sends go to that host's `/api/v9`, not `discord.com`.
10. In Tampermonkey, check the token: it lives in the userscript storage, and `localStorage.getItem('ds.api.v1')` has no token. An old record with a token moves on load and is rewritten without it. Log in to another Discord account: the panel says `Another token was seen. Press Detect again to use it.`; Detect again switches to the new token.
11. Type a template name in the `template name` field and press Enter: the template saves with no browser prompt. Press Install on an update: the release page opens in a background tab.
12. Turn on `no link previews` and send a link: the POST body has `flags: 4`. With `silent send` on too, `flags: 4100`.
13. Rotate over two channels with different rate headers: the bucket line follows the channel of the next send. A 429 with `Retry-After` as an HTTP-date waits until that date.
14. In Simple mode, TIMING hides `typing & breaks`, `limits` and `schedule` and shows the note. Switch to Advanced: the groups show and the note hides.

Pass: no page errors, edited lines stay after reload, Pause during the check holds, the receipt matches the frozen run, and the token never appears in `ds.api.v1`. Run `node --test tests/round108.test.js` and `node tools/round108-check.js` (needs Playwright).

## 63. Target and account checks, reply and TTS (1.51.0)

1. Paste a valid token and press **Check token**. The line under the token row reads `Account @yourname · ID 123...`. The notice says `Token belongs to @yourname.` and the log says `Token account checked: @yourname.` Press it with a bad token: the line says `Token expired or invalid.` in red. The token never shows in the line, the notice or the log.
2. Put a forum channel ID in **Channel ID** and press **Check channel**. The line says `Forum channel. Use a thread ID in the forum.` and the channel step in readiness says `blocked`. Press Start: the run does not start and the notice names the reason. Try a voice channel ID: `Voice channel cannot take messages. Use a text channel.` Try a thread ID: it passes and the ready line says `public thread`.
3. Fill **EXTRA CHANNELS** with one good channel and one voice channel. Press **Check channel**: the check covers every channel and blocks the voice one with its label. Remove the bad one: the notice says `Channel checked: #name + 1 more.`
4. Check an NSFW text channel: the ready line says `NSFW channel.` Open CHECK: the Send channel row names the channel type, the NSFW flag and the blocked state. The Token account row shows the account name.
5. Open Advanced and the `reply & tts` group. Put a message ID in **reply to message** and turn on **TTS**. Send one live message to a test channel: the POST body has `message_reference: { message_id, channel_id, fail_if_not_exists: false }` and `tts: true`. The reply shows under the original message.
6. Turn on **no pings** with the reply on: the POST body has `allowed_mentions.replied_user: false`, so the author gets no ping.
7. Keep the reply ID and add an extra channel. Press Start: the notice says `Reply to message needs one channel. Clear extra channels or the reply ID.` Put `abc` in the reply field: the notice says `Reply message ID must be 15 to 22 digits.`
8. Live Legit run on a test channel. When a reply carries `X-RateLimit-Remaining: 0` and `X-RateLimit-Reset-After: 2.5`, the next send waits about 2.6 s before the request. The log says `bucket empty · wait 2s` and the notice says `Rate bucket empty. Waiting 2 seconds before the next send.` Rage does not wait.

Pass: no page errors, blocked channels never send, the account line never shows the token, the reply and TTS body matches the switches, and the bucket wait holds before the next send. Run `node --test tests/round109.test.js` and `node tools/round109-check.js` (needs Playwright).

## 64. Server channels, forum threads and announcement publish (1.52.0)

1. Paste a valid token and a server channel ID. Press **Check channel**, then **List channels**. A picker appears under the channel ID field with the text channels, announcement channels, forums and media channels of that server. Pick one: the channel ID fills and Check channel runs. The notice says `Channel list loaded: N channels. Pick one.` and then `Channel checked: #name.`
2. Put a forum channel ID in **Channel ID** and press **Check channel**. The notice says `Forum channel. Use a thread ID in the forum.` and a `new forum thread` box shows under the line. Put two lines in MESSAGES. Press **create thread** with no tag on a forum that needs a tag: the notice says `This forum needs a tag. Pick one.` Pick a tag, type a thread name and press **create thread**. The new thread opens in Discord with the first line as its starter message. The channel ID changes to the new thread ID, the first line leaves the queue, the notice says `Thread created: #name. First line sent as starter.` and the log says `Thread created in #forum: #name (ID).` Press **undo** to get the first line back if needed.
3. Clear MESSAGES and press **create thread** on a forum: the notice says `Add a message first. The first line starts the thread.` No request is made. Try a media channel: the same thread box shows.
4. Put an announcement channel ID in **Channel ID**, press **Check channel** and turn on **publish announcement** in TIMING. Send one live message. The message shows in the announcement channel and is published to the servers that follow it. The log says `#news · published · text`. On a normal text channel with the switch on, no crosspost request is made.
5. Make the crosspost fail (for example, use a channel where you cannot publish): the log says `#news · publish failed: ...` and the send still counts as sent.
6. Open CHECK: the Safety mode row says `Publish announcement is on.` while the switch is on.

Pass: no page errors, the picker fills the channel ID, a forum thread starts from the first line and leaves the queue, and an announcement message is published without failing the send. Run `node --test tests/round110.test.js` and `node tools/round110-check.js` (needs Playwright).

## 65. Delete sent messages, delete after send and clearer errors (1.53.0)

1. Run a live send with two lines on a test channel. When the run ends, the receipt shows a `delete sent · 2` button. Press it: the two messages leave the channel, the log says `#general · deleted · text` for each, the notice says `Deleted 2 sent messages.` and the button hides.
2. Run a live send with one line, then delete that message by hand in Discord before pressing `delete sent · 1`. The panel logs `#general · already deleted · text` and the notice says `1 already gone.`
3. Make the delete fail (for example, use a channel where the token cannot delete): the log says `#general · delete failed: ...`, the notice says `1 failed.` and the button reads `retry delete · 1`. Fix the cause and press it again: the message leaves and the button hides.
4. Open TIMING and put `2` in `DELETE AFTER`. Send one live message: it shows in the channel, then leaves about 2 seconds later. The log says `#general · deleted · text`. The receipt note says `delete after 2s` and the receipt text has `Delete after: 2 s`.
5. With `DELETE AFTER` on, make the delete fail: the log says `#general · delete failed: ...` and the send still counts as sent. The receipt shows `delete sent · 1` so it can be retried.
6. Make a send reply with HTTP 400 and `{ "code": 50083, "message": "Thread is archived" }`: the log and notice say `Thread is archived. Send to an open thread.` Make a reply with HTTP 404 and `{ "code": 10008 }`: the log says `Message not found. It may be deleted.`
7. Press `Check channel` on a server channel, then `List channels`. Type `news` in `filter channels`: the picker shows only matching channels and the hint reads `1 of N channels`. Clear the filter: every channel shows again. Pick one: the picker hides and the channel ID fills.
8. Check a forum channel. The `new forum thread` box shows an `ARCHIVE AFTER` select. Pick `1 day`, add a tag and a thread name, and press `create thread`. The thread create body has `auto_archive_duration: 1440`.
9. Open CHECK: the Safety mode row says `Delete after send is on (2 s).` while `DELETE AFTER` is on.

Pass: no page errors, delete sent removes the run messages, delete after removes each message after the delay, a failed delete warns without failing the send, and the filter and archive select work. Run `node --test tests/round111.test.js` and `node tools/round111-check.js` (needs Playwright).

## 66. File attachments (1.54.0)

1. Open COMPOSE and pick one small file in `ATTACHMENTS`. The list shows the file name and size, the hint reads `1 file · N B of 25 MiB` and the `clear files` button shows.
2. Pick a second file: the list shows both. Press the `×` on one file: it leaves the list and the notice says `Removed <name>.` Press `clear files`: the list empties and the notice says `Attachments cleared.`
3. Pick 11 files: the notice says `Attach up to 10 files.` and the list does not change. Pick a file over 20 MiB: the notice says `A file is over 20 MiB.`
4. Keep one file in the list and run a live send on a test channel. The message shows the text and the file. In DevTools > Network the POST has `Content-Type: multipart/form-data; boundary=...`, a `payload_json` part with the message fields and a `files[0]` part with the file name. The token is in the Authorization header, not in the body.
5. Turn on `no pings`, `silent send`, `no link previews`, a reply ID and TTS with a file: the `payload_json` part carries the same fields as a plain send (`allowed_mentions`, `flags`, `message_reference`, `tts`, `nonce`, `enforce_nonce`).
6. Check a forum channel and create a thread with a file in the list: the thread create request is multipart, `payload_json` has `name`, `message`, `applied_tags` and `auto_archive_duration`, and `files[0]` has the file.
7. Look at the preflight card with a file in the list: it says `sends 1 attachment`. Finish a live run: the receipt text has `Attachments: 1 file` and the receipt note says `1 file`.
8. Reload the page: the attachment list is empty. The file list is never saved in `ds.api.v1` or `ds.config.v1`.

Pass: no page errors, the file list adds and removes files, a bad list is refused, a live send with a file uses multipart with `payload_json` and `files[0]`, and the token never enters the body. Run `node --test tests/round112.test.js` and `node tools/round112-check.js` (needs Playwright).

## 67. Polls, reactions and attachment UX (1.55.0)

1. Open COMPOSE and open the `POLL` fold. Fill `QUESTION` with `Best color?` and `ANSWERS` with two lines `green` and `blue`. The fold hint reads `poll on · 2 answers · 24 h` and the preflight adds `sends a poll with 2 answers`.
2. Run a live send on a test channel. The message shows a poll with the question and two answers. In DevTools > Network the POST body has `poll.question.text`, `poll.answers[0].poll_media.text`, `poll.duration: 24`, `poll.allow_multiselect: false` and `poll.layout_type: 1`.
3. Keep a file in `ATTACHMENTS` with the poll on: the POST is multipart and the `payload_json` part carries the same `poll` object.
4. Clear the question but keep two answers: the fold hint reads `Add a poll question.` and Start stops with that notice. Add 11 answers: the hint reads `Use up to 10 answers.` Add an answer over 55 chars: the hint reads `An answer is over 55 characters.`
5. Check a forum channel with a poll on and press `create thread`: the notice says `Polls are not supported in forum starters.` and no request is made.
6. Open TIMING in Advanced and type `🔥` in `REACT WITH`. Run a live send: the message gets a 🔥 reaction from you and the log says `#general · reacted 🔥 · text`. Type `nope` and run again: the log says `#general · reaction failed: Unknown emoji. Check the emoji name.` and the send still counts as sent.
7. Drag a file from Explorer onto the panel: the attachment box highlights and the file joins the list. Copy an image and press Ctrl+V while the panel has focus: the image joins the list. Text paste in the message box still pastes text.
8. Add a PNG and a TXT file: the PNG shows a small thumbnail and the TXT shows a `TXT` badge. Remove or clear the files: the thumbnails leave the list.
9. Finish a live run with a poll: the receipt text has `Poll: 2 answers` and the receipt note says `poll 2 answers`.

Pass: no page errors, a poll sends in JSON and multipart, a bad poll stops Start, a forum starter blocks a poll, a reaction is added after send and a failure only warns, and drag, paste and thumbnails work. Run `node --test tests/round113.test.js` and `node tools/round113-check.js` (needs Playwright).

## 68. Webhook mode (1.56.0)

1. Open COMPOSE and look at the API box. Press `WEBHOOK` in the `SEND WITH` switch. The title reads `SEND BY WEBHOOK`, the token fields hide and the webhook fields show. Press `TOKEN`: the token fields come back.
2. Paste a webhook URL from a test server channel into `WEBHOOK URL` and press `Check webhook`. The line reads `Webhook "name" · channel 123 · ready` and the notice says `Webhook checked: "name" · channel 123.` Paste a bad URL: the line reads `Webhook URL is not valid.` and Start stops with that notice.
3. Put two lines in MESSAGES, turn off dry run and press Start. The message shows in the webhook channel. In DevTools > Network the POST goes to `/api/v9/webhooks/{id}/{token}?wait=true`, has no Authorization header, and the JSON body has `content`. The log says `webhook "name" · sent · text` and the receipt names the webhook.
4. Fill `USERNAME` with `News bot` and `AVATAR URL` with a picture URL. Send one message: the body has `username` and `avatar_url`, and the message shows that name and avatar.
5. Keep a file in ATTACHMENTS and a poll on. Send one message: the POST is multipart with `payload_json` and `files[0]`, and the payload has `poll`. No Authorization header is sent.
6. Finish a live webhook run and press `delete sent · N`. The messages leave the channel and the log says `webhook "name" · deleted · text`. Turn on `DELETE AFTER` with `2`: the message leaves about 2 seconds later. A 404 with code `10008` logs `already deleted`.
7. Put a reply ID, a reaction or `publish announcement` on in webhook mode and press Start: the notice says `Reply to message works with token mode only.`, `Reactions work with token mode only.` or `Publish works with token mode only.` No request is made.
8. Open CHECK: the API access row says `webhook saved`, the Token account row says `not used` and the Send channel row names the webhook. Switch back to `TOKEN`: the token fields and the token checks work as before.
9. In Tampermonkey, check the webhook URL: it lives in the userscript storage (`ds.webhook.v1`), and `localStorage.getItem('ds.api.v1')` has no webhook URL. The log, the receipt and the doctor never show the URL.

Pass: no page errors, the mode switch shows the right fields, a webhook send works with JSON and multipart, delete sent and delete after use the webhook delete endpoint, token-only features are blocked with a clear notice, and the webhook URL never appears in `ds.api.v1`, the log or the receipt. Run `node --test tests/round114.test.js` and `node tools/round114-check.js` (needs Playwright).

## 69. Rich embeds (1.57.0)

1. Open COMPOSE and find the `EMBED` fold under `POLL`. The hint reads `optional · rich card with title and text`. Open it and fill `TITLE` with `News`, `TEXT` with two lines, `COLOR` with `#63d69b`, `AUTHOR` with `ezur` and `FOOTER` with `daily note`. The hint reads `embed on · News · #63d69b` and the preview shows the color bar, title, text, author and footer.
2. Put a bad color like `#12345` in `COLOR`: the hint says `Use a hex color like #63d69b.` and Start stops with that notice. Put a bad link like `ftp://example.com` in `LINK`: the hint says `Embed URL must start with http:// or https://.` and Start stops with that notice.
3. Put `attachment://pic.png` in `IMAGE` with no file attached: the hint says `Embed image needs an attached file named pic.png.` Attach `pic.png`: the error goes away and the preview shows the card.
4. Turn off dry run and press Start with a token. In DevTools > Network the POST body has `embeds: [{ title, description, color, footer, image, thumbnail, author }]`. The message shows the card. The preflight says `sends an embed` and the receipt text has `Embed: News` and the note says `embed`.
5. Switch to `WEBHOOK` and send one message with the embed on. The webhook body has `embeds` and no Authorization header. With a file attached the POST is multipart and `payload_json` has `embeds`.
6. On a forum or media channel with the embed on, press `create thread`: the starter message carries the same embed. A poll still blocks the forum starter.
7. Press `clear embed`: every embed field empties, the hint goes back to `optional · rich card with title and text`, the preview hides and the notice says `Embed cleared.`
8. Reload the page: the embed fields come back from the saved config and the fold opens by itself.

Pass: no page errors, the preview shows the card, a bad embed stops Start with a clear notice, token sends, webhook sends and forum starters carry the embed, and `clear embed` empties every field. Run `node --test tests/round115.test.js` and `node tools/round115-check.js` (needs Playwright).

## 70. Embed fields, time and webhook forum posts (1.58.0)

1. Open COMPOSE and open the `EMBED` fold. Fill `TITLE` with `Status` and press `add field`. Type `Ping` in the name and `12 ms` in the value, turn on `inline`, then press `add field` again and fill `Note` / `all good`. The hint reads `2 of 25 fields` and the preview shows `Ping: 12 ms` and `Note: all good`.
2. Press the `×` button on the second row: the row leaves, the hint reads `1 of 25 fields` and the preview drops the line. Add a row with a name and no value: the hint says `Embed field 2 needs a value.` and Start stops with that notice.
3. Turn on `add time`: the hint adds `· time` and the preview footer line adds `time on`. Turn off dry run and press Start with a token. In DevTools > Network the POST body has `embeds: [{ title, fields: [{ name, value, inline }], timestamp }]`. The message shows the fields and the time beside the footer.
4. Switch to `WEBHOOK`. Fill `THREAD NAME` with `News post` and `TAG IDS` with one or two tag IDs from the forum channel. The preflight says `starts a forum post: News post` and `applies N tag(s)`. Send one message: the webhook body has `thread_name` and `applied_tags`, and a new post shows in the forum with those tags.
5. Put a tag ID in `TAG IDS` with `THREAD NAME` empty: Start stops with `Tag IDs need a thread name.` Put a bad tag ID: Start stops with `Tag IDs must be 15 to 22 digits.` Put a webhook URL with `thread_id` in the query and a thread name: Start stops with `Use a thread ID in the URL or a thread name, not both.`
6. Press `clear embed`: every embed field empties, the field rows leave, `add time` turns off, the preview hides and the notice says `Embed cleared.`
7. Reload the page: the embed fields, the time switch, the thread name and the tag IDs come back from storage and the fold opens by itself.

Pass: no page errors, field rows add and remove, the preview shows the fields and time, a bad field stops Start, token sends carry `fields` and `timestamp`, webhook forum posts carry `thread_name` and `applied_tags`, bad tag setups stop Start, and `clear embed` empties every field. Run `node --test tests/round116.test.js` and `node tools/round116-check.js` (needs Playwright).

## 71. Embed author link and icons (1.59.0)

1. Open COMPOSE and open the `EMBED` fold. Fill `TITLE` with `News`, `AUTHOR` with `ezur`, `AUTHOR URL` with `https://example.com/me`, `AUTHOR ICON` with `https://example.com/me.png`, `FOOTER` with `daily note` and `FOOTER ICON` with `https://example.com/foot.png`. The hint adds `· icons` and the preview footer shows both small icons beside the author name and footer text.
2. Put `ftp://example.com/me` in `AUTHOR URL`: Start stops with `Embed author URL must start with http:// or https://.` Put `ftp://example.com/me.png` in `AUTHOR ICON`: Start stops with `Embed author icon must start with http://, https:// or attachment://.` Put `ftp://example.com/foot.png` in `FOOTER ICON`: Start stops with `Embed footer icon must start with http://, https:// or attachment://.`
3. Clear `AUTHOR` and keep `AUTHOR URL`: Start stops with `Add an embed author name first.` Clear `FOOTER` and keep `FOOTER ICON`: Start stops with `Add an embed footer text first.` Put `attachment://me.png` in `AUTHOR ICON` with no file named `me.png`: Start stops with `Embed author icon needs an attached file named me.png.`
4. Turn off dry run and press Start with a token. In DevTools > Network the POST body has `embeds: [{ author: { name, url, icon_url }, footer: { text, icon_url } }]`. The message shows the author name as a link and both icons.
5. Press `clear embed`: every embed field empties, including the author link and both icons, the preview hides and the notice says `Embed cleared.`
6. Reload the page: the author link and both icons come back from storage and the fold opens by itself.

Pass: no page errors, the preview shows the icons, bad author URLs and icons stop Start with a clear notice, token sends carry `author.url`, `author.icon_url` and `footer.icon_url`, and `clear embed` empties every field. Run `node --test tests/round117.test.js` and `node tools/round117-check.js` (needs Playwright).

## 72. Attachment alt text and link buttons (1.60.0)

1. Open COMPOSE and attach a small image. Under the file name type `A small cat` in the `alt text` box. The preflight adds `1 alt text`. Turn off dry run and press Start with a token. In DevTools > Network the multipart `payload_json` has `attachments: [{ id: 0, filename, description: "A small cat" }]`.
2. Open the `BUTTONS` fold under `EMBED`. Press `add button`, type `Open site` in the label and `https://example.com` in the URL. The hint reads `buttons on · 1 button` and a chip preview shows `Open site`. Add a second button: the hint reads `buttons on · 2 buttons` and the count reads `2 of 5 buttons`.
3. Press the `×` button on the second row: the row leaves and the hint reads `buttons on · 1 button`. Add a row with a label and no URL: the hint says `Button 2 needs a URL.` and Start stops with that notice. Put `ftp://example.com` in a URL: Start stops with `Button 1 URL must start with http:// or https://.`
4. Press Start with a token. In DevTools > Network the POST body has `components: [{ type: 1, components: [{ type: 2, style: 5, label, url }] }]`. The message shows the link button under the text.
5. Switch to `WEBHOOK` and send one message with the button. The webhook URL has `with_components=true` and the body has the same `components` array. The message shows the link button.
6. Press `clear buttons`: the rows leave, the preview hides and the notice says `Buttons cleared.` Reload the page: the button rows come back from storage and the fold opens by itself.

Pass: no page errors, alt text rides in `attachments`, link buttons ride in `components`, webhook sends add `with_components=true`, bad rows stop Start with a clear notice, and `clear buttons` empties the list. Run `node --test tests/round118.test.js` and `node tools/round118-check.js` (needs Playwright).

## 73. Attachment spoilers, sticker IDs and format bar (1.61.0)

1. Open COMPOSE and attach a small image. Turn on the `spoiler` checkbox under the file name. The attachment hint adds `1 spoiler` and the preflight adds `marks 1 file as spoiler`. Turn off dry run and press Start with a token. In DevTools > Network the multipart `files[0]` name starts with `SPOILER_`, and the message shows the image blurred until clicked.
2. Fill `STICKERS` with one sticker ID (15 to 22 digits). The preflight adds `sends 1 sticker`. Press Start with a token: the POST body has `sticker_ids: ["..."]` and the sticker shows in the message. Put `abc` in `STICKERS`: Start stops with `Sticker IDs must be 15 to 22 digits.` Put four IDs: Start stops with `Use up to 3 sticker IDs.`
3. Switch to `WEBHOOK` with a sticker ID still in `STICKERS`: Start stops with `Stickers need token mode.`
4. Select a word in the message box and press `B`: the word is wrapped in `**`. Try `I`, `</>`, `||`, `>` and `link`: each wraps the selection or drops a selected placeholder. Ctrl+B and Ctrl+I do bold and italic too.
5. Reload the page: the sticker IDs come back from storage. Files and spoiler switches stay in memory only.

Pass: no page errors, spoiler files upload with the `SPOILER_` prefix, stickers ride in `sticker_ids`, webhook mode blocks stickers, bad sticker IDs stop Start, and the format buttons wrap the selected text. Run `node --test tests/round119.test.js` and `node tools/round119-check.js` (needs Playwright).

## 74. Shared client theme, message forward and webhook tag picker (1.62.0)

1. Open COMPOSE and open the `THEME` fold under `BUTTONS`. Fill `COLORS` with `#5865F2, #7258F2`, `ANGLE` with `90`, `BASE MIX` with `58` and `BASE THEME` with `dark`. The hint reads `theme on · 2 colors · angle 90° · mix 58 · dark` and the preview shows a blue-purple gradient.
2. Put `nope` in `COLORS`: the hint says `Theme color 1 must be a hex color.` and Start stops with that notice. Put six colors: the hint says `Use up to 5 theme colors.` Put `400` in `ANGLE`: the hint says `Theme angle must be 0 to 360.`
3. Turn off dry run and press Start with a token. In DevTools > Network the POST body has `shared_client_theme: { colors, gradient_angle, base_mix, base_theme }`. The message shows the shared theme. The preflight says `shares a theme with 2 colors` and the receipt text has `Theme: 2 colors` and the note says `theme`.
4. Switch to `WEBHOOK` with a theme on: Start stops with `Themes need token mode.` On a forum or media channel with a theme on, press `create thread`: the notice says `Themes are not supported in forum starters.`
5. Press `clear theme`: every theme field empties, the preview hides and the notice says `Theme cleared.` Reload the page: the theme fields come back from storage and the fold opens by itself.
6. In token mode, open `FORWARD A MESSAGE` in the API box. Fill `MESSAGE ID` with a message ID from another channel and `FROM CHANNEL ID` with that channel ID. Press `forward message`: the message is forwarded to the target channel and the notice says `Forwarded message <id>.` In DevTools > Network the POST body has only `message_reference: { type: 1, message_id, channel_id }`.
7. Leave `FROM CHANNEL ID` empty and press `forward message`: the body uses the target channel ID. Put `abc` in `MESSAGE ID`: the notice says `Forward message ID must be 15 to 22 digits.` Put `abc` in `FROM CHANNEL ID`: the notice says `From channel ID must be 15 to 22 digits.`
8. Switch to `WEBHOOK` with a forum webhook URL and a saved token. Press `load tags`: the forum tags show as chips under `TAG IDS`. Click a chip: its ID joins `TAG IDS` and the chip lights up. Click it again: the ID leaves. Add five tags and click a sixth: the notice says `Use up to 5 tag IDs.`
9. Clear the token and press `load tags`: the note says `Add a token in token mode to load tags.` Use a webhook in a text channel: the note says `This webhook is not in a forum or media channel.`

Pass: no page errors, the theme preview shows the gradient, a bad theme stops Start, token sends carry `shared_client_theme`, webhook mode and forum starters block themes, the forward tool sends only a message reference, and the webhook tag picker loads and toggles tags. Run `node --test tests/round120.test.js` and `node tools/round120-check.js` (needs Playwright).

## 75. Pin after send, edit message and is_spoiler metadata (1.63.0)

1. Open COMPOSE and set a token and channel. Add a PNG in ATTACHMENTS, fill its alt text with "A small cat" and tick its spoiler box. Open TIMING in Advanced and turn on `pin message`. The preflight says `pins each message` and `marks 1 file as spoiler`.
2. Turn off dry run and press Start with one message. In DevTools > Network the POST body has `attachments: [{ id: 0, filename: "SPOILER_pic.png", description: "A small cat", is_spoiler: true }]`. The file part is named `SPOILER_pic.png`. A `PUT /channels/<channel>/messages/pins/<message>` request follows with the sent message ID.
3. The log says `pinned`. Copy the receipt: it has `Pinned: 1 message` and the receipt note says `pinned 1`.
4. Remove the Pin Messages permission from the test role and run again. The send still counts as sent, the log says `pin failed: Missing permission in that channel.`, and the receipt has no pinned count.
5. Switch to WEBHOOK with `pin message` still on: Start stops with `Pin needs token mode.` and sends no request.
6. Back in token mode, open `EDIT A MESSAGE` in the API box. Fill `MESSAGE ID` with a message ID you sent and `NEW TEXT` with `new text`. The hint says `edits message <id> · 8 chars`. Press `edit message`: the message text changes, the notice says `Edited message <id>.` and the log says `edited message <id> · new text`. In DevTools > Network the PATCH body is `{ "content": "new text" }`.
7. Turn on `no pings` in TIMING and edit again: the PATCH body is `{ "content": "...", "allowed_mentions": { "parse": [] } }`.
8. Put `abc` in `MESSAGE ID`: the notice says `Edit message ID must be 15 to 22 digits.` Empty the text: `Add the new message text.` Put 2001 characters: `New message text is over 2000 characters.` No request goes out for these.
9. Press `clear api` in token mode: the edit fields empty and the hint says `optional · change one sent message`. Reload the page: the `pin message` switch comes back, and the edit fields stay empty.

Pass: no page errors, upload metadata carries `is_spoiler: true` next to the legacy prefix, a pin follows each live token send with the current route, a pin failure only warns, webhook mode blocks pin, the edit tool sends a PATCH with optional `allowed_mentions`, and the edit fields stay in memory only. Run `node --test tests/round121.test.js` and `node tools/round121-check.js` (needs Playwright).

## 76. Pins manager, webhook edit and use last sent (1.64.0)

1. Open COMPOSE and set a token and channel. Open `PINS` in the API box. Fill `MESSAGE ID` with a message ID from the channel: the hint says `message <id> ready to pin or unpin`. Press `pin message`: in DevTools > Network the request is `PUT /channels/<channel>/messages/pins/<message>` with the token. The notice says `Pinned message <id>.` and the log says `pinned message <id>`.
2. Press `load pins`: in DevTools > Network the request is `GET /channels/<channel>/messages/pins?limit=50`. The note says `2 pins loaded.` and each pin shows an author, a short text, the message ID, the pinned date and an `unpin` button.
3. Press `unpin` on one row: the request is `DELETE /channels/<channel>/messages/pins/<message>`, the row leaves the list and the notice says `Unpinned message <id>.` Put another pinned ID in `MESSAGE ID` and press `unpin message`: it also unpins and the list note says `No pins in this channel.` when the list is empty. Press `load pins` on an empty channel: the note and notice say `No pins in this channel.`
4. Put `abc` in `MESSAGE ID` and press `pin message`: the notice says `Pin message ID must be 15 to 22 digits.` Press `unpin message`: `Unpin message ID must be 15 to 22 digits.` No request goes out. Clear the token and press `load pins`: the note says `Add a token in token mode to load pins.`
5. Switch to `WEBHOOK` with a saved webhook URL. The `EDIT A MESSAGE` fold is visible and shows `THREAD ID`. In token mode `THREAD ID` is hidden. Fill `MESSAGE ID` with a webhook message ID, `THREAD ID` with a thread ID and `NEW TEXT` with `new text`: the hint says `edits webhook message <id> · 8 chars`. Press `edit message`: the message changes and in DevTools > Network the request is `PATCH /webhooks/<id>/<token>/messages/<message>?thread_id=<thread>` with body `{ "content": "new text" }` and no Authorization header. The notice says `Edited message <id>.`
6. Turn on `no pings` in TIMING and edit again: the body is `{ "content": "...", "allowed_mentions": { "parse": [] } }`.
7. Put `abc` in `THREAD ID`: the notice says `Thread ID must be 15 to 22 digits.` Put `abc` in `MESSAGE ID`: `Edit message ID must be 15 to 22 digits.` Empty the text: `Add the new message text.` Clear the webhook URL: `Add a webhook URL first.` No request goes out for these.
8. Back in token mode, send one live message. Open `EDIT A MESSAGE` and press `use last sent`: `MESSAGE ID` fills with the last sent message ID and the notice says `Last sent message ID filled.` Before any send the notice says `Send a message first.`
9. Reload the page: the edit and pin fields stay empty and the webhook mode comes back if it was saved. Press `Clear saved`: the pin field, edit fields and pin note reset, and the note says `Load the pins with a saved token.`

Pass: no page errors, the pins manager pins, lists and unpins with the current route, webhook edit patches with the webhook token and optional thread ID, `no pings` adds `allowed_mentions`, `use last sent` fills the last message ID, and the fields stay in memory only. Run `node --test tests/round122.test.js` and `node tools/round122-check.js` (needs Playwright).

## 77. Server sticker picker, recent messages picker and delete message (1.65.0)

1. Open COMPOSE with a token and a server channel. Under STICKERS press `load stickers`: in DevTools > Network the panel reads the channel and then `GET /guilds/<server>/stickers`. The server stickers show as chips and the note says `N stickers loaded · 0 picked`. The notice says `Loaded N stickers.`
2. Click one chip: its ID joins `STICKERS`, the chip lights up, the note says `1 picked` and the notice says `Sticker added.` Click it again: the ID leaves and the notice says `Sticker removed.` Add three chips and click a fourth: the notice says `Use up to 3 sticker IDs.` The value stays at three IDs.
3. Clear the token and press `load stickers`: the note says `Add a token in token mode to load stickers.` Use a direct message channel: `This channel is not in a server.` A server with no stickers says `This server has no stickers.`
4. In the API box open `RECENT MESSAGES` and press `load recent`: in DevTools > Network the request is `GET /channels/<channel>/messages?limit=10` with the token. The last messages show as rows with author, short text, ID, time and `edit`, `reply` and `delete` buttons. The note says `10 messages loaded.` and the notice says `Loaded 10 messages.`
5. Press `edit` on a row: `MESSAGE ID` in `EDIT A MESSAGE` fills with that ID, the fold opens and the notice says `Edit target filled.`
6. Press `reply` on a row: `REPLY TO MESSAGE ID` in TIMING fills with that ID and the notice says `Reply target filled in TIMING.`
7. Press `delete` on a row once: the button changes to `sure?`, the notice says `Press delete again to remove message <id>.` and no request goes out. Do nothing for 4 seconds: the button returns to `delete.` Press it twice inside 4 seconds: in DevTools > Network the request is `DELETE /channels/<channel>/messages/<id>` with the token. The row leaves the list, the notice says `Deleted message <id>.` and the log says `deleted message <id>.`
8. Delete the last row or load a channel with no messages: the note and notice say `No recent messages.`
9. Reload the page: the sticker chips and recent rows are gone and both notes are back to their first text. Press `Clear saved`: both notes reset, and pressing `load stickers` or `load recent` says to add a token in token mode.

Pass: no page errors, the sticker picker loads server stickers and toggles up to 3 IDs, the recent list loads and fills the edit or reply ID, delete needs a second press and removes the row, and the lists stay in memory only. Run `node --test tests/round123.test.js` and `node tools/round123-check.js` (needs Playwright).
## 78. Thread from message, active threads and join thread (1.66.0)

1. Open COMPOSE with a token and a server text channel. In the API box open `THREADS` and press `start thread` with empty fields: the notice says `Thread message ID must be 15 to 22 digits.` Type `abc` in `MESSAGE ID`: the fold hint says `message ID must be 15 to 22 digits`. Type a real message ID: the hint says `add a thread name`. Press `start thread`: `Add a thread name.`
2. Type `Guide Talk` in `THREAD NAME` and pick `1 day` in `ARCHIVE AFTER`: the hint says `starts a thread on message <id>`. Press `start thread`: in DevTools > Network the request is `POST /channels/<channel>/messages/<message>/threads` with the token and body `{ name, auto_archive_duration: 1440 }`. The notice says `Started thread #Guide Talk. It is the target channel.`, `CHANNEL ID` now holds the new thread ID, the fields clear and the log says `#<channel> · started thread <id> · Guide Talk`.
3. Use a forum or media channel and press `start thread`: the notice says `Thread from message works in a text or announcement channel.` No request goes out.
4. Point back at the server text channel and press `load threads`: in DevTools > Network the panel reads the channel and then `GET /guilds/<server>/threads/active`. The active threads show as rows with `#name`, `ID <id> · in <parent>`, `N messages`, `use` and `join` (or a disabled `joined` label when you are already in the thread). The note says `N threads loaded.` and the notice says `Loaded N threads.`
5. Press `use` on a row: `CHANNEL ID` takes that thread ID, the notice says `Thread #<name> is the target.` and the log says `Target set to thread #<name> (<id>).`
6. Press `join` on a row without `joined`: in DevTools > Network the request is `PUT /channels/<thread>/thread-members/@me` with the token. The button turns into a disabled `joined` label, the notice says `Joined thread <id>.` and the log says `joined thread #<name> (<id>)`.
7. Load a server with no active threads: the note and notice say `No active threads.` Clear the token and press `load threads`: the note says `Add a token in token mode to load threads.` Use a direct message channel: `This channel is not in a server.`
8. Reload the page: the thread fields are empty, the rows are gone and the note says `Load the active threads with a saved token.` Press `Clear saved`: the note resets and `load threads` says to add a token in token mode.

Pass: no page errors, `start thread` starts a thread on a message and makes it the target, `load threads` lists the active server threads, `use` sets a thread as the target, `join` joins the thread, bad input stops before any request, and the fields and list stay in memory only. Run `node --test tests/round124.test.js` and `node tools/round124-check.js` (needs Playwright).
## 79. Server emoji picker, load message and thread extras (1.67.0)

1. Open COMPOSE with a token and a server channel. Open `EMOJIS` and press `load emojis`: in DevTools > Network the panel reads the channel and then `GET /guilds/<server>/emojis`. The server emojis show as chips with `:name:` and the note says `N emojis loaded.` The notice says `Loaded N emojis.` Unavailable emojis are not shown.
2. Put the cursor inside the message box and click one chip: the markup `<:name:id>` (or `<a:name:id>` for an animated emoji) goes in at the cursor and the notice says `Emoji :<name>: added.`
3. Clear the token and press `load emojis`: the note says `Add a token in token mode to load emojis.` Use a direct message channel: `This channel is not in a server.` A server with no emojis says `This server has no emojis.`
4. Open `EDIT A MESSAGE` and type a real message ID. Press `load message`: in DevTools > Network the request is `GET /channels/<channel>/messages/<id>` with the token. `NEW TEXT` fills with the message text, the hint reads `edits message <id> · N chars` and the notice says `Loaded message <id> from @<author>.` A gone message says `Message not found. It may be deleted.` An empty message says `This message has no text.` Put `abc` in `MESSAGE ID`: `Edit message ID must be 15 to 22 digits.` No request goes out for bad input. Switch to `WEBHOOK`: the `load message` button is hidden.
5. In `THREADS` clear `MESSAGE ID`, type `Lobby` in `THREAD NAME` and pick `ARCHIVE AFTER`. The fold hint says `starts an empty thread`. Press `start empty thread`: in DevTools > Network the request is `POST /channels/<channel>/threads` with `{ name, type: 11, auto_archive_duration }`. The notice says `Started thread #Lobby. It is the target channel.`, `CHANNEL ID` now holds the new thread ID and the fields clear. Press it with an empty name: `Add a thread name.` Use a forum or media channel: `Empty thread works in a text or announcement channel.`
6. Point back at the server text channel and press `load threads`. Rows you are in show `use`, a disabled `joined` label and `leave`. Press `leave`: in DevTools > Network the request is `DELETE /channels/<thread>/thread-members/@me` with the token. The row turns back into `join`, the notice says `Left thread <id>.` and the log says `left thread #<name> (<id>).`
7. Reload the page: the emoji chips, thread rows and edit text are gone and the notes reset. Press `Clear saved`: the notes reset and `load emojis` says to add a token in token mode.

Pass: no page errors, the emoji picker loads server emojis and inserts markup at the cursor, `load message` fills the edit text and guards bad input, `start empty thread` makes a public thread and makes it the target, `leave` removes you from a joined thread, and the lists stay in memory only. Run `node --test tests/round125.test.js` and `node tools/round125-check.js` (needs Playwright).
## 80. Bulk delete recent messages and channel invites (1.68.0)

1. Open `RECENT MESSAGES` with a token and press `load recent`. Each row has a checkbox and the row under the list says `Pick 2 or more messages.` Press `delete picked` with no picks: `Pick at least 2 messages to delete.` Pick one row and press it: the same notice and no request.
2. Pick two rows: the note says `2 messages picked`. Press `delete picked`: the button changes to `sure?` and the notice says `Press delete picked again to remove 2 messages.` No request goes out. Tick or untick a row: the button returns to `delete picked`. Press it twice inside 4 seconds: in DevTools > Network the request is `POST /channels/<channel>/messages/bulk-delete` with `{ messages: [id1, id2] }`. The rows leave the list, the notice says `Deleted 2 messages.` and the log says `deleted 2 messages`. A message older than 14 days makes Discord answer 400 and the notice shows the real reason.
3. Open `INVITE`. Pick `1 hour`, put `5` in `MAX USES`, turn on `temporary` and `unique`, then press `create invite`: in DevTools > Network the request is `POST /channels/<channel>/invites` with `{ max_age, max_uses, temporary, unique }`. The result row shows `discord.gg/<code>`, `1 hour · 0 of 5 uses · temporary` and a `copy` button. The notice says `Created invite <code>.` and the log says `created invite <code>`. Press `copy`: the notice says `Invite link copied.`
4. Put `101` in `MAX USES` and press `create invite`: the notice says `Invite max uses must be between 0 and 100.` No request goes out. Press `load invites`: the request is `GET /channels/<channel>/invites` and rows show `discord.gg/<code>`, the age, the uses and `copy` and `revoke` buttons. The note says `N invites loaded.` and the notice says `Loaded N invites.`
5. Press `revoke` on a row: the button changes to `sure?` and the notice says `Press revoke again to delete invite <code>.` No request goes out. Press it again inside 4 seconds: in DevTools > Network the request is `DELETE /invites/<code>`. The row leaves the list, the note updates, the notice says `Revoked invite <code>.` and the log says `revoked invite <code>`. An invite that is already gone says `Invite was already gone.`
6. Load a channel with no invites: the note and notice say `No channel invites.` Reload the page: the recent picks, invite result and invite rows are gone. Press `Clear saved`: the notes reset, the invite fields go back to `1 day`, `0`, off, off, and `load invites` says to add a token in token mode.

Pass: no page errors, the recent picker deletes 2 or more picked messages in one call after a second press, the invite fold creates, copies, lists and revokes invites with short errors, and both tools reset on reload and clear saved. Run `node --test tests/round126.test.js` and `node tools/round126-check.js` (needs Playwright).
## 81. Reaction tools, older messages and pick all (1.69.0)

1. Open COMPOSE with a token and a channel. Open `REACTIONS`. Type `abc` in `MESSAGE ID`: the fold hint says `message ID must be 15 to 22 digits`. Type a real message ID: the hint says `message <id> · add an emoji`. Click a quick emoji chip such as 🔥: `EMOJI` fills with it, the chip stays lit and the notice says `Emoji 🔥 filled.` The hint says `message <id> · 🔥`.
2. Press `add reaction`: in DevTools > Network the request is `PUT /channels/<channel>/messages/<message>/reactions/%F0%9F%94%A5/@me` with the token. The notice says `Reaction 🔥 added.` and the log says `added reaction 🔥 to message <id>`.
3. Press `remove mine`: in DevTools > Network the request is `DELETE` on the same `@me` route. The notice says `Reaction 🔥 removed.`
4. Press `clear emoji` once: the button changes to `sure?`, the notice says `Press clear emoji again to remove every 🔥 reaction on message <id>.` and no request goes out. Press it again inside 4 seconds: in DevTools > Network the request is `DELETE /channels/<channel>/messages/<message>/reactions/%F0%9F%94%A5`. The notice says `Cleared 🔥 reactions on message <id>.` and the log says `cleared 🔥 reactions on message <id>`.
5. Press `clear all` twice inside 4 seconds: in DevTools > Network the request is `DELETE /channels/<channel>/messages/<message>/reactions`. The notice says `Cleared all reactions on message <id>.` and the log says `cleared all reactions on message <id>`. A token without Manage Messages shows the real 403 text from Discord.
6. Press `load users`: in DevTools > Network the request is `GET /channels/<channel>/messages/<message>/reactions/<emoji>?limit=25`. Rows show `@name` (with `· bot` for bots) and `ID <id>`. The note says `N users reacted with <emoji>.` and the notice says `Loaded N users.` A message with no such reactions says `No users reacted with <emoji>.` Press `remove` on a row: the button changes to `sure?` and the notice says `Press remove again to remove <emoji> from user <id>.` Press it again inside 4 seconds: in DevTools > Network the request is `DELETE /channels/<channel>/messages/<message>/reactions/<emoji>/<user>`. The row leaves the list, the notice says `Removed <emoji> reaction of user <id>.` and the log says `removed <emoji> reaction of user <id> on message <id>`.
7. Bad input stops before any request: `Reaction message ID must be 15 to 22 digits.`, `Add an emoji.`, `Add a channel ID first.` or `The token must have three parts separated by dots.`
8. Open `RECENT MESSAGES` and press `load recent`. Press `load older`: in DevTools > Network the request is `GET /channels/<channel>/messages?limit=10&before=<oldest id>`. The older rows join the end of the list, the note says `N messages loaded · older added.` and the notice says `Added 10 older messages.` When nothing is older: the note says `N messages loaded · no older messages.` and the notice says `No older messages.` Press `load older` before any load: `Load recent messages first.`
9. Press `pick all`: every row ticks, the button turns into `unpick all` and the notice says `Picked N messages.` Press `unpick all`: the picks clear and the notice says `Picked messages cleared.` `delete picked` still needs a second press and removes up to 100 messages.
10. Reload the page: the reaction fields, user rows, recent rows and picks are gone and the notes reset. Press `Clear saved`: the reaction fields clear, the quick chips go dark, the notes reset, and `load users` and `load older` say to add a token in token mode.

Pass: no page errors, the reaction fold adds and removes your reaction, clears one emoji or all reactions after a second press, lists who reacted and removes one user reaction; `load older` appends the next page with `before`; `pick all` toggles every row; bad input stops before any request; and all fields and lists stay in memory only. Run `node --test tests/round127.test.js` and `node tools/round127-check.js` (needs Playwright).
## 82. Message search, archived threads and channel webhooks (1.70.0)

1. Open COMPOSE with a token and a server text channel. Open `SEARCH`. The fold hint says `optional · find messages in this channel`. Press `search messages` with empty text: the notice says `Add search text.` Type `abc` in `AUTHOR ID`: the hint says `author ID must be 15 to 22 digits`. Clear it and type `hello` in `SEARCH TEXT`: the hint says `searches "hello" in this channel`. Pick `file` in `HAS` and `oldest first` in `SORT`: the hint says `searches "hello" in this channel · has file · oldest`. Turn on `whole server`: the hint says `searches "hello" in the whole server · has file · oldest`.
2. Turn `whole server` off and press `search messages`: in DevTools > Network the request is `GET /guilds/<server>/messages/search?content=hello&limit=25&offset=0&channel_id=<channel>&has=file&sort_by=timestamp&sort_order=asc` with the token. With `whole server` on, `channel_id` is left out. Rows show `@author · #channel`, the text, `ID <id> · time`, an `edit` button when the result is in the target channel and a `copy` button. The note says `N results · M total.` and the notice says `Found N messages.`
3. Press `copy` on a row: the notice says `Message ID copied.` Press `edit` on a row in the target channel: `EDIT A MESSAGE` opens with the ID filled and the notice says `Edit target filled.`
4. Press `more results`: in DevTools > Network the request has `offset=25`. New rows join the list and the notice says `Added N more messages.` When nothing is left: the note says `N results · no more results.` and the notice says `No more results.` Press `more results` before any search: `Search messages first.`
5. Search a server with no matches: the note and notice say `No messages found.` A 202 indexing reply says `Search index is not ready. Try again in N s.` Use a direct message channel: `Search works in a server channel.` Clear the token: `The token must have three parts separated by dots.`
6. Open `THREADS` and press `load threads`. Active rows have `use`, `join` or `joined`, `leave` when joined and `archive`. Press `archive` on a row: in DevTools > Network the request is `PATCH /channels/<thread>` with body `{ "archived": true }`. The row leaves the list, the note updates, the notice says `Archived thread #<name>.` and the log says `archived thread #<name> (<id>)`.
7. Press `load archived`: in DevTools > Network the request is `GET /channels/<channel>/threads/archived/public?limit=25`. Rows show `#name`, `ID <id> · archived <date>`, `N messages` (`· locked` when locked), `use` and `unarchive`. The note says `N archived threads loaded.` and the notice says `Loaded N archived threads.` Press `unarchive`: the request is `PATCH /channels/<thread>` with body `{ "archived": false }`. The row leaves the list, the note updates, the notice says `Unarchived thread #<name>.` and the log says `unarchived thread #<name> (<id>)`. A channel with no archived threads says `No archived threads.` Clear the token: `Add a token in token mode to load archived threads.`
8. Open `WEBHOOKS`. Type `News` in `WEBHOOK NAME`: the hint says `creates webhook "News"`. Press `create webhook`: in DevTools > Network the request is `POST /channels/<channel>/webhooks` with body `{ "name": "News" }`. The notice says `Created webhook "News".` and the log says `created webhook <id> · News`. A name with `clyde` or `discord` says `Webhook name cannot contain clyde or discord.` An empty name says `Add a webhook name.`
9. Press `load webhooks`: in DevTools > Network the request is `GET /channels/<channel>/webhooks`. Rows show the name, `ID <id> · type <n>` and `channel <id> · token ready · use fills the webhook URL` (or `no token in the reply`). The note says `N webhooks loaded.` and the notice says `Loaded N webhooks.` Press `use`: the panel switches to webhook mode, `WEBHOOK URL` fills with the webhook URL (hidden), the notice says `Webhook "News" is the send webhook. Webhook mode is on.` and the log says `Webhook "News" set as the send webhook.` The URL and token never show in the log.
10. Press `delete` on a row: the button changes to `sure?`, the notice says `Press delete again to remove webhook "News".` and no request goes out. Press it again inside 4 seconds: in DevTools > Network the request is `DELETE /webhooks/<id>`. The row leaves the list, the note updates and the notice says `Deleted webhook "News".` If it was the saved webhook URL, the URL field clears and the notice adds `The saved webhook URL was cleared.` A missing webhook says `Webhook was already gone.` A channel with no webhooks says `No channel webhooks.`
11. Reload the page: the search fields, search rows, archived rows and webhook rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load archived` and `load webhooks` say to add a token in token mode.

Pass: no page errors, search finds messages with the chosen filters and pages with `offset`, archive and unarchive send `PATCH /channels/{id}`, `load archived` lists closed threads, and the webhook fold creates, lists, uses and deletes channel webhooks without showing the URL or token in the log. Run `node --test tests/round128.test.js` and `node tools/round128-check.js` (needs Playwright).

## 83. Server member search, thread edit and thread members (1.71.0)

1. Open COMPOSE with a token and a server text channel. Open `MEMBERS`. The fold hint says `optional · find a user ID by name`. Press `search members` with an empty name: the notice says `Add a member name to search.` Type `bob` in `MEMBER NAME`: the hint says `searches "bob" in this server`.
2. Press `search members`: in DevTools > Network the request is `GET /guilds/<server>/members/search?query=bob&limit=25` with the token. Rows show `@name`, `ID <id>` (with `· @username` when it differs and `· bot` for bots) and `joined <date>`. The note says `N members loaded.` and the notice says `Found N members.`
3. Press `copy` on a row: the notice says `User ID copied.` Press `mention`: `<@id>` goes into the message box at the cursor and the notice says `Mention @<name> added.` Search a name with no matches: the note and notice say `No members found.` Use a direct message channel: `Search works in a server channel.`
4. Open `THREADS` and set a thread as the target channel. Press `load thread`: in DevTools > Network the request is `GET /channels/<thread>`. The name, lock, archive time and slowmode fill from the reply, the note says `Editing #<name>.` and the notice says `Thread loaded.` A normal text channel says `This channel is not a thread.`
5. Change the name, turn on `locked`, pick `3 days` and type `5` in `SLOWMODE (S)`: the edit hint lists the changes. Press `save thread`: in DevTools > Network the request is `PATCH /channels/<thread>` with body `{ "name": "...", "locked": true, "auto_archive_duration": 4320, "rate_limit_per_user": 5 }`. The notice says `Thread updated.` and the log says `updated thread #<name> (<id>)`. Press `save thread` again with no changes: `Nothing changed.` and no request goes out.
6. Press `load members`: in DevTools > Network the request is `GET /channels/<thread>/thread-members?with_member=true&limit=100`. Rows show `@name`, `ID <id>` and `joined <date>`. The note says `N members loaded.` and the notice says `Loaded N thread members.`
7. Type a user ID in `USER ID` and press `add member`: in DevTools > Network the request is `PUT /channels/<thread>/thread-members/<user>`. The notice says `Added user <id> to the thread.` and the log says `added thread member <id>`. A bad ID says `User ID must be 15 to 22 digits.`
8. Press `remove` on a row: the button changes to `sure?`, the notice says `Press remove again to remove @<name> from the thread.` and no request goes out. Press it again inside 4 seconds: in DevTools > Network the request is `DELETE /channels/<thread>/thread-members/<user>`. The row leaves the list, the notice says `Removed @<name> from the thread.` and the log says `removed thread member @<name> (<id>)`. A thread with no members says `No thread members.` A normal channel says `Use a thread ID in the channel field first.`
9. Reload the page: the member rows, thread edit fields and thread member rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load members` and `search members` say to add a token in token mode.

Pass: no page errors, member search finds user IDs and offers copy and mention, `load thread` and `save thread` edit only the changed thread fields, and thread members list, add and remove with a second press. Run `node --test tests/round129.test.js` and `node tools/round129-check.js` (needs Playwright).
## 84. Server roles, private archived threads and search filters (1.72.0)

1. Open COMPOSE with a token and a server text channel. Open `ROLES`. The fold hint says `optional · list server roles`. Press `load roles`: in DevTools > Network the request is `GET /guilds/<server>/roles` with the token. Rows show `@name`, `ID <id>` (with `· color #rrggbb` when set, `· managed`, `· everyone`) and `position N` (`· mentionable` when set). The note says `N roles loaded.`, the notice says `Loaded N roles.` and the log says `loaded N roles`.
2. Press `copy` on a role: the notice says `Role ID copied.` Press `mention`: `<@&id>` goes into the message box at the cursor and the notice says `Role @<name> added.` A server with no roles says `No roles found.` Use a direct message channel: `Roles work in a server channel.` Clear the token: `Add a token in token mode to load roles.`
3. Open `THREADS` and press `load private archived`: in DevTools > Network the request is `GET /channels/<channel>/users/@me/threads/archived/private?limit=25`. Rows show `#name`, `ID <id> · archived <date>`, `N messages` (`· locked` when locked) and `· private`. The note says `N private archived threads loaded.` and the notice says `Loaded N private archived threads.` Press `use`: the thread becomes the target channel. Press `unarchive`: the request is `PATCH /channels/<thread>` with body `{ "archived": false }`. The row leaves the list, the notice says `Unarchived thread #<name>.` and the log says `unarchived thread #<name> (<id>)`. A channel with no private archived threads says `No private archived threads.` Clear the token: `Add a token in token mode to load private archived threads.`
4. Open `SEARCH` and type `hello` in `SEARCH TEXT`. Pick `pinned` in `PINNED`: the hint says `searches "hello" in this channel · pinned`. Pick `not pinned`: the hint says `searches "hello" in this channel · not pinned`. Type a user ID in `MENTION USER ID`: the hint adds `· mentions <id>`. Type a role ID in `MENTION ROLE ID`: the hint adds `· role <id>`.
5. Press `search messages`: in DevTools > Network the request has `pinned=true`, `mentions=<user>` and `mentions_role_id=<role>` in the query. Press `more results`: the next page keeps the same filters. Type `abc` in `MENTION USER ID`: the notice says `Mention ID must be 15 to 22 digits.` and no request goes out. Type `abc` in `MENTION ROLE ID`: the notice says `Role ID must be 15 to 22 digits.`
6. Reload the page: the role rows, private archived rows and search filter fields are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load roles`, `load private archived` and `search members` say to add a token in token mode.

Pass: no page errors, the roles fold lists roles and offers copy and mention, `load private archived` lists joined private archived threads and unarchives one, and search sends the pinned and mention filters and keeps them on `more results`. Run `node --test tests/round130.test.js` and `node tools/round130-check.js` (needs Playwright).

## 85. Channel edit, role counts, permission checks and member lookup (1.73.0)

1. Open COMPOSE with a token and a server text channel. Open `CHANNEL EDIT`. The fold hint says `optional · rename, topic, slowmode or nsfw`. Press `load channel`: in DevTools > Network the request is `GET /channels/<channel>` with the token. The name, topic, slowmode and age-restricted switch fill from the reply, the note says `Editing #<name>.` and the notice says `Channel loaded.` A direct message channel says `Channel edit works in a server channel.`
2. Change the name, type a topic, set slowmode to `10` and turn on `age-restricted`: the hint lists the changes. Press `save channel`: in DevTools > Network the request is `PATCH /channels/<channel>` with only the changed fields, for example `{ "name": "news", "topic": "fresh topic", "nsfw": true, "rate_limit_per_user": 10 }`. The note says `Saved #<name>.`, the notice says `Channel updated.` and the log says `updated channel #<name> (<id>)`. Press `save channel` again with no changes: `Nothing changed.` and no request goes out. A bad name says `Add a channel name.` or `Channel name must be 1 to 100 characters.`; a long topic says `Topic must be 0 to 1024 characters.`; a bad slowmode says `Slowmode must be 0 to 21600 seconds.`
3. Open `ROLES` and press `load roles`, then press `load counts`: in DevTools > Network the request is `GET /guilds/<server>/roles/member-counts`. Each role row adds `· N members` (or `· 1 member`). The note says `N role counts loaded.`, the notice says `Loaded role counts.` and the log says `loaded role counts`. A server with no counts says `No role counts found.` Clear the token: `Add a token in token mode to load role counts.`
4. Open `PERMS`. Pick `member` and `this channel`, type a user ID and press `check perms`: in DevTools > Network the request is `GET /channels/<channel>/permissions/member/<user>`. Rows show readable names such as `View Channel` and `Send Messages` with the raw bitfield in the head row. The note says `N permissions in this channel.` and the notice says `Found N permissions.` Turn on `skip implicit masking`: the request adds `?implicit=false`. Pick `role` and `whole server`: the request is `GET /guilds/<server>/permissions/role/<role>`. An administrator reply says `Administrator · all permissions.` A zero bitfield says `No permissions.`
5. Bad input stops before any request: `Add a user or role ID.`, `User ID must be 15 to 22 digits.`, `Role ID must be 15 to 22 digits.`, `Add a channel ID first.` or `Permissions work in a server channel.` Clear the token: `Add a token in token mode to check permissions.`
6. Open `MEMBERS` and type a user ID in `USER ID` under `find by id`, then press `find by id`: in DevTools > Network the request is `GET /guilds/<server>/members/<user>`. The row shows `@name`, `ID <id>` and `joined <date>` with `copy` and `mention`. The note says `1 member loaded.`, the notice says `Found @<name>.` and the log says `found member <id>`. A bad ID says `User ID must be 15 to 22 digits.` A missing member says `Member not found. Check the user ID.`
7. Reload the page: the channel edit fields, role counts, permission rows and member lookup field are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load channel`, `load counts`, `check perms` and `find by id` say to add a token in token mode.

Pass: no page errors, `load channel` and `save channel` edit only the changed channel fields, `load counts` adds member counts to role rows, `check perms` decodes member and role permissions for the channel or server, and `find by id` finds one member. Run `node --test tests/round131.test.js` and `node tools/round131-check.js` (needs Playwright).

## 86. Moderation, role management, invite upgrades and search filters (1.74.0)

1. Open COMPOSE with a token and a server text channel. Open `MODERATION`. The fold hint says `optional · timeout, kick, ban or unban`. Press `run action` with no user ID: the notice says `Add a user ID.` Type `abc` in `USER ID`: the hint says `user ID must be 15 to 22 digits` and the notice says `User ID must be 15 to 22 digits.`
2. Type a user ID with `timeout` picked and `TIMEOUT MINUTES` set to `60`: the hint says `timeout user <id> for 60 min`. Press `run action`: in DevTools > Network the request is `PATCH /guilds/<server>/members/<user>` with body `{ "communication_disabled_until": "<iso time>" }`. The note says `Timed out user <id> for 60 min.`, the notice says the same and the log says `#<channel> · timed out user <id> for 60 min`. A reason goes in the `X-Audit-Log-Reason` header.
3. Pick `remove timeout`: the hint says `remove timeout for user <id>`. Press `run action`: the body is `{ "communication_disabled_until": null }` and the notice says `Timeout removed for user <id>.`
4. Pick `kick`: the hint says `kick user <id>`. Press `run action`: the button turns into `sure?`, the notice says `Press run action again to kick user <id>.` and no request goes out. Press it again inside 4 seconds: the request is `DELETE /guilds/<server>/members/<user>` and the notice says `Kicked user <id>.`
5. Pick `ban` and set `DELETE MESSAGES (S)` to `3600`: the hint says `ban user <id> · delete 3600 s of messages`. Press `run action` twice: the request is `PUT /guilds/<server>/bans/<user>` with body `{ "delete_message_seconds": 3600 }` and the notice says `Banned user <id>.` Pick `unban` and press twice: the request is `DELETE /guilds/<server>/bans/<user>` and the notice says `Unbanned user <id>.` A bad timeout says `Timeout minutes must be 1 to 40320.`; a bad delete time says `Delete seconds must be 0 to 604800.`
6. Press `load bans`: in DevTools > Network the request is `GET /guilds/<server>/bans?limit=25`. Rows show `@name`, `ID <id> · @username`, `reason: ...` or `no reason` and an `unban` button. The note says `N bans loaded.`, the notice says `Loaded N bans.` and the log says `#<channel> · loaded N bans`. Press `unban` on a row: the button turns into `sure?` and the notice says `Press unban again to unban user <id>.` Press it again inside 4 seconds: the row leaves the list and the notice says `Unbanned user <id>.` A server with no bans says `No bans found.` A direct message channel says `Moderation works in a server channel.`
7. Open `ROLES` and press `load roles`. Type `News` in `ROLE NAME`, `#ff0000` in `COLOR` and turn on `hoist` and `mentionable`. Press `create role`: in DevTools > Network the request is `POST /guilds/<server>/roles` with body `{ "name": "News", "color": 16711680, "hoist": true, "mentionable": true }`. The new role joins the list, the note says `Created role @News.`, the notice says the same and the log says `#<channel> · created role @News (<id>)`. An empty name says `Add a role name.`; a bad color says `Color must be a hex color like #ff0000.`
8. Press `delete` on a role row that is not `@everyone` or managed: the button turns into `sure?` and the notice says `Press delete again to remove role @<name>.` Press it again inside 4 seconds: the request is `DELETE /guilds/<server>/roles/<role>`, the row leaves the list, the notice says `Deleted role @<name>.` and the log says `#<channel> · deleted role @<name> (<id>)`. The `@everyone` and managed rows have no `delete` button.
9. Under `member roles`, type a user ID and a role ID and press `add role`: the request is `PUT /guilds/<server>/members/<user>/roles/<role>` and the notice says `Added role to user <user>.` Press `remove role`: the request is `DELETE` on the same route and the notice says `Removed role from user <user>.` Bad input says `Add a user ID.`, `User ID must be 15 to 22 digits.`, `Add a role ID.` or `Role ID must be 15 to 22 digits.`
10. Open `INVITE`. Type a role ID in `ROLE IDS` and a user ID in `TARGET USER IDS`, then press `create invite`: the request body adds `role_ids` and `target_user_ids`. A bad list says `Role IDs must be 15 to 22 digits, separated by commas.` or `Target user IDs must be 15 to 22 digits, separated by commas.`
11. Under `check invite`, type `discord.gg/abc123` and press `check invite`: in DevTools > Network the request is `GET /invites/abc123?with_counts=true` and it works without a token. The row shows `#<server>`, `#<channel> · ID <id> · by @<inviter>` and `N members · M online · expires <date> · roles @<role>`. The note says `Invite checked: <name>.`, the notice says the same and the log says `checked invite abc123`. Press `copy`: the notice says `Invite link copied.` An empty field says `Add an invite code or link.`; a bad code says `Invite code is not valid.`; a missing invite says `Invite not found. Check the code.`
12. Open `SEARCH` and type `hello` in `SEARCH TEXT`. Pick `mentions @everyone` in `MENTION @EVERYONE`, turn on `include NSFW`, type `youtube.com` in `LINK HOST` and `photo.png` in `FILE NAME`: the hint adds `· @everyone`, `· nsfw`, `· host youtube.com` and `· file photo.png`. Press `search messages`: the query has `mention_everyone=true`, `include_nsfw=true`, `link_hostname=youtube.com` and `attachment_filename=photo.png`. Press `more results`: the next page keeps the same filters. Pick `no @everyone`: the hint says `· no @everyone` and the query has `mention_everyone=false`.
13. Reload the page: the moderation fields, ban rows, role create fields, invite check row and search filter fields are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `run action`, `load bans`, `create role`, `add role`, `remove role` and `check invite` say to add a token in token mode (except `check invite`, which works without a token).

Pass: no page errors, moderation runs timeout, kick, ban, unban and the ban list with two-step guards, roles create, delete and change member roles, invites take role and target user IDs and check a code or link, and search sends the new filters and keeps them on `more results`. Run `node --test tests/round132.test.js` and `node tools/round132-check.js` (needs Playwright).

## 87. Audit log, bulk ban, prune and scheduled events (1.75.0)

1. Open COMPOSE with a token and a server text channel. Open `AUDIT LOG`. The fold hint says `optional · see who did what`. Pick `member banned` in `ACTION`: the hint says `action: member banned`. Type a user ID in `USER ID`: the hint says `action: member banned · user <id>`. Type `abc`: the hint says `user ID must be 15 to 22 digits`.
2. Press `load audit log`: in DevTools > Network the request is `GET /guilds/<server>/audit-logs?limit=25&action_type=22&user_id=<user>` with the token. Rows show the action name, `by @<name> · target <id>`, the time, the reason and the change count. The note says `N audit entries loaded.`, the notice says `Loaded N audit entries.` and the log says `#<channel> · loaded N audit entries`. Press `copy`: the notice says `Target ID copied.` or `Entry ID copied.` A server with no entries says `No audit entries found.` Clear the token: `Add a token in token mode to load the audit log.` A direct message channel says `Audit log works in a server channel.`
3. Open `MODERATION`. Under `bulk ban`, type two user IDs in `USER IDS` and set `DELETE MESSAGES (S)` to `3600`. Press `bulk ban`: the button turns into `sure?` and the notice says `Press bulk ban again to ban 2 users.` Press it again inside 4 seconds: in DevTools > Network the request is `POST /guilds/<server>/bulk-ban` with body `{ "user_ids": ["<id>", "<id>"], "delete_message_seconds": 3600 }`. The note and notice say `Banned 2 users.` and add `Failed: 1.` when one user failed. The log says `#<channel> · bulk banned 2 users`. Bad input says `Add at least one user ID.`, `User IDs must be 15 to 22 digits, separated by commas.`, `Add up to 200 user IDs.` or `Delete seconds must be 0 to 604800.`
4. Under `prune inactive members`, set `DAYS` to `14` and type a role ID in `INCLUDE ROLE IDS`. Press `count prune`: in DevTools > Network the request is `GET /guilds/<server>/prune?days=14&include_roles=<role>`. The note and notice say `N members would be removed.` or `No members would be removed.` Press `run prune`: the button turns into `sure?` and the notice says `Press run prune again to remove inactive members.` Press it again inside 4 seconds: the request is `POST /guilds/<server>/prune` with body `{ "days": 14, "compute_prune_count": true, "include_roles": ["<role>"] }`. The note and notice say `Pruned N members.` and the log says `#<channel> · pruned N members after 14 days`. A bad day count says `Prune days must be 1 to 30.`
5. Open `EVENTS`. Press `load events`: in DevTools > Network the request is `GET /guilds/<server>/scheduled-events?with_user_count=true`. Rows show the name, `ID <id> · <type> · <status>` and `starts <date> · N interested · at <location>` or `channel <id>`. The note says `N events loaded.`, the notice says `Loaded N events.` and the log says `#<channel> · loaded N events`. A server with no events says `No events found.`
6. Under `create event`, type `Game night` in `EVENT NAME`, `2026-12-31T18:00:00Z` in `START TIME`, pick `voice` and type a channel ID in `CHANNEL ID`. Press `create event`: the request is `POST /guilds/<server>/scheduled-events` with body `{ "name": "Game night", "privacy_level": 2, "scheduled_start_time": "2026-12-31T18:00:00.000Z", "entity_type": 2, "channel_id": "<id>" }`. The note and notice say `Created event "Game night".` and the log says `#<channel> · created event "Game night" (<id>)`. Pick `external`: it needs `END TIME` and `LOCATION`, and the body has `entity_type: 3`, `channel_id: null` and `entity_metadata: { "location": "Park" }`. Bad input says `Add an event name.`, `Add a start time.`, `Start time is not valid.`, `Add an end time.`, `Add a location.` or `Add a channel ID.`
7. Press `start` on a scheduled event: the request is `PATCH /guilds/<server>/scheduled-events/<event>` with body `{ "status": 2 }` and the notice says `Started event "<name>".` Press `end`: the button turns into `sure?` and the notice says `Press end again to end event "<name>".` Press it again inside 4 seconds: the body is `{ "status": 3 }` and the notice says `Ended event "<name>".` Press `cancel` twice: the body is `{ "status": 4 }` and the notice says `Canceled event "<name>".` Press `delete` twice: the request is `DELETE /guilds/<server>/scheduled-events/<event>`, the row leaves the list and the notice says `Deleted event "<name>".`
8. Press `users` on an event: in DevTools > Network the request is `GET /guilds/<server>/scheduled-events/<event>/users?limit=100&with_member=true`. Rows show `@name` and `ID <id> · @username`. The note says `N users interested in "<name>".`, the notice says `Loaded N event users.` and the log says `#<channel> · loaded N event users`. An event with no users says `No users interested.` Press `copy`: the notice says `User ID copied.`
9. Reload the page: the audit fields, bulk ban fields, prune fields, event fields and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load audit log`, `bulk ban`, `count prune`, `run prune`, `load events` and `create event` say to add a token in token mode.

Pass: no page errors, the audit log lists entries with filters and copy, bulk ban and prune send their routes with a second press, and scheduled events list, create, start, end, cancel, delete and show interested users. Run `node --test tests/round133.test.js` and `node tools/round133-check.js` (needs Playwright).

## 88. Auto mod, channels, soundboard and welcome screen (1.76.0)

1. Open COMPOSE with a token and a server text channel. Open `AUTO MOD`. The fold hint says `optional · list or create auto mod rules`. Press `load rules`: in DevTools > Network the request is `GET /guilds/<server>/auto-moderation/rules` with the token. Rows show the name, `ID <id> · <trigger> · on` and the actions, with `copy`, `turn off` and `delete`. The note says `N rules loaded.`, the notice says `Loaded N auto mod rules.` and the log says `#<channel> · loaded N auto mod rules`. Press `copy`: the notice says `Rule ID copied.` A server with no rules says `No auto mod rules found.` Clear the token: `Add a token in token mode to load auto mod rules.` A direct message channel says `Auto mod works in a server channel.`
2. Press `turn off` on a rule: in DevTools > Network the request is `PATCH /guilds/<server>/auto-moderation/rules/<rule>` with body `{ "enabled": false }`. The row says `off` and the button says `turn on`; the notice says `Turned off rule "<name>".` Press `turn on`: the body is `{ "enabled": true }` and the notice says `Turned on rule "<name>".`
3. Press `delete` on a rule: the button turns into `sure?` and the notice says `Press delete again to remove rule "<name>".` Press it again inside 4 seconds: the request is `DELETE /guilds/<server>/auto-moderation/rules/<rule>`, the row leaves the list and the notice says `Deleted rule "<name>".`
4. Under `create rule`, type `Block bad words` in `RULE NAME`, keep `keyword` and `block message`, type `badword, scam*` in `KEYWORDS`, `(b|c)at` in `REGEX`, `goodword` in `ALLOW LIST`, a channel ID in `ALERT CHANNEL ID` and `Keep it friendly` in `CUSTOM MESSAGE`. Press `create rule`: the request is `POST /guilds/<server>/auto-moderation/rules` with body `{ "name": "Block bad words", "event_type": 1, "trigger_type": 1, "trigger_metadata": { "keyword_filter": ["badword", "scam*"], "regex_patterns": ["(b|c)at"], "allow_list": ["goodword"] }, "actions": [{ "type": 1, "metadata": { "custom_message": "Keep it friendly" } }, { "type": 2, "metadata": { "channel_id": "<id>" } }], "enabled": true }`. The row joins the list, the note and notice say `Created rule "Block bad words".` and the log says `#<channel> · created auto mod rule "Block bad words" (<id>)`. Pick `mention spam` with `MENTION LIMIT` `3` and `timeout` with `TIMEOUT MINUTES` `15`: the body has `trigger_type: 5`, `mention_total_limit: 3` and `duration_seconds: 900`. Pick `keyword preset` with `slurs`: the body has `trigger_type: 4` and `presets: [3]`. Pick `member profile`: the body has `event_type: 2` and `trigger_type: 6`. Bad input says `Add a rule name.`, `Add at least one keyword or regex.`, `Timeout works only with keyword or mention spam rules.`, `Add an alert channel ID.` or `Mention limit must be 1 to 50.`
5. Open `CHANNELS`. The fold hint says `optional · create or delete a channel`. Under `create channel`, type `new-chat` in `CHANNEL NAME`, keep `text`, type a topic, a category ID in `CATEGORY ID`, `10` in `SLOWMODE (S)` and turn on `age-restricted`. Press `create channel`: in DevTools > Network the request is `POST /guilds/<server>/channels` with body `{ "name": "new-chat", "type": 0, "topic": "<topic>", "parent_id": "<id>", "rate_limit_per_user": 10, "nsfw": true }`. The result row shows `#new-chat` and `ID <id> · text` with `copy`; the note says `Created #new-chat (<id>).`, the notice says `Created #new-chat.` and the log says `#<channel> · created channel #new-chat (<id>)`. Pick `voice` with `USER LIMIT` `5`: the body has `type: 2` and `user_limit: 5`. Bad input says `Add a channel name.`, `Topic works only on text, announcement or forum channels.`, `Slowmode does not work on categories.` or `User limit works only on voice or stage channels.`
6. Under `delete channel`, type a channel ID in `CHANNEL ID` and a reason in `REASON`. Press `delete channel`: the button turns into `sure?` and the notice says `Press delete channel again to remove channel <id>.` Press it again inside 4 seconds: the request is `DELETE /channels/<id>` with the reason in `X-Audit-Log-Reason`, the notice says `Deleted channel <id>.` and the log says `#<channel> · deleted channel <id>`. Leave `CHANNEL ID` empty to delete the target channel. A bad ID says `Channel ID must be 15 to 22 digits.`
7. Open `SOUNDBOARD`. The fold hint says `optional · list or add server sounds`. Press `load sounds`: in DevTools > Network the request is `GET /guilds/<server>/soundboard-sounds`. Rows show the emoji, name, `ID <id> · volume 100% · ready` and the creator, with `copy` and `delete`. The note says `N sounds loaded.`, the notice says `Loaded N sounds.` and the log says `#<channel> · loaded N sounds`. A server with no sounds says `No sounds found.`
8. Under `add sound`, type `Air horn` in `SOUND NAME`, pick an mp3 or ogg file up to 512 KB in `AUDIO FILE`, set `VOLUME` to `50` and type an emoji in `EMOJI`. The file note says `<file> · N KB ready.` Press `add sound`: the request is `POST /guilds/<server>/soundboard-sounds` with `{ "name": "Air horn", "sound": "data:audio/mpeg;base64,...", "volume": 0.5, "emoji_name": "🔊" }`. The row joins the list, the note and notice say `Added sound "Air horn".` and the log says `#<channel> · added soundboard sound "Air horn" (<id>)`. Press `default sounds`: the request is `GET /soundboard-default-sounds` and the default rows show the emoji, name and `default · volume 100%`. Bad input says `Sound name must be 2 to 32 characters.`, `Pick an mp3 or ogg file first.`, `Pick an mp3 or ogg file.`, `Sound file must be 512 KB or less.` or `Volume must be 0 to 100.`
9. Press `delete` on a sound row: the button turns into `sure?` and the notice says `Press delete again to remove sound "<name>".` Press it again inside 4 seconds: the request is `DELETE /guilds/<server>/soundboard-sounds/<sound>`, the row leaves the list and the notice says `Deleted sound "<name>".`
10. Open `WELCOME`. The fold hint says `optional · welcome screen text and channels`. Press `load welcome`: in DevTools > Network the request is `GET /guilds/<server>/welcome-screen`. The description and channel lines fill from the reply, the note says `Loaded welcome screen.` (or `No welcome screen set yet.`) and the notice says the same. Type a description, type channel lines like `123456789012345678 | Read the rules | 📜` and press `save welcome`: the request is `PATCH /guilds/<server>/welcome-screen` with body `{ "description": "<text>", "welcome_channels": [{ "channel_id": "<id>", "description": "Read the rules", "emoji_name": "📜" }] }`. The note and notice say `Saved welcome screen.` and the log says `#<channel> · saved welcome screen`. Flip `enabled` before saving: the body adds `"enabled": true` or `false`. Bad input says `Description must be 140 characters or less.`, `Each line needs a channel ID, text and emoji, separated by |.`, `Channel ID must be 15 to 22 digits.`, `Channel description must be 50 characters or less.` or `Welcome screen channels must be 5 or less.`
11. Reload the page: the auto mod fields and rows, channel fields and result, sound fields and rows, and welcome fields are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load rules`, `create rule`, `create channel`, `delete channel`, `load sounds`, `add sound`, `load welcome` and `save welcome` say to add a token in token mode.

Pass: no page errors, auto mod lists, toggles, deletes and creates rules, channels create and delete with a second press, soundboard lists, adds from a file, lists defaults and deletes with a second press, and the welcome screen loads and saves with the enabled switch sent only when flipped. Run `node --test tests/round134.test.js` and `node tools/round134-check.js` (needs Playwright).

undefined

## 89. Server, widget, onboarding, integrations, stage, voice, role edit, member edit, overwrites and channel move (1.77.0)

1. Open COMPOSE with a token and a server text channel. Open `SERVER`. The fold hint says `optional · server info and settings`. Press `load server`: in DevTools > Network the request is `GET /guilds/<server>?with_counts=true` with the token. The card shows the name, `ID <id> · owner <id>`, `N members · M online`, `verification <level> · boost tier <n> · <n> boosts`, the features, the description and any incident locks. The note and notice say `Loaded server "<name>".` and the log says `#<channel> · loaded server info`. Type a new name: the fold hint says `saves server · <name>`. Press `save server`: the request is `PATCH /guilds/<server>` with the name, description, verification level, notifications, content filter, AFK timeout, the five channel IDs (null when empty or `none`) and the boost bar switch, plus the reason in `X-Audit-Log-Reason`. The note and notice say `Saved server "<name>".` Press `save server` before loading: `Load the server first.` Bad input says `Server name must be 2 to 100 characters.`, `Description must be 120 characters or less.` or `Reason must be 512 characters or less.`
2. Press `load preview`: the request is `GET /guilds/<server>/preview` and a card shows the name, `N members · M online · E emojis · S stickers`, features and description. Press `load vanity`: the request is `GET /guilds/<server>/vanity-url`; a row shows `discord.gg/<code>` and `N uses` with `copy`. Press `copy`: the notice says `Vanity link copied.` A server without a vanity URL says `No vanity URL set.`
3. Under `incident actions`, type `60` in `INVITES OFF (MIN)` and `30` in `DMS OFF (MIN)`. Press `apply incidents`: the request is `PUT /guilds/<server>/incident-actions` with `invites_disabled_until` and `dms_disabled_until` ISO times. The note and notice show the two times and the server card adds the lock line. Set both to `0` and press again: the body sends `null` for both and the notice says `Incident locks cleared.` Bad input says `Invites off must be 0 to 1440 minutes.` or `DMs off must be 0 to 1440 minutes.`
4. Open `WIDGET`. Press `load widget`: the request is `GET /guilds/<server>/widget` and the `enabled` switch and `WIDGET CHANNEL ID` fill from the reply. The note says `Widget is on · invite channel <id>.` Flip `enabled` and press `save widget`: the request is `PATCH /guilds/<server>/widget` with `{ "enabled": false, "channel_id": "<id>" }`. Clear the channel and save: the body sends `channel_id: null`. Press `load widget json`: the request is `GET /guilds/<server>/widget.json` without a token and a card shows the name, `N online · V voice channels · M members`, the channels, the online names and `copy invite`. Press `copy invite`: the notice says `Widget invite copied.` Pick `banner1` in `STYLE` and press `copy image link`: the notice says `Widget image link copied.` and the link ends with `/widget.png?style=banner1`. Press `show image`: the image loads in the fold and the note says `Widget image loaded.`
5. Open `ONBOARDING`. Press `load onboarding`: the request is `GET /guilds/<server>/onboarding`. The card shows `onboarding on · advanced`, the default channel count and each prompt with its type, required and single pick flags and options with roles, channels and emoji. The note says `Loaded onboarding: on · advanced · N prompts.` Flip `enabled`, pick `default` and edit the default channel IDs, then press `save onboarding`: the request is `PUT /guilds/<server>/onboarding` with `enabled`, `mode`, `default_channel_ids` and the loaded prompts unchanged. The note and notice say `Saved onboarding: off · default.` Press `save onboarding` before loading: `Load onboarding first.` A bad channel ID says `Default channel IDs must be 15 to 22 digits.`
6. Open `INTEGRATIONS`. Press `load integrations`: the request is `GET /guilds/<server>/integrations`. Rows show the name, `<type> · on · account <name> · syncing · N subscribers` and `ID <id> · app <name>` with `copy` and `delete`. Press `delete`: the button turns into `sure?` and the notice says `Press delete again to remove integration "<name>".` Press it again inside 4 seconds: the request is `DELETE /guilds/<server>/integrations/<id>` with the reason in `X-Audit-Log-Reason`, the row leaves the list and the notice says `Deleted integration "<name>".`
7. Open `STAGE`. Type a topic in `TOPIC` and press `start stage`: the request is `POST /stage-instances` with `channel_id`, `topic`, `privacy_level: 2` and `send_start_notification: true` when the switch is on. The card shows the topic, `ID <id> · channel <id> · guild only` and the event ID. Press `get stage`: the request is `GET /stage-instances/<channel>`. Change the topic and pick `public`, then press `update stage`: the request is `PATCH /stage-instances/<channel>` with the topic and `privacy_level: 1`. Press `end stage`: the button turns into `sure?` and the notice says `Press end stage again to end the stage in channel <id>.` Press it again inside 4 seconds: the request is `DELETE /stage-instances/<channel>` and the notice says `Ended stage in channel <id>.` Bad input says `Add a stage topic.`, `Stage topic must be 1 to 120 characters.` or `Event ID must be 15 to 22 digits.`
8. Open `VOICE`. Press `load regions`: the request is `GET /guilds/<server>/regions` and rows show the name, `<id> · best · deprecated · custom` with `copy`. Type a status in `STATUS` and press `set status`: the request is `PUT /channels/<channel>/voice-status` with `{ "status": "<text>" }`. The note and notice say `Voice status set: <text>.` Press `clear status`: the body is `{ "status": null }` and the notice says `Voice status cleared.` A status over 500 chars says `Voice status must be 500 characters or less.`
9. Open `ROLES`, press `load roles`, then press `edit` on a role row: the request is `GET /guilds/<server>/roles/<role>` and the edit form fills with the role ID, name, color, permissions, hoist and mentionable. Change the name, color or permissions and press `save role`: the request is `PATCH /guilds/<server>/roles/<role>` with the name, color, hoist, mentionable and permissions (names like `view_channel, send_messages` become the bitwise string). The row updates and the note says `Saved role "<name>".` Press `save role` before loading: `Load the role first.` A bad permission says `Unknown permission: <name>.`
10. Open `MODERATION`. Under `edit member`, type a user ID and press `load member`: the request is `GET /guilds/<server>/members/<user>` and the nick, mute and deaf fields fill. Change the nick, flip `mute` or `deaf`, type a voice channel ID and press `save member`: the request is `PATCH /guilds/<server>/members/<user>` with `nick`, `mute`, `deaf` and `channel_id` when set, plus the reason in `X-Audit-Log-Reason`. The note says `Saved member "<name>".` Clear the nick to send `nick: null`; type `none` in the channel to send `channel_id: null`. Press `save member` before loading: `Load the member first.`
11. Open `PERMS`. Under `channel overwrite`, press `load overwrites`: the request is `GET /channels/<channel>` and rows show `role <id>` or `member <id>`, the readable allow and deny names, the raw bits, `copy` and `edit`. Press `edit` on a row: the target, type, allow and deny fields fill. Change allow or deny and press `save overwrite`: the request is `PUT /channels/<channel>/permissions/<target>` with `allow`, `deny` and `type` (0 role, 1 member). The row updates and the note says `Saved role overwrite for <id>.` Press `delete overwrite`: the button turns into `sure?` and the notice says `Press delete overwrite again to remove the overwrite for <id>.` Press it again inside 4 seconds: the request is `DELETE /channels/<channel>/permissions/<target>` and the row leaves the list. A bad permission says `Unknown permission: <name>.`
12. Open `CHANNEL EDIT`. Type `3` in `POSITION` and a category ID in `CATEGORY ID`, turn on `lock permissions` and press `move channel`: the request is `PATCH /guilds/<server>/channels` with `[{ "id": "<channel>", "position": 3, "parent_id": "<category>", "lock_permissions": true }]`. The note says `Moved channel: position 3 · category <id>.` Type `none` in `CATEGORY ID` to send `parent_id: null`. Type a target channel ID in `TARGET CHANNEL ID` and press `follow channel`: the request is `POST /channels/<channel>/followers` with `{ "webhook_channel_id": "<target>" }` and the note says `Following channel <channel> to <target> · webhook <id>.`
13. Reload the page: the new fields, cards and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, the server card and settings save, preview and vanity load, incident locks apply and clear, the widget settings save and the widget json and image work, onboarding loads and saves with prompts kept, integrations list and delete with a second press, stage gets, starts, updates and ends with a second press, voice regions list and the voice status sets and clears, role edit loads and saves, member edit loads and saves, overwrites list, save and delete with a second press, and channel move and follow send the right bodies. Run `node --test tests/round135.test.js` and `node tools/round135-check.js` (needs Playwright).


## 90. Emoji manager, sticker manager, guild templates and user tools (1.78.0)

1. Open COMPOSE with a token and a server text channel. Open `EMOJIS`. The fold hint says `optional · list, add, edit or delete server emojis`. Press `load emojis`: in DevTools > Network the request is `GET /guilds/<server>/emojis`. Rows show the name, `animated · custom · available` and the ID with the markup, with `copy`, `edit` and `delete`. The note and notice say `Loaded N emojis.` and the log says `#<channel> · loaded N emojis`. Press `copy` on a row: the notice says `Emoji markup copied.` and the clipboard holds `<:name:id>` or `<a:name:id>`.
2. Under `add emoji`, type `party_blob` in `EMOJI NAME`, pick a PNG, JPG, GIF or WebP file up to 256 KB in `IMAGE FILE` and type a role ID in `ROLES`. The file note says `<file> · N KB ready.` Press `create emoji`: the request is `POST /guilds/<server>/emojis` with `{ "name": "party_blob", "image": "data:image/png;base64,...", "roles": ["<role>"] }` and the reason in `X-Audit-Log-Reason`. The row joins the list and the note and notice say `Created emoji <:party_blob:<id>>.` Bad input says `Add an emoji name first.`, `Pick an emoji image first.`, `Pick a PNG, JPG, GIF or WebP file.`, `Emoji image must be 256 KB or less.` or `Emoji name must be 2 to 32 letters, numbers or underscores.`
3. Press `edit` on a row: the emoji ID, name and roles fill and the note says `Editing emoji <name>.` Change the name or roles and press `save emoji`: the request is `PATCH /guilds/<server>/emojis/<emoji>` with the new name and roles (an empty roles field clears the roles when the emoji had roles). The row updates and the note says `Saved emoji <name>.` Press `delete emoji`: the button turns into `sure?` and the notice says `Press delete emoji again to remove <name>.` Press it again inside 4 seconds: the request is `DELETE /guilds/<server>/emojis/<emoji>` and the row leaves the list.
4. Open `STICKERS`. Press `load stickers`: the request is `GET /guilds/<server>/stickers`. Rows show the name, `png · guild · available · tags <tags>` and the ID with the description, with `copy`, `edit` and `delete`. Under `add sticker`, type `Wave` in `STICKER NAME`, `wave hello` in `TAGS`, a description, pick a PNG, APNG, GIF or Lottie JSON file up to 512 KB in `STICKER FILE` and press `create sticker`: the request is `POST /guilds/<server>/stickers` as `multipart/form-data` with `name`, `description`, `tags` and `file`. The row joins the list and the note says `Created sticker Wave.` Bad input says `Add a sticker name first.`, `Add sticker tags first.`, `Pick a sticker file first.`, `Sticker file must be 512 KB or less.` or `Sticker name must be 2 to 30 characters.`
5. Press `edit` on a sticker row, change the name, tags or description and press `save sticker`: the request is `PATCH /guilds/<server>/stickers/<sticker>` with the new fields (an empty description clears it when the sticker had one). Press `delete sticker` twice inside 4 seconds: the request is `DELETE /guilds/<server>/stickers/<sticker>` and the row leaves the list. Press `load packs`: the request is `GET /sticker-packs` and rows show the pack name, sticker count, description and ID with `copy` and `get`. Type a pack ID in `PACK ID` and press `get pack`: the request is `GET /sticker-packs/<pack>` and the pack row shows. Type a sticker ID in `STICKER ID` and press `get sticker`: the request is `GET /stickers/<sticker>` and the edit form fills.
6. Open `TEMPLATES`. Press `load templates`: the request is `GET /guilds/<server>/templates`. Rows show the name, `code <code> · N uses · synced` and the link with the description, with `copy code`, `copy link`, `edit`, `sync` and `delete`. Type `My server` in `TEMPLATE NAME` and a description, then press `create template`: the request is `POST /guilds/<server>/templates` with `{ "name": "My server", "description": "<text>" }`. Press `edit` on a row, change the name or description and press `save template`: the request is `PATCH /guilds/<server>/templates/<code>`. Press `sync template`: the request is `PUT /guilds/<server>/templates/<code>`. Press `delete template` twice inside 4 seconds: the request is `DELETE /guilds/<server>/templates/<code>`. Type a code in `TEMPLATE CODE` and press `get template`: the request is `GET /guilds/templates/<code>` and the edit form fills. Bad input says `Add a template name first.`, `Add a template code first.` or `Template code is not valid.`
7. Open `USER`. Press `my servers`: the request is `GET /users/@me/guilds?with_counts=true` and rows show the name, `owner · N members · M online` and the ID with `copy` and `leave`. Press `leave`: the button turns into `sure?` and the notice says `Press leave again to leave <name>.` Press it again inside 4 seconds: the request is `DELETE /users/@me/guilds/<server>` and the row leaves the list.
8. Under `create DM`, type a user ID and press `create DM`: the request is `POST /users/@me/channels` with `{ "recipient_id": "<user>" }`. The result row shows `DM with <name>` and the channel ID with `copy` and `use`. Press `use`: the target channel becomes the DM channel and the notice says `DM channel <id> is the target.` Type a channel ID in `CHANNEL ID` (empty means the target channel) and press `send typing`: the request is `POST /channels/<channel>/typing` and the notice says `Typing sent to <channel>.`
9. Under `get user`, type a user ID and press `get user`: the request is `GET /users/<user>` and a row shows the name, `user · ID <id> · created <date>` and the avatar, banner and flags with `copy`. Under `my member profile`, press `load my member`: the request is `GET /users/@me/guilds/<server>/member` and the nick and bio fill. Change the nick or bio, pick an avatar or banner PNG, JPG or GIF file up to 10 MB and press `save my member`: the request is `PATCH /guilds/<server>/members/@me` with `nick`, `bio`, `avatar` and `banner` data URIs when set, plus the reason in `X-Audit-Log-Reason`. The note says `Saved my member: <name>.` Bad input says `Add a nick, bio, avatar or banner first.`, `Nick must be 32 characters or less.`, `Bio must be 190 characters or less.` or `Avatar must be a PNG, JPG, GIF or WebP data URI.`
10. Reload the page: the new fields, cards and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, the emoji manager lists, creates, edits and deletes with a second press, the sticker manager lists, creates from a file, edits, deletes, gets one and lists packs, the template manager lists, creates, edits, syncs, deletes and gets one, and the user tools list servers, leave with a second press, create a DM, use it as the target, send typing, look up a user and load and save my member. Run `node --test tests/round136.test.js` and `node tools/round136-check.js` (needs Playwright).

## 91. Profile editor, channel settings and fold filter (1.79.0)

1. Open COMPOSE with a token and a server text channel. Type `profile` in the filter box above the folds: only the `PROFILE` fold stays, it opens on its own and the note says `1 of 32 tools`. Press `clear`: every fold shows again and the note says `32 tools`. Type `zzz`: the note says `no tools match` and every fold hides. Press `Escape` in the filter box: every fold shows again.
2. Open `PROFILE`. The fold hint says `optional · my account name, avatar and banner`. Press `load profile`: in DevTools > Network the request is `GET /users/@me` with the token. A card shows the name, `ID <id> · created <date>` and the avatar, banner and flags, with `copy`. The note and notice say `Loaded profile @<name>.` and the log says `profile · loaded @<name>`. Press `copy`: the notice says `Profile ID copied.`
3. Type a new username and press `save profile`: the note and notice say `Press save profile again to change the username to <name>.` Press `save profile` again inside 5 seconds: the request is `PATCH /users/@me` with `{ "username": "<name>" }`. Pick a PNG, JPG or GIF file up to 10 MB in `AVATAR` or `BANNER`: the notice says `Avatar ready.` or `Banner ready.` and the fold hint says `new avatar` or `new banner`. Press `save profile`: the body adds `avatar` and `banner` data URIs. The note and notice say `Saved profile @<name>.` Press `save profile` with no changes: `Nothing changed.` Bad input says `Add a username first.`, `Username must be 2 to 32 characters.`, ```` `Username cannot contain @, #, :, ``` or discord.` ````, `Username cannot be everyone or here.`, `Pick a PNG, JPG or GIF file.` or `Avatar must be 10 MB or less.`
4. Open `CHANNEL EDIT` and press `load channel`: the request is `GET /channels/<channel>` and the new fields fill: `BITRATE`, `USER LIMIT`, `VOICE REGION`, `AUTO ARCHIVE`, `THREAD SLOWMODE`, `FORUM SORT`, `FORUM LAYOUT`, `DEFAULT REACTION` and `FORUM TAGS` (one line per tag as `name | emoji`). Change the bitrate, user limit, region, archive, thread slowmode, sort, layout, reaction or tags: the fold hint lists each pending change. Press `save channel`: the request is `PATCH /channels/<channel>` with only the changed fields: `bitrate`, `user_limit`, `rtc_region` (`null` when empty), `default_auto_archive_duration`, `default_thread_rate_limit_per_user`, `default_sort_order`, `default_forum_layout`, `default_reaction_emoji` (`{ "emoji_id": null, "emoji_name": "👍" }` for a unicode emoji or `{ "emoji_id": "<id>", "emoji_name": "<name>" }` for `name:id`), `available_tags` (existing tags keep `id` and `moderated`) and the reason in `X-Audit-Log-Reason`. Clear the region, reaction or tags to send `null` or `[]`. Bad input says `Bitrate must be 8000 to 384000.`, `User limit must be 0 to 10000.`, `Voice region must be 64 characters or less.`, `Auto archive must be 60, 1440, 4320 or 10080 minutes.`, `Thread slowmode must be 0 to 21600 seconds.`, `Forum sort must be 0 or 1.`, `Forum layout must be 0, 1 or 2.`, `Default reaction must be an emoji or name:id.`, `Tag name must be 1 to 20 characters.`, `Forum tags are limited to 20.` or `Reason must be 512 characters or less.`
5. Reload the page: the profile fields, the filter box and the new channel fields are empty and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and `load profile` and `save profile` say to add a token in token mode.

Pass: no page errors, the fold filter hides and shows folds and counts matches, the profile loads, copies the ID and saves a new username after a second press plus avatar and banner files, and the channel edit loads and saves the voice, stage, thread and forum settings with the reason. Run `node --test tests/round137.test.js` and `node tools/round137-check.js` (needs Playwright).

## 92. Polls, soundboard send and edit, voice states, invite targets and server webhooks (1.80.0)

1. Open COMPOSE with a token and a server text channel. Open `POLLS`. The fold hint says `optional · read voters or end a poll`. Type a message ID in `MESSAGE ID`, keep `ANSWER ID` `1`, `LIMIT` `25` and press `load voters`: in DevTools > Network the request is `GET /channels/<channel>/polls/<message>/answers/1?limit=25` with the token. Rows show the name, `ID <id>` and `bot` when it is a bot, with `copy`. The note says `Loaded N voters for answer 1.` and the log says `#<channel> · loaded N poll voters`. Press `copy`: the notice says `User ID copied.` Type an `AFTER USER ID` to add `&after=<id>`. Bad input says `Message ID must be 15 to 22 digits.`, `Answer ID must be 1 to 10.`, `Limit must be 1 to 100.` or `After user ID must be 15 to 22 digits.`
2. Press `end poll`: the button turns into `sure?` and the notice says `Press end poll again to close the poll on message <id>.` Press it again inside 4 seconds: the request is `POST /channels/<channel>/polls/<message>/expire`. A result card shows the question, `message <id> · ended`, the expiry, multi pick when set, and each answer with its vote count and `my vote`. The note and notice say `Poll ended on message <id>.`
3. Open `SOUNDBOARD`. Under `send sound`, type a voice channel ID in `VOICE CHANNEL ID` (empty means the target channel), a sound ID in `SOUND ID` and optionally a server ID in `SOURCE SERVER ID`. Press `send sound`: the request is `POST /channels/<channel>/send-soundboard-sound` with `{ "sound_id": "<id>" }` and `source_guild_id` when set. The note and notice say `Sound <id> sent to channel <channel>.` Bad input says `Channel ID must be 15 to 22 digits.`, `Sound ID must be 15 to 22 digits.` or `Source server ID must be 15 to 22 digits.`
4. Under `edit sound`, type a sound ID in `SOUND ID` and press `load sound`: the request is `GET /guilds/<server>/soundboard-sounds/<sound>` and the name, volume and emoji fields fill. Change the name, volume or emoji and type a reason, then press `save sound`: the request is `PATCH /guilds/<server>/soundboard-sounds/<sound>` with only the changed fields (`name`, `volume`, `emoji_id` and `emoji_name`) and the reason in `X-Audit-Log-Reason`. Type `none` in `NEW EMOJI` to send `emoji_id: null` and `emoji_name: null`. The note and notice say `Saved sound "<name>".` Press `save sound` with no changes: `Nothing changed.` Bad input says `Volume must be 0 to 1.` or `Sound name must be 2 to 32 characters.`
5. Open `VOICE`. Press `all regions`: the request is `GET /voice/regions` and the region rows show every region for the account. Under `voice state`, leave `USER ID` empty and press `load state`: the request is `GET /guilds/<server>/voice-states/@me`; type a user ID to read `/voice-states/<user>`. A card shows the name, the channel or `not in a voice channel`, `suppressed`, `wants to speak` and the mute, deaf, camera and stream flags with `copy`. Press `suppress`: the request is `PATCH /guilds/<server>/voice-states/@me` with `{ "suppress": true }`; `unsuppress` sends `false`. Type a channel ID in `MOVE TO CHANNEL ID` to add `channel_id`. Press `request to speak`: the body has `request_to_speak_timestamp` as an ISO time; `clear request` sends `null`. The note says `Suppress done for me.` and the log says `voice · suppress for me`.
6. Open `INVITE`. Press `load server invites`: the request is `GET /guilds/<server>/invites` and rows show `discord.gg/<code>`, the age and uses, the inviter and the channel name, with `copy` and `revoke`. Press `revoke`: the button turns into `sure?` and the notice says `Press revoke again to delete invite <code>.` Press it again inside 4 seconds: the request is `DELETE /invites/<code>` and the row leaves the list.
7. Under `invite target users`, type an invite code or link in `INVITE CODE OR LINK` and press `load targets`: the request is `GET /invites/<code>/target-users` and rows show `user <id>` with `copy` and `remove`. Type a user ID in `USER ID` and press `add user`: the request is `PUT /invites/<code>/target-users/<user>` and the row joins the list. Press `remove user` or a row `remove`: the request is `DELETE /invites/<code>/target-users/<user>` and the row leaves the list. Type user IDs in `BULK USER IDS` and press `bulk add`: the request is `POST /invites/<code>/target-users/bulk-add` with `{ "user_ids": [...] }`; `bulk remove` sends `POST /invites/<code>/target-users/bulk-delete`. Press `job status`: the request is `GET /invites/<code>/target-users/job-status` and the note shows `job <status> · <processed> of <total> users.` Bad input says `Invite code is not valid.`, `User ID must be 15 to 22 digits.`, `Add user IDs in bulk first.` or `Add up to 1000 user IDs.`
8. Open `WEBHOOKS`. Press `load server webhooks`: the request is `GET /guilds/<server>/webhooks` and rows show the name, `ID <id> · type <n> · channel <id>` and `token ready` or `no token in the reply`, with `use` and `copy`. Press `use`: the webhook URL fills and webhook mode turns on. Press `copy`: the notice says `Webhook ID copied.`
9. Reload the page: the new fields, cards and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, poll voters list and a poll ends with a second press, soundboard sounds send, load and save with only changed fields, all voice regions list and voice states load, suppress, unsuppress, move and change the speak request, server invites list and revoke with a second press, invite target users list, add, remove, bulk change and show the job status, and server webhooks list with use and copy. Run `node --test tests/round138.test.js` and `node tools/round138-check.js` (needs Playwright).

## 93. Role extras, event edit, auto mod edit, webhook edit and my DMs (1.81.0)

1. Open COMPOSE with a token and a server text channel. Open `ROLES`. The fold hint says `optional · list, edit, move, colors and icons`. Type a role name in `ROLE NAME`, a gradient `#ff0000,#00ff00` in `COLOR`, pick a small PNG in `ROLE ICON` and press `create role`: the note says `Role icon ready.`, the request is `POST /guilds/<server>/roles` with `{ "name": "...", "color": 16711680, "colors": { "primary_color": 16711680, "secondary_color": 65280 }, "icon": "data:image/png;base64,...", "hoist": false, "mentionable": false }`. The new row shows `gradient #ff0000 → #00ff00` and `icon`. Type `red` in `COLOR`: `Color must be a hex color like #ff0000.` Type `#ff0000,#00ff00,#0000ff`: `Holographic gradient must be #a9c9ff,#ffbbec,#ffc3a0.` Pick an icon and type an emoji: `Pick a role icon or an emoji, not both.`
2. Press `edit` on a role: the edit fields fill, the color field shows `#rrggbb` or the gradient, and the emoji field shows the emoji. Change the color to `#00ff00` and press `save role`: the request is `PATCH /guilds/<server>/roles/<role>` with only the changed fields. Press `clear icon`: the note says `Icon will be removed on save.` and `save role` sends `"icon": null`. Type `none` in `OR EMOJI`: `save role` sends `"unicode_emoji": null`. Press `up` or `down` on a role row: the request is `PATCH /guilds/<server>/roles` with an array of `{ "id", "position" }` and the row moves.
3. Open `EVENTS`. Press `edit` on an event: the edit fields fill. Change the name and press `save event`: the request is `PATCH /guilds/<server>/scheduled-events/<event>` with only the changed fields and the reason in `X-Audit-Log-Reason`. Change `TYPE` to `external`, type a location and press `save event`: the body has `entity_type: 3`, `channel_id: null`, `entity_metadata: { "location": "..." }` and `scheduled_end_time`. Pick a small PNG in `COVER IMAGE`: the note says `Cover image ready.` and `save event` sends `image` as a data URI. Press `clear image`: the note says `Cover image will be removed on save.` and `save event` sends `"image": null`. Press `save event` with no changes: `Nothing changed.` Bad input says `Load the event first.`, `Event ID must be 15 to 22 digits.`, `Add an end time.`, `Add a location.` or `Add a channel ID.`
4. Open `AUTO MOD`. Press `edit` on a rule: the edit fields fill with the name, action, keywords, regex, allow list, mention limit, preset, alert channel, timeout minutes, custom message, exempt lists and the enabled switch. Change the name or the action and press `save rule`: the request is `PATCH /guilds/<server>/auto-moderation/rules/<rule>` with `trigger_metadata`, `actions`, `exempt_roles`, `exempt_channels`, `enabled` and the reason in `X-Audit-Log-Reason`. Press `save rule` with no changes: `Nothing changed.` Bad input says `Load the rule first.`, `Rule ID must be 15 to 22 digits.`, `Add a rule name.` or `Add an alert channel ID.`
5. Open `WEBHOOKS`. Press `edit` on a channel or server webhook row: the edit fields fill. Type a new name and press `save webhook`: the request is `PATCH /webhooks/<webhook>` with `{ "name": "..." }` and the reason in `X-Audit-Log-Reason`. Pick a small PNG in `NEW AVATAR`: the note says `Avatar ready.` and `save webhook` sends `avatar` as a data URI. Press `clear avatar`: the note says `Avatar will be removed on save.` and `save webhook` sends `"avatar": null`. Type a channel ID in `MOVE TO CHANNEL ID`: `save webhook` sends `channel_id`. Press `save webhook` with no changes: `Nothing changed.` Bad input says `Load the webhook first.`, `Webhook ID must be 15 to 22 digits.`, `Webhook name cannot contain clyde or discord.` or `Channel ID is not valid.`
6. Open `USER`. Under `my DMs`, press `load my DMs`: the request is `GET /users/@me/channels` and rows show the name, `ID <id> · dm` or `group dm`, the people count and the recipients, with `copy` and `use`. Press `copy`: the notice says `DM channel ID copied.` Press `use`: the channel ID fills the target field and the notice says `DM channel <id> is the target.`
7. Reload the page: the new fields, cards and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, roles save gradients, icons, emojis and positions, events load and save changed fields with a cover image, auto mod rules load and save the trigger, actions, exempt lists and state, webhooks load and save a new name, avatar and channel, and my DMs list with copy and use. Run `node --test tests/round139.test.js` and `node tools/round139-check.js` (needs Playwright).

## 94. Ban lookup, list members, thread member lookup, webhook message lookup, get emoji and guild tag (1.82.0)

1. Open COMPOSE with a token and a server text channel. Open `MODERATION`. Type a user ID in `USER ID` and press `load ban`: the request is `GET /guilds/<server>/bans/<user>` and a card shows `@name`, `ID <id>` and `reason: <text>` or `no reason`, with `copy`. Press `copy`: the notice says `User ID copied.` A user who is not banned says `This user is not banned.` and the card hides. Bad input says `User ID must be 15 to 22 digits.` and a missing permission says `No permission to read bans.`
2. Open `MEMBERS`. The fold hint says `optional · find or list server members`. Under `list members`, set `LIMIT` to `2` and `AFTER USER ID` to a user ID: the hint says `lists 2 members after <id>`. Press `list members`: the request is `GET /guilds/<server>/members?limit=2&after=<id>` and rows show the name, `ID <id> · @name · N roles`, `bot` when it is a bot and `joined <date>`, with `copy` and `mention`. The note says `Loaded 2 members.` Bad input says `Member limit must be 1 to 1000.` or `After user ID must be 15 to 22 digits.` A missing permission says `No permission to list members. Bots need the GUILD_MEMBERS intent.`
3. Open `THREADS` with a thread channel as the target. Under `thread members`, type a user ID in `USER ID` and press `load member`: the request is `GET /channels/<thread>/thread-members/<user>?with_member=true` and one row shows the name, `ID <id> · @name`, `joined <date> · flags <n> · N roles`. The note says `Loaded thread member @<name>.` A user who is not in the thread says `That user is not in this thread.` Bad input says `User ID must be 15 to 22 digits.` and a text channel says `Use a thread ID in the channel field first.`
4. Switch to webhook mode and open `EDIT A MESSAGE`. Type a message ID in `MESSAGE ID` and optionally a thread ID in `THREAD ID`, then press `load webhook message`: the request is `GET /webhooks/<id>/<token>/messages/<message>?thread_id=<thread>` with no auth header, `NEW TEXT` fills with the message text and the note says `Loaded webhook message <id> from @<name> · N embeds · M files.` A message with no text says `Webhook message <id> has no text.` Bad input says `Edit message ID must be 15 to 22 digits.` or `Thread ID must be 15 to 22 digits.` A missing message says `Webhook message not found.` and a bad token says `Webhook token is invalid.`
5. Open `EMOJIS`. Type an emoji ID in `EMOJI ID` and press `get emoji`: the request is `GET /guilds/<server>/emojis/<emoji>`, `NEW NAME` and `NEW ROLES` fill and the emoji joins the list. The note says `Loaded emoji <name>.` Bad input says `Emoji ID must be 15 to 22 digits.` A missing emoji says `Emoji not found.` and a missing permission says `No permission to read that emoji.`
6. Open `USER`. Type a user ID in `USER ID` and press `get user`: the card shows `tag <tag>` when the user has a guild tag. Open `PROFILE` and press `load profile`: the profile card shows `tag <tag>` too.
7. Reload the page: the new fields, cards and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, one ban loads with its reason, the member list reads a page with limit and after and shows the roles count, one thread member loads with flags and roles, one webhook message loads in webhook mode and fills the edit text, one emoji loads and fills the edit fields, and the guild tag shows on the user card and the profile card. Run `node --test tests/round140.test.js` and `node tools/round140-check.js` (needs Playwright).

## 95. Event recurrence, message extras and member extras (1.83.0)

1. Open COMPOSE with a token and a server text channel. Open `EVENTS`. Under `create event`, type a name, a start time, a channel ID and set `REPEAT` to `every week` and `WEEKDAY` to `Wednesday`. Press `create event`: the request is `POST /guilds/<server>/scheduled-events` with `recurrence_rule: { "start": "...", "frequency": 2, "interval": 1, "by_weekday": [2] }`, the note says `Created event "<name>" · every week on Wednesday.` and the row shows `every week on Wednesday`.
2. Set `REPEAT` to `every month`, `WEEK OF MONTH` to `first` and `WEEKDAY` to `Friday`: `create event` sends `recurrence_rule: { "start": "...", "frequency": 1, "interval": 1, "by_n_weekday": [{ "n": 1, "day": 4 }] }`. Set `REPEAT` to `every year`, `MONTH` to `12` and `DAY OF MONTH` to `31`: the body has `frequency: 0`, `by_month: [12]` and `by_month_day: [31]`. Set `REPEAT` to `every 2 weeks` and `WEEKDAY` to `Monday`: the body has `interval: 2` and `by_weekday: [0]`. Set `REPEAT` to `every weekday`: the body has `frequency: 3` and `by_weekday: [0, 1, 2, 3, 4]`. Set `REPEAT` to `none`: no `recurrence_rule` is sent.
3. Press `edit` on an event with a repeat: the recurrence fields fill. Change `REPEAT` and press `save event`: the request is `PATCH /guilds/<server>/scheduled-events/<event>` with `recurrence_rule` and the new rule. Set `REPEAT` to `none` and press `save event`: the body has `recurrence_rule: null`. Change the start time with a repeat and press `save event`: the body has `scheduled_start_time` and `recurrence_rule.start` with the new time. Press `save event` with no changes: `Nothing changed.`
4. Open `RECENT`. Press `load recent`: rows show the extras after the ID and time, for example `reply to @ana · 1 file`, `forwarded · sticker wave`, `1 embed · 2 files · pinned` or `poll · thread Talk · command /ping`.
5. Open `EDIT A MESSAGE` with a token. Type a message ID and press `load message`: the note says `Loaded message <id> from @<name> · <extras>.` In webhook mode press `load webhook message`: the note says `Loaded webhook message <id> from @<name> · <extras>.`
6. Open `MEMBERS`. Search or list members: rows show `boosting since <date>` when the member boosts and `pending` when screening is not done. Type a user ID in `USER ID` and press `find member`: the card shows the same extras.
7. Reload the page: the new fields, cards and rows are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, events create and save with a repeat rule and clear it, recent rows and loaded messages show the extras, and member rows show boosting since and pending. Run `node --test tests/round141.test.js` and `node tools/round141-check.js` (needs Playwright).

## 96. Card messages, message flags, attachment editing and server info (1.84.0)

1. Open COMPOSE with a token and a server text channel. Open `CARD` under `EMBED`. Turn on `send as a card`, type `#63d69b` in `ACCENT`, type `https://example.com/card.png` in `IMAGE` and turn on `spoiler card`: the fold hint says `card on · accent #63d69b · spoiler · image`, the preview shows the accent bar, the message text, the image and `accent #63d69b · spoiler · image`. Type a message and press Start: the request is `POST /channels/<channel>/messages` with no `content`, `flags: 32768`, and `components: [{ "type": 17, "accent_color": 6543003, "spoiler": true, "components": [{ "type": 10, "content": "..." }, { "type": 14, "divider": true, "spacing": 1 }, { "type": 12, "items": [{ "media": { "url": "https://example.com/card.png" } }] }] }]`. The receipt note adds `· card` and the copied receipt says `Card: spoiler`. Press `clear card`: the fields clear and the hint says `optional · send as a components v2 card`.
2. Attach a file named `pic.png` and add a link button in `BUTTONS`: the card body adds `{ "type": 13, "file": { "url": "attachment://pic.png" } }` and the link button row, and the send is multipart. In webhook mode a card send goes to the webhook URL with `with_components=true`.
3. Turn on a card with an embed, a poll, stickers or a theme: Start stops with `Cards cannot use an embed.`, `Cards cannot use a poll.`, `Cards cannot use stickers.` or `Cards cannot use a theme.` A bad accent says `Card accent must be a hex color like #63d69b.`, a bad image says `Card image must start with http://, https:// or attachment://.` and a missing file image says `Card image needs an attached file named <name>.`
4. Open `RECENT` and press `load recent`: rows show the new flags after the ID and time, for example `1 embed · 1 file · voice message · card · silent · 1 spoiler file · flagged explicit, gore`. Press `load message` in `EDIT A MESSAGE`: the note shows the same extras.
5. In `EDIT A MESSAGE`, press `load message` for a message with files: the `FILES` list shows each file name, a `spoiler` switch and an `alt text` input, and the hint says `2 files`. Change the alt text and the spoiler switch and press `edit message`: the request is `PATCH /channels/<channel>/messages/<message>` with `attachments: [{ "id": "...", "description": "...", "is_spoiler": true }]` and no `content` when the text is empty. Type a different message ID: the `FILES` list hides. In webhook mode `load webhook message` fills the same list and `edit webhook message` sends the same `attachments` array.
6. Open `MEMBERS` and search or list members: rows show `rejoined`, `onboarding done`, `bypasses verification` or `onboarding started` on the joined line. Open `SERVER` and press `load server`: the server card adds a row with `locale en-US · mfa elevated · nsfw age restricted · max 500000 members · video 25 · stage video 50 · system flags 2`.
7. Reload the page: the card switch, accent and image stay, the loaded files are gone and the notes reset. Press `Clear saved`: the fields clear, the notes reset, and the new buttons say to add a token in token mode.

Pass: no page errors, a card sends with the components v2 flag and no content in token, webhook and forum starters, card conflicts and bad fields stop Start, recent rows and loaded messages show the new flags, loaded files edit alt text and spoiler, member rows show flags and the server card shows the extra info. Run `node --test tests/round142.test.js` and `node tools/round142-check.js` (needs Playwright).

## 97. Reverse queue (1.85.0)

1. Open COMPOSE and type three lines in MESSAGES: `alpha`, `bravo`, `charlie`. Press `reverse queue` in the queue tools: the box reads `charlie`, `bravo`, `alpha`, the notice says `Reversed 3 lines.` and the board shows the new order.
2. Press `undo`: the box reads `alpha`, `bravo`, `charlie` again.
3. Type a fenced block between two lines (`a`, a fenced block, `b`) and press `reverse queue`: the block stays whole and moves as one row.
4. Type one line, or the same line twice, and press `reverse queue`: the notice says `Need at least two different lines to reverse.` and the box does not change.
5. Reload the page: the queue stays as it was and the new button is still in the queue tools.

Pass: no page errors, reverse queue flips the lines, undo restores them, fenced blocks stay whole and short queues are left alone. Run `node --test tests/round143.test.js` and `node tools/round143-check.js` (needs Playwright).

## 98. Channel info extras (1.86.0)

1. Open COMPOSE with a token and a server text channel. Press `Check channel`: the request is `GET /channels/<channel>` and a channel info card shows under the channel line. The first row shows `#<name>` and `ID <id> · text · position <n>`. The next rows show `N messages sent · last pin <date>` when Discord returns them, `last message <id> · <date>` with `edit`, `reply` and `copy`, `parent <id> · N overwrites · flags <names>`, `bitrate <n> · user limit <n> · region <name> · video 720p`, `thread slowmode <n> s · forum sort <name> · forum layout <name> · default reaction <emoji> · N tags · N applied tags`, `N members · N messages`, `N recipients · owner <id> · icon <hash> · managed · app <id>` and `topic: <text>` when those fields are set. The notice adds a short summary of the extras.
2. Press `edit` on the last message row: `MESSAGE ID` in `EDIT A MESSAGE` fills with the last message ID and the fold opens. Press `reply`: `REPLY TO MESSAGE ID` in TIMING fills with the same ID. Press `copy`: the notice says `Last message ID copied.`
3. Check a forum channel: the card shows the forum rows and `flags requires tag`. Check a group DM: the card shows the recipients, owner, icon, managed and app rows and the notice says `Direct messages are blocked.` Check a missing channel: the card hides.
4. Reload the page: the card is gone until the next `Check channel`. Press `Clear saved`: the card hides and the fields clear.

Pass: no page errors, the channel info card shows the extra fields, the last message actions fill the edit and reply IDs and copy the ID, the forum and group DM rows show, and a missing channel hides the card. Run `node --test tests/round144.test.js` and `node tools/round144-check.js` (needs Playwright).

## 99. Card collapsibles, overflow menus, thumbnails, group DM recipients and shuffle queue (1.87.0)

1. Open COMPOSE with a token and a server text channel. Open `CARD` under `EMBED`. Type `hello card` in MESSAGES and turn on `send as a card`. Type `https://example.com/t.png` in `THUMBNAIL`, pick `medium` in `THUMBNAIL SIZE` and turn on `spoiler thumbnail`: the fold hint says `card on · thumbnail medium` and the preview shows a small square thumbnail next to the text. Press Start: the request is `POST /channels/<channel>/messages` with `flags: 32768` and `components: [{ "type": 17, "components": [{ "type": 9, "components": [{ "type": 10, "content": "hello card" }], "accessory": { "type": 11, "media": { "url": "https://example.com/t.png" }, "size": 3, "spoiler": true } }] }]`. The receipt note adds `· card`.
2. Press `add collapsible` under `COLLAPSIBLE ITEMS`: a row appears. Type `More` in the label, `hidden **text**` in the text, `extra` in the description and turn on `open at start`. The hint adds `1 collapsible` and the preview shows a `▸ More` tag. Press Start: the container adds `{ "type": 24, "items": [{ "label": "More", "components": [{ "type": 10, "content": "hidden **text**" }], "description": "extra", "expanded": true }] }`. A row with no label says `Collapsible item 1 needs a label.`, a row with no text says `Collapsible item 1 needs text.` and an empty row drops on save.
3. Press `add overflow link` under `OVERFLOW MENU LINKS`: a row appears. Type `Docs` in the label, `https://example.com/docs` in the URL, `Read the docs` in the description and `Links` in the group. Add a second link `Help` with `https://example.com/help` in the same `Links` group and a third link `Top` with `https://example.com/` and no group. The hint adds `3 overflow links` and the preview shows `↗ Docs`, `↗ Help` and `↗ Top`. Press Start: the container adds an action row `{ "type": 1, "components": [{ "type": 25, "groups": [{ "label": "Links", "components": [{ "type": 26, "label": "Docs", "style": 3, "url": "https://example.com/docs", "description": "Read the docs" }, { "type": 26, "label": "Help", "style": 3, "url": "https://example.com/help" }] }, { "components": [{ "type": 26, "label": "Top", "style": 3, "url": "https://example.com/" }] }] }] }`. A bad URL says `Overflow item 1 URL must start with http:// or https://.` and a missing label says `Overflow item 1 needs a label.` Press `clear card`: the thumbnail fields, the collapsible rows and the overflow rows clear.
4. Open `USER` with a token and a group DM channel as the target. Under `group DM`, leave `CHANNEL ID` empty, type a user ID in `USER ID`, a token in `ACCESS TOKEN` and `pal` in `NICK`, then press `add recipient`: the request is `PUT /channels/<target>/recipients/<user>` with `{ "access_token": "...", "nick": "pal" }` and the notice says `Added user <user> to the group DM.` The log and the note never show the access token. Press `remove recipient`: the request is `DELETE /channels/<target>/recipients/<user>` with no body and the notice says `Removed user <user> from the group DM.` Bad input says `Add a group DM channel ID first.`, `Add a user ID first.` or `Add the user access token first.` `Clear saved` clears the fields.
5. Open COMPOSE and type four lines in MESSAGES. Press `shuffle queue` in the queue tools: the box shows the same lines in a new order, the notice says `Shuffled 4 lines.` and `undo` puts the old order back. A fenced block stays whole and moves as one row. One line says `Need at least two lines to shuffle.` and the same line twice says `Need at least two different lines to shuffle.`
6. Reload the page: the card thumbnail, the collapsible items and the overflow links stay; the group DM fields are empty and the notes reset. Press `Clear saved`: the fields clear and the group DM buttons say to add a token in token mode.

Pass: no page errors, a card sends the section thumbnail, the collapsible items and the grouped overflow links, the group DM tools add and remove a recipient without logging the access token, and shuffle queue reorders whole rows with undo. Run `node --test tests/round145.test.js` and `node tools/round145-check.js` (needs Playwright).

## 100. Create group DM, user connections, add member, delete server and random range (1.88.0)

1. Open `USER` with a token. Under `create group DM`, type two access tokens on separate lines in `ACCESS TOKENS` and `123456789012345678: pal` in `NICKS`. Press `create group DM`: the request is `POST /users/@me/channels` with `{ "access_tokens": ["...", "..."], "nicks": { "123456789012345678": "pal" } }`. The DM row shows `Group DM ...` with the recipients and `ID <id> · N recipients`, the notice says `Created group DM <id> with N recipients.`, the token and nick fields clear and the log never shows an access token. An empty token list says `Add at least one access token.`, ten tokens say `Use up to 9 access tokens.` and a nick line without a colon says `Nick line 1 needs USER ID: NICK.`
2. Press `load connections`: the request is `GET /users/@me/connections` and the rows show the type, name, ID and flags such as `verified · visible · friend sync · activity · two-way · 1 app`. `copy` copies the connection ID and the notice says `Connection ID copied.`
3. Open `MEMBERS` with a token and a server channel. Under `add member`, type a user ID, an access token, a nick, two role IDs, and turn on `mute`. Press `add member`: the request is `PUT /guilds/<guild>/members/<user>` with `{ "access_token": "...", "nick": "Pal", "roles": ["...", "..."], "mute": true }`. The notice says `Added user <user> to the server with 2 roles.` and the access token field clears. A missing token says `Add the user access token first.`, a bad role ID says `Role IDs must be 15 to 22 digits.` and a 403 says `No permission to add that member.`
4. Open `SERVER` with a token and a server channel you own. Under `danger zone`, press `delete server`: the button reads `sure?` and the notice says `Press delete server again to delete <name>. This cannot be undone.` Press it again within 4 seconds: the request is `DELETE /guilds/<guild>`, the server info card hides and the notice says `Deleted server <name>.` A 403 says `Only the server owner can delete a server.`
5. In COMPOSE, type `roll {random:1-6}` in MESSAGES: the preview shows a number from 1 to 6. The INSERT bar has a `range` button that drops `{random:1-6}` at the caret. A bad range such as `{random:6-1}` falls back to a 4-digit number like the plain `{random}` token.
6. Reload the page: the group DM token fields, the member add fields and the notes reset; the connection rows and the server card are gone until the next load. Press `Clear saved`: the new fields clear and the notes reset.

Pass: no page errors, create group DM sends the tokens and nicks without logging them, connections list with copy, add member sends the body without logging the access token, delete server asks for a second press, and the range token fills a number from min to max. Run `node --test tests/round146.test.js` and `node tools/round146-check.js` (needs Playwright).

## 101. Repo agent (1.89.0)

1. Run `node tools/agent-cli.mjs status`: it prints `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`, the wins/tries line, one line per action kind and the blocked list (or `blocked: none`).
2. Run `node tools/agent-cli.mjs run --dry-run`: it prints the report line for the best available action and writes nothing. `git status --short` stays clean.
3. Run `node tools/agent-cli.mjs run --json`: the JSON has `observation` (version, tests, checks, ci, errors, deps, timestamp), `candidates` (each with `id`, `kind`, `context`, `title`, `reason`, `base`, `score`, `expected`), `chosen`, `result` and `memory` (`hit_rate`, `per_kind`, `blocked`). `.agent/memory.json` gains one history entry and `.agent/observation.json` updates.
4. Open the panel CHECK tab: the REPO AGENT strip shows one line like `agent: Save the latest observation snapshot · hit rate 100% (1/1) · 0 blocked`. Press `run agent`: the line and the notice show the new report, and the tries count goes up by one. Switch to the paper theme: the strip keeps the paper ticket look and the green pill button.
5. Put a bad memory in browser storage and reload the page: the agent repairs it (`agent: Repair the agent memory`) and the next press saves the observation snapshot. In the repo, corrupt `.agent/memory.json` and run the CLI: the first run repairs it.
6. Remove one line from the README docs list, set the README `npm test` count to 1, remove the Repo agent section, or set `package-lock.json` version to 1.0.0: the agent picks the matching fix, applies it once and the next run sees the check pass.

Pass: no page errors, the CLI commands and the panel line show the same report format, memory keeps the schema and the history cap, and every action is safe and idempotent. Run `node --test tests/round147.test.js` and `node tools/round147-check.js` (needs Playwright).

## 102. Smarter repo agent learning (1.90.0)

1. Run `node tools/agent-cli.mjs status`: each action kind shows wins, losses, the plain rate, its confidence label and percent, the recent weighted rate and the failure streak. Blocked actions show `retry after <time>`.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the JSON adds `explored` and `skipped_blocked`, every candidate has `learned_rate`, `blocked` and `cooldown_left_ms`, and the observation includes the new checks `research_note`, `observation_current` and `agent_clean` plus `tests_signature`.
3. Run `node tools/agent-cli.mjs run` twice: the second run reuses the saved test result when no tracked file changed (fast), and `.agent/observation.json` shows `observation_current` ok and `tests_signature`.
4. Remove `docs/research/round-1.90.0.md` and run `node tools/agent-cli.mjs run`: the agent picks `Create the round research note`, writes the file from the real observation, and the next run sees the check pass. Add `docs/ROUND148.md` or a new research file without a README line: `Fix the README docs list` adds it.
5. Put a leftover `.agent/memory.json.tmp-1` file and run the CLI: `Clean leftover agent temp files` removes it. A second run says the folder is clean.
6. Force two failures of the same kind and context in memory: the action is blocked and skipped for 24 hours; after the cooldown the agent tries it again once, explores the next ranked action while it is blocked, and a success clears the block and resets the streak.
7. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`. Press `run agent`: the line and notice update, and `DS_AGENT.status().per_kind` shows confidence, weighted rate and streak.

Pass: no page errors, the CLI shows confidence and cooldown, the new checks and actions work and stay idempotent, blocked actions wait for the cooldown, and the panel line keeps the shared format. Run `node --test tests/round148.test.js` and `node tools/round148-check.js` (needs Playwright).

## 103. Sharper repo agent (1.91.0)

1. Run `node tools/agent-cli.mjs status`: each action kind still shows wins, losses, the plain rate, confidence, recent rate and streak, and now adds one `context <name>:` line per context with wins, losses, recent rate, streak and last time. The `--json` status adds `contexts` for each kind plus `recency_half_life_ms`, `streak_penalty` and `explore_after_tries`.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes the new checks `docs_stale`, `package_scripts` and `blocks_fresh` plus a `git` object (head, branch, dirty, ahead, behind). Every candidate has a `streak` field; the report adds `explore_reason`.
3. Add a stale line like `- \`docs/ROUND999.md\`: old.` to the README docs list and run `node tools/agent-cli.mjs run`: the agent picks `Prune stale README docs entries` and removes the line. Delete a core npm script such as `agent:status` from `package.json` and run the CLI: it picks `Sync the npm scripts` and puts the script back. A second run sees both checks pass.
4. Put an expired blocked entry (older than 24 hours) in `.agent/memory.json` whose check passes and run the CLI: it picks `Prune expired agent blocks` and removes the entry from memory. An expired block whose check still fails is retried instead of pruned.
5. Let one action kind win 5 or more times in memory while another failing check has an untried action: the next cycle tries the untried action once, the report has `explored: true` and `explore_reason: "untried_action"`, and the cycle after that goes back to the top action. Old history fades with a 7 day half-life and a failure streak lowers the score.
6. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`. Press `run agent`: the line and notice update, and `DS_AGENT.status().per_kind` shows `contexts` with per-context wins, losses, recent rate and streak.
7. Renders: `docs/renders/panel-round149-1440x900.png`, `docs/renders/panel-round149-1920x1080.png` and `docs/renders/panel-round149-390x844.png`.

Pass: no page errors, the CLI shows context stats, the three new checks and actions work and stay idempotent, expired blocks are pruned only when they are not needed, untried exploration marks the report, and the panel line keeps the shared format. Run `node --test tests/round149.test.js` and `node tools/round149-check.js` (needs Playwright).

## 104. Better repo agent (1.92.0)

1. Run `node tools/agent-cli.mjs status`: the top shows the report line, wins, tries and the recent window (`recent 10: ... · trend up|down|flat`). Each kind and context shows confidence, recent rate, streak and trend, and blocked entries show the cooldown in hours and the retry time. The `--json` status adds `recent`, `max_cooldown_ms` and per-kind and per-context `trend`.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes the new checks `round_note` and `memory_consistent`, and `ci_workflow` now reports that the workflow runs `npm run check`. The `ci` object adds `local_head`.
3. Delete `docs/ROUND150.md` and run `node tools/agent-cli.mjs run`: the agent picks `Create the round note` and writes a real note from the observation; the next run sees `round_note` and `docs_stale` pass. Write a short `docs/ROUND150.md` (`todo`) and run again: the agent replaces it with the real note.
4. Delete `.github/workflows/check.yml` (or remove its `npm run check` step) and run the CLI: it picks `Create the CI workflow` and writes the real workflow file. A second run sees `ci_workflow` pass.
5. Put inconsistent stats in `.agent/memory.json` (for example `tries: 5` with `wins: 1, losses: 0`, or a history kind missing from stats) and run the CLI: `memory_consistent` fails, the agent picks `Repair the agent memory`, rebuilds the stats from the history and drops blocks the history does not support. A second run changes nothing.
6. Force three failures of the same kind and context: the block waits 48 hours instead of 24; a failed retry after the wait doubles the cooldown again up to 7 days. The recent window and trend follow the newest outcomes.
7. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`. Press `run agent`: the line and notice update, and `DS_AGENT.status()` shows `recent`, `max_cooldown_ms` and the trends.
8. Write a test result JSON file and run `node tools/agent-cli.mjs run --tests-json result.json`: the observation uses that test count and the agent saves the snapshot without running the suite. A missing or broken file stops with a clear error.

Pass: no page errors, the CLI shows the recent window, confidence and trend, the new checks and actions work and stay idempotent, the cooldown doubles on failed retries, and the panel line keeps the shared format. Run `node --test tests/round150.test.js` and `node tools/round150-check.js` (needs Playwright).

## 105. Harder repo agent (1.93.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows a `recent` window in `--json`, and a blocked entry shows `last_detail` and `last_failed_at`. The CLI blocked line ends with `last: <error>`.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes `security_policy` and `git.dirty_files`; `ci_workflow` reports the hardening state.
3. Delete `SECURITY.md` (or remove its reporting section) and run `node tools/agent-cli.mjs run`: the agent picks `Create the security policy` and writes the real policy; a second run sees `security_policy` pass.
4. Put a workflow that runs `npm run check` but uses `actions/checkout@v4` and no `permissions:` block in `.github/workflows/check.yml`: `ci_workflow` fails with `is not hardened`, and `node tools/agent-cli.mjs run` replaces it with the pinned workflow.
5. Make the README `## Repo agent` section incomplete (for example remove the memory path) and run the CLI: `fix_readme_agent_section` updates the section in place. Write a research note without `## Notes` or a round note without the current version: the agent rewrites the note.
6. Give the top action 3 tries with the last one failed and another failing check with an untried action: the next cycle tries the untried action and reports `explore_threshold: 3`. With clean history the threshold stays 5.
7. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows the per-kind and per-context `recent` windows.

Pass: no page errors, the security policy check and action work and stay idempotent, the hardened workflow check replaces weak workflows, incomplete notes and README sections are repaired, exploration starts after 3 tries on a recent failure, and the panel line keeps the shared format. Run `node --test tests/round151.test.js` and `node tools/round151-check.js` (needs Playwright).

## 106. Calmer repo agent (1.94.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows `win streak N`, and `--json` adds `win_streak` to each kind and context. Each candidate in `run --dry-run --json` adds `confidence`, `confidence_label` and `win_streak`.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes the new `changelog_entry` check and reads package files through the read cache.
3. Remove the `## <version>` entry from the top of `CHANGELOG.md` and run `node tools/agent-cli.mjs run`: the agent picks `Create the changelog entry` and adds a dated entry with a bullet at the top. Remove only the date or the bullet: the same action repairs it. A second run changes nothing.
4. Write a research note for the current version without the version string (or without `## Notes`): `research_note` fails and `create_research_note` rewrites the note.
5. Win a few cycles in a row: `status` shows a growing `win_streak` for that kind and context; a failure resets it to zero.
6. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows `win_streak` for each kind and context.

Pass: no page errors, the changelog check and action work and stay idempotent, the research note version rule holds, the win streak follows the newest outcomes, and the panel line keeps the shared format. Run `node --test tests/round152.test.js` and `node tools/round152-check.js` (needs Playwright).

## 107. Tidier repo agent (1.95.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows `best win streak N`, and `--json` adds `best_win_streak`. `run --dry-run --json` adds `checks_ok` and `checks_failed` to the observation.
2. Delete `LICENSE` (or remove its grant line) and run `node tools/agent-cli.mjs run`: the agent picks `Create the license file` and writes the real MIT license; a second run sees `license_file` pass.
3. Clear the description after the colon on a README docs line (for example `- \`docs/ROUND153.md\`:`) and run the CLI: `docs_index` fails and `Fix the README docs list` rebuilds the line with a real description.
4. Give the top action a recent failure while another failing check has a healthier action (base 0.6 or more, higher learned rate, no block): the next cycle tries the healthier action and reports `explore_reason: "healthier_action"`.
5. Win several cycles in a row: `status` shows `best win streak` above the current `win streak`; a failure resets only the current streak.
6. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows `best_win_streak` for each kind and context.

Pass: no page errors, the license check and action work and stay idempotent, empty docs descriptions are repaired, the healthier action rule switches away from a recent failure, and the panel line keeps the shared format. Run `node --test tests/round153.test.js` and `node tools/round153-check.js` (needs Playwright).

## 108. Sturdier repo agent (1.96.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows confidence, recent rate, streaks, `best win streak` and trend. `run --dry-run --json` adds `contributing_guide` and `gitignore` to the observation (24 checks) and `best_win_streak` to each candidate.
2. Delete `CONTRIBUTING.md` (or remove its `## Tests` section) and run `node tools/agent-cli.mjs run`: the agent picks `Create the contributing guide` and writes the real guide; a second run sees `contributing_guide` pass.
3. Remove `.agent/*.tmp-*` or `*.log` from `.gitignore` and run the CLI: `gitignore` fails and `Fix the .gitignore file` adds only the missing lines. A second run changes nothing.
4. Give the top action a falling recent trend while another failing check has a healthier action (base 0.6 or more, higher learned rate, no block): the next cycle tries the healthier action and reports `explore_reason: "healthier_action"`.
5. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows the same fields. Renders: `docs/renders/panel-round154-1440x900.png`, `docs/renders/panel-round154-1920x1080.png`, `docs/renders/panel-round154-390x844.png` and `docs/renders/panel-round154-paper-1440x900.png`.

Pass: no page errors, the contributing guide and `.gitignore` checks and actions work and stay idempotent, the healthier action rule reacts to a falling trend, candidate ties use the best win streak, and the panel line keeps the shared format. Run `node --test tests/round154.test.js` and `node tools/round154-check.js` (needs Playwright).

## 109. Wiser repo agent (1.97.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows confidence, recent rate, streaks, `best win streak` and trend. `run --dry-run --json` adds `readme_license` and `package_engines` to the observation (26 checks) and keeps `best_win_streak` on each candidate; the agent test runner uses `--test-concurrency=2` to run at most two test files at once.
2. Remove the `## License` section from `README.md` (or write `## License` with no MIT or LICENSE text) and run `node tools/agent-cli.mjs run`: the agent picks `Fix the README license section` and writes the real section; a second run sees `readme_license` pass.
3. Remove `engines` from `package.json` (or set `engines.node` to `>=18`) and run the CLI: `package_engines` fails and `Set the Node engine in package.json` sets `engines.node` to `>=22` while keeping every other key. A second run changes nothing.
4. Give the top action 5 or more tries and another failing check a low-confidence action (2 tries, base 0.6 or more, score at least 60% of the top score, not blocked): the next cycle tries it and reports `explore_reason: "low_confidence_action"`. Untried actions still report `untried_action`.
5. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows the same fields. Renders: `docs/renders/panel-round155-1440x900.png`, `docs/renders/panel-round155-1920x1080.png`, `docs/renders/panel-round155-390x844.png` and `docs/renders/panel-round155-paper-1440x900.png`.

Pass: no page errors, the README license and Node engine checks and actions work and stay idempotent, the low-confidence rule explores after a well tried top action without overriding untried exploration, and the panel line keeps the shared format. Run `node --test tests/round155.test.js` and `node tools/round155-check.js` (needs Playwright).

## 110. Smarter repo agent (1.98.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows confidence, recent rate, fast rate, streaks, `best win streak` and trend. `run --dry-run --json` adds `package_metadata` and `dependabot_config` to the observation (28 checks) and keeps `fast_rate` on each candidate.
2. Change `"license"` in `package.json` to `"Apache-2.0"` (or set `"private"` to `false`) and run `node tools/agent-cli.mjs run`: the agent picks `Fix the package metadata` and sets the MIT license and `"private": true` while keeping every other key; a second run changes nothing.
3. Remove `.github/dependabot.yml` (or remove its weekly schedule) and run the CLI: `dependabot_config` fails and `Create the Dependabot config` writes the real weekly npm config; a second run changes nothing.
4. Give the top action 8 or more tries and another unblocked action one try with a past success, a base of 0.55 or more and a score at least 50% of the top score: the next cycle tries it and reports `explore_reason: "single_try_action"`. Untried and low-confidence actions still run first.
5. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows the fast rate for each kind and context. Renders: `docs/renders/panel-round156-1440x900.png`, `docs/renders/panel-round156-1920x1080.png`, `docs/renders/panel-round156-390x844.png` and `docs/renders/panel-round156-paper-1440x900.png`.

Pass: no page errors, the package metadata and Dependabot config checks and actions work and stay idempotent, the fast rate and single-try rule work, and the panel line keeps the shared format. Run `node --test tests/round156.test.js` and `node tools/round156-check.js` (needs Playwright).

## 111. Time-aware repo agent (1.99.0)

1. Run `node tools/agent-cli.mjs status`: each kind and context shows confidence, recent rate, fast rate, streaks, `best win streak` and trend; `--json` keeps the same fields and adds `time_aware` (false without a clock). `run --dry-run --json` adds `readme_install` to the observation (29 checks).
2. Remove the `## Install` section from `README.md` (or remove `Tampermonkey` or `discord-spammer.user.js` from it) and run `node tools/agent-cli.mjs run`: the agent picks `Fix the README install steps` and adds or repairs the section before `## Updates` (or `## License`); a second run sees `readme_install` pass and changes nothing.
3. Give the top action 12 or more tries and another unblocked action 3 to 7 tries with a base of 0.6 or more, a fast rate of 0.75 or more and a score at least 50% of the top score: the next cycle tries it and reports `explore_reason: "medium_confidence_action"`. Untried, low-confidence, single-try and blocked actions keep their old order.
4. Call `status` with a `now` clock (or pass `now` in a test) and compare the learned, fast and context rates with the same memory without a clock: old results fade with the 7 day half-life and `time_aware` is true. Without a clock the saved numbers stay the same.
5. Open the panel CHECK tab: the REPO AGENT strip keeps the one-line report `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; `DS_AGENT.status()` shows the same fields. The panel line and renders are unchanged from round 156.

Pass: no page errors, the README install check and action work and stay idempotent, the medium-confidence rule explores after a well tried top action, time-aware status fades old results, and the panel line keeps the shared format. Run `node --test tests/round157.test.js` (no new browser check runs in this round).
