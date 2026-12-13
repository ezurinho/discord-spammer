# Discord Spammer

A Tampermonkey panel for Discord Web. It sends queued messages by **Channel ID** and **token** through Discord API v9. The target channel does not need to be open in the window.

Dry run is on by default and returns on every page load. Dry run makes no API call. It only writes the planned message to the log.

![Discord Spammer panel over a mock Discord page](docs/panel.png)

## Features

- **Channel ID** and **Token** fields. The panel saves both in this browser under `ds.api.v1`, so you do not type them again.
- **Show** and **Hide** for the token field. **Clear saved** removes the stored token and channel ID.
- **Check channel** reads `GET /api/v9/channels/{id}` and shows the channel name. Use it to confirm the target before a run.
- Sends `POST /api/v9/channels/{id}/messages` with the token in the `Authorization` header. The token is never in the URL.
- The token is never written to the log, the panel text or the repo. The field is a password input.
- A `429` response reads `retry_after`. The run waits that long, then tries the same message. A rate limit is not a failed send.
- `401` says **Token expired or invalid**. `403` says **No permission in that channel**.
- The log names the channel, the time, the result and the message for each try: dry run, sent, 429, 401, 403 or other.
- Start is blocked with a red warning when the token is empty or the Channel ID is not valid.
- Queue up to 50 lines and repeat them up to 50 times, with a hard cap of 200 sends per run.
- Three orders: in order, shuffle each pass, or pick at random.
- Random gap between 3 seconds and 1 hour. Default is 10 to 18 seconds.
- Typing pause from 120 ms to 5 seconds, and an optional start delay.
- Long break after a set number of messages. The default is 45 seconds after every 8.
- Templates: `{n}`, `{total}`, `{time}`, `{date}`, `{random}`, `{pick:red|blue}`.
- Dry run, live mode, and an end sound.
- Progress, next-send countdown, time left, and sent/failed counts.
- **CADENCE** chart: the real gap between the last sends, with the average, the low, the last and the peak in text.
- **PACE** chart: the real sends in the last 60 seconds, in twelve 5-second bars, next to the planned peak minute. A local soft cap of 20 per minute turns the bars red. It is not a Discord limit.
- **RUNWAY** strip: the planned sends, their breaks and the total time from the current queue and timing.
- **HOLD** switch: a running queue pauses at the next safe point when the tab is hidden. It does not resume by itself.
- **CHECK** tab: installed version, newer release, browser, API access, send channel, queue data, safety mode, pace and the last error.
- Keyboard tabs: Left/Right Arrow, Home and End move between Compose, Timing, Log and Check.
- Draggable panel, compact mode, and three themes: paper, night, mint.
- Config export and import as JSON. The export does not include the token.
- Shortcut `Alt+Shift+S` to show or hide the panel. `Alt+Shift+X` stops a run.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome, Edge, Firefox, or another browser that supports userscripts.
2. Open the [raw userscript](https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js). Tampermonkey opens the install page.
3. Open `https://discord.com/channels/` in the same browser. Any Discord page works; the target channel can stay closed.
4. The panel sits at the bottom right. Press `Alt+Shift+S` if it is hidden.

The script runs on `discord.com`, `ptb.discord.com`, and `canary.discord.com`. It does not run in the Discord desktop app.

## Find the channel ID

1. Open Discord **User Settings**.
2. Open **Advanced** and turn on **Developer Mode**.
3. Right-click the target channel and press **Copy Channel ID**.
4. Paste the number in **Channel ID**. It is a long number, not the `#name`.

## What the token is

The token is the secret string that Discord Web sends in its `Authorization` header. It is not a bot token and it is not the channel ID. It gives full access to your Discord account, so treat it as a password.

- Read it from your own browser only. Open DevTools, open **Network**, pick a Discord request and read its `Authorization` header.
- Never share it, never paste it in a chat, and never put it in a file or a screenshot.
- Discord can expire or revoke it. The panel then shows **Token expired or invalid**.
- Automated user messages can break Discord's rules. Use a test server that you own. Do not use this to harass people, raid a server, or send ads.

The panel stores the token in this browser's `localStorage`. A script on the Discord page can read that storage. Use the **Clear saved** button on a shared computer.

## Quick start

1. Paste the **Channel ID** and your **Token** in **Compose**.
2. Press **Check channel**. The name appears under the fields. If the API says `401` or `403`, fix the token or the permission first.
3. Write one message per line.
4. Keep **Dry run** on. Press **Start**. The log shows `dry run` for each try, and no API call is made.
5. Turn dry run off only in a test server where you have permission.
6. Press **Clear saved** when you finish on a shared computer.

## Safety rails

- Dry run is the default, and it makes no API call.
- Start needs a valid Channel ID and a token. The panel shows a red warning and does not run without them.
- Direct messages are blocked. A live run reads an unchecked channel type first and refuses type 1 and 3. The open page can be a DM; only the target channel ID matters.
- `@everyone` and `@here` become `@ everyone` and `@ here` before the queue is built.
- The gap cannot go below 3 seconds. The hard cap is 200 sends per run.
- The run stops after 3 failed sends. A `429` wait does not count as a failure.
- A `429` waits for the `retry_after` value from Discord before the next try.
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
| **Discord Spammer** | **Userscript** | **One channel ID** | **Order, shuffle, random** | **Yes** | **Yes, shadow DOM** | **Yes, saved in this browser** |

What this adds: a browser panel, dry run, a real queue, planned breaks, a channel name check, a rate-limit wait and hard stops. The target channel can stay closed. What it gives up: multiple channels at once and message deletion. This one sends to one channel ID.

## Development

```sh
npm run build   # build discord-spammer.user.js from src/
npm test        # 47 tests, no dependencies
npm run check   # build check, syntax check, tests
npm run test:browser  # real Chromium panel check (needs Playwright)
```

`preview.html` is a mock Discord page. Open it with `?preview=1` to see the panel without Discord. Dry run works there. A live API send needs a real Discord page.

Files:

- `src/core.js`: config, queue, templates, limits, cadence, runway, pace, hidden-tab hold. Has no DOM code.
- `src/api.js`: channel ID and token checks, request builder, 429/401/403 results, channel name read. The token only goes in the header.
- `src/doctor.js`: read-only setup report and version comparison. It shows if a token is saved, never the token.
- `src/ui.js`: shadow DOM panel, API fields, run loop, charts, doctor UI.
- `src/boot.js`: Discord host check, panel mount, API send path.
- `tools/build.js`: joins the files and writes the userscript.
- `tests/core.test.js`: limits, order, template, runway, hold and metadata tests.
- `tests/api.test.js`: header request, 429 wait, dry-run no call, start gate, live channel check, 401/403 and channel name.
- `tests/doctor.test.js`: saved-data doctor, release comparison, error cause and cadence.
- `docs/RESEARCH-R51.md`: the three sources used for the 1.1.2 UI and safety work.
- `docs/RESEARCH-R52.md`: the sources and fit for PACE, the size cut and the chart text.
- `docs/VERIFY.md`: manual checks for a real browser.

## License

MIT. See [LICENSE](LICENSE).

Made by [ezurinho](https://github.com/ezurinho).
