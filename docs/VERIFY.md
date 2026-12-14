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

Pass: focus moves between Compose, Timing, Presets, Log and Check. The charts show real numbers. A hidden tab pauses the run. CHECK shows twelve rows, including `Browser storage`, `Preset data`, `Update source`, `API access` and `Send channel`, and names the first item to fix. It never shows the token.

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

## 12d. Light DOM fallback (1.4.0)

1. Open **CHECK**. Read **Panel mount**. It says `shadow DOM`.
2. Press **Use light DOM**. The page reloads and the panel uses a normal prefixed container with prefixed CSS, not a shadow root.
3. Press **Use shadow DOM** to return.

Pass: the panel looks and works the same in both modes. Keyboard input, paste and **Use open channel** still work. The mount choice is saved in this browser. This is the escape path if a real Discord page still cancels keys before the shadow field. Use it before you report the keyboard bug again.

## Automated check

```sh
npm run check
```

Pass: the build is current, the userscript parses, and all 75 tests pass. The Chromium check covers a hostile document capture handler, the window guard, typing, Backspace, Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+X, Tab, multiline paste, channel paste, **Use open channel**, the start gate, dry-run no API call, the token mask, the log, the queue, the tabs, mode selection, repeat 0, the preset search, preset art at 360 px and 1400 px, the Rage rate, the worker clock under a hidden visibility flag, the light DOM fallback, PACE and CHECK:

```sh
npm run test:browser
```

Checks 5, 6, 7, 8 and 10b need a real Discord account and token. Use a test server. The auto token check needs a Discord page that has sent a request. This round did not use a real token or a real Discord account. The template writer did not force a real `429`; the wait path is covered by fixtures.
