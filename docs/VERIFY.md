# Verify Discord Spammer

Use a test server you own. Keep dry run on for the first checks. Do not paste a real token in a screenshot or a report.

## 1. Install

1. Install the userscript from the raw URL in the README.
2. Open any `https://discord.com/channels/` page. The target channel does not need to be open.
3. The panel shows `DRY RUN` and the **SEND BY API** box. If it is hidden, press `Alt+Shift+S`.

Pass: the panel is visible, and **Channel ID** and **Token** are empty on the first load.

## 2. Start gate

1. Add two messages.
2. Press **Start** with both fields empty.

Pass: the panel stays `STANDBY`, the notice is red, and it asks for a Channel ID or a token. No run starts.

## 3. Dry run

1. Paste a valid Channel ID and a test token.
2. Keep **Dry run** on. Press **Start**.
3. Open DevTools > **Network** and filter `api/v9`.

Pass: the log shows `channel … · dry run · message` for each line. The Network panel shows no request to `discord.com/api/v9`. The run ends at `DONE`.

## 4. Channel name

1. Press **Check channel**.
2. Read the line under the fields.

Pass: it shows `#name · channel ready`. If it shows `Token expired or invalid` or `No permission in that channel`, stop and fix the token or the permission. A direct message channel shows `Direct messages are blocked`. A live start with an unchecked DM channel ID also shows that message and does not send.

## 5. Live send

Use a private test channel.

1. Turn dry run off. The tag changes to `LIVE`.
2. Queue one short message.
3. Press **Start**.
4. Read the log and the channel.

Pass: one message appears in the target channel even when another channel or a DM is open in the window. The log shows the channel, the time and `sent`. The token is not in the log. When the channel was not checked, one GET reads its type before the first send.

## 6. 401 and 403

1. Paste a wrong token. Press **Check channel** or start a run.

Pass: the panel says `Token expired or invalid` and the log shows `401 token expired`. A token without Send Messages in that channel shows `No permission in that channel` and `403 no permission`.

## 7. 429

This is hard to force by hand. If a run gets a `429`:

Pass: the log shows `429 · wait Ns`, the run stays active, the same message is tried after the wait, and the failed count does not grow. The next real send appears after the wait.

## 8. Clear saved

1. Press **Clear saved**.

Pass: both fields are empty, the token input is back to `password`, the channel name line asks for a channel ID and a token, and the log says the saved token and channel were cleared. A reload keeps them empty.

## 9. Queue and timing

1. Put three lines in **Messages** and keep dry run on.
2. Set **Max gap** to 3 seconds.
3. Start, pause, resume, then stop.

Pass: the queue respects the order and the 3 second gap. Pause holds the countdown. Stop ends the run. The run stops after 3 real failures, never on a 429 wait.

## 10. Existing UI checks

1. Press Right Arrow, End and Home on the tabs.
2. Look at **CADENCE**, **PACE** and **RUNWAY** after two dry-run sends.
3. Switch to another browser tab during a run.
4. Open **CHECK** and press **Run check**.

Pass: focus moves between Compose, Timing, Log and Check. The charts show real numbers. A hidden tab pauses the run. CHECK shows nine rows, including `API access` and `Send channel`, and names the first item to fix. It never shows the token.

## Automated check

```sh
npm run check
```

Pass: the build is current, the userscript parses, and all 47 tests pass. The Chromium check covers the start gate, dry-run no API call, the token mask, the log, the queue, the tabs, the hidden hold, PACE and CHECK:

```sh
npm run test:browser
```

Checks 4, 5, 6 and 7 need a real Discord account and token. Use a test server.
