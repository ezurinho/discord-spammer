# Discord Spammer

A Tampermonkey panel for Discord Web. It queues chat messages in the channel that is open behind the panel, waits a human gap, and writes a log of the run.

Dry run is on by default and returns on every page load. The script fills the message box, waits, and clears it. It does not send until you turn dry run off for that session.

![Discord Spammer panel over a mock Discord page](docs/panel.png)

## Features

- Queue up to 50 lines and repeat them up to 50 times, with a hard cap of 200 sends per run.
- Three orders: in order, shuffle each pass, or pick at random.
- Random gap between 3 seconds and 1 hour. Default is 10 to 18 seconds.
- Typing pause from 120 ms to 5 seconds before Enter, and an optional start delay.
- Long break after a set number of messages. The default is 45 seconds after every 8.
- Templates: `{n}`, `{total}`, `{time}`, `{date}`, `{random}`, `{pick:red|blue}`.
- Dry run, live mode, and an end sound.
- Progress, next-send countdown, time left, and sent/failed counts.
- **CADENCE** chart: the real gap between the last sends, with the average, the low, the last and the peak in text.
- **PACE** chart: the real sends in the last 60 seconds, in twelve 5-second bars, next to the planned peak minute. A local soft cap of 20 per minute turns the bars red. It is not a Discord limit.
- **RUNWAY** strip: the planned sends, their breaks and the total time from the current queue and timing. It uses no send history.
- **HOLD** switch: a running queue pauses at the next safe point when the tab is hidden. It does not resume by itself. The switch is on by default.
- **CHECK** tab: installed version, newer release, browser, open channel, queue data, safety mode, and the last error with a cause. It reads saved panel data and writes nothing.
- Keyboard tabs: Left/Right Arrow, Home and End move between Compose, Timing, Log and Check.
- Draggable panel, compact mode, and three themes: paper, night, mint.
- Config export and import as JSON. Copy the log as text.
- Shortcut `Alt+Shift+S` to show or hide the panel. `Alt+Shift+X` stops a run.
- No bot token and no separate app. The script only touches the page DOM.
- One optional network call: **Run check** asks GitHub for the latest release. It times out after 4 seconds and never sends chat data.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome, Edge, Firefox, or another browser that supports userscripts.
2. Open the [raw userscript](https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js). Tampermonkey opens the install page.
3. Open `https://discord.com/channels/...` in the same browser.
4. The panel sits at the bottom right. Press `Alt+Shift+S` if it is hidden.

The script runs on `discord.com`, `ptb.discord.com`, and `canary.discord.com`. It does not run in the Discord desktop app.

## Quick start

1. Open a server channel. The panel shows the channel name in its top card.
2. Write one message per line in **Compose**.
3. Keep **Dry run** on. Press **Start**. The box fills and clears; the log says `[dry]`.
4. Open **Timing** and set the gap, typing pause, and break.
5. Open **CHECK** and press **Run check**. It shows the installed version, release state, browser, channel, queue and last error.
6. Turn dry run off only in a server where you have permission and people expect the messages.

## Safety rails

The tool is built to stop common accidents:

- Dry run is the default.
- Direct messages are blocked. The panel reads the URL and refuses `/channels/@me/...`.
- `@everyone` and `@here` become `@ everyone` and `@ here` before the queue is built. The panel does not ping a whole server.
- The gap cannot go below 3 seconds. The hard cap is 200 sends per run.
- The run stops after 3 failed sends, after a channel change, or when the queue is done.
- The message box must be empty at the start. The script will not mix its text with your draft.

## Limits

- Discord changes its DOM. This script uses the message box and the Send button, not the API. A Discord update can break it.
- Slowmode, missing permission, or a server-side block can stop a send. The log shows the error, and three errors stop the run.
- The script cannot tell whether a message is welcome. You must do that.
- Sending automated messages as a user can break Discord's rules. [Discord bans self-bots](https://support.discord.com/hc/en-us/articles/115002192352-Rate-Limits-and-How-to-Avoid-Them) and [bulk messages](https://discord.com/guidelines). Use a test server that you own. Do not use this to harass people, raid a server, or send ads.

This project is not affiliated with Discord or Tampermonkey.

## How it compares

I checked the public options on 13 December 2026. Most are selfbots: they ask for a user token and run outside the browser. That is a different risk and a different setup.

| Tool | Form | Targets | Modes | Dry run | Panel | Token |
| --- | --- | --- | --- | --- | --- | --- |
| [Vencord AutoMessageSender](https://github.com/Ar7340/Discord-Auto-Messages-Vencord) | Vencord plugin | Up to 10 channels | Sequence, random interval | No | Yes, in Discord | No |
| [kyan Spammer](https://github.com/kyan0045/Spammer) | Node selfbot | Many channels | Random list, delete after send | No | Terminal | Yes |
| [fanesz Discord-Spam-Bot](https://github.com/fanesz/Discord-Spam-Bot) | Node selfbot | Many channels | Repeat, undo | No | Terminal | Yes |
| [T-D Message Spammer](https://github.com/T-D-Organization/Discord-Message-Spammer) | Python | One channel | Single, list, sequential | No | Terminal | Yes |
| [nonrice discord-auto-message](https://github.com/nonrice/discord-auto-message) | Python | One channel | One message, random sleep | No | None | Yes |
| **Discord Spammer** | **Userscript** | **Open channel** | **Order, shuffle, random** | **Yes** | **Yes, shadow DOM** | **No** |

What this adds: a browser-only install, a panel that does not fight Discord CSS, dry run, templates, a real queue, planned breaks, and hard stops. What it gives up: multiple channels at once and message deletion. Both are common in selfbots and both make the tool easier to use for a raid. This one stays on the channel you have open.

## Development

```sh
npm run build   # build discord-spammer.user.js from src/
npm test        # 38 tests, no dependencies
npm run check   # build check, syntax check, tests
npm run test:browser  # real Chromium panel check (needs Playwright)
```

`preview.html` is a mock Discord page. Open it with `?preview=1`, or use the file URL, to see the panel without Discord. The screenshot above comes from that page.

Files:

- `src/core.js`: config, queue, templates, limits, cadence, runway, pace, hidden-tab hold. Has no DOM code.
- `src/doctor.js`: read-only setup report and version comparison.
- `src/ui.js`: shadow DOM panel, controls, run loop, charts, doctor UI.
- `src/boot.js`: Discord selectors, send path, channel watch.
- `tools/build.js`: joins the files and writes the userscript.
- `tests/core.test.js`: limits, order, template, runway, hold and metadata tests.
- `tests/doctor.test.js`: saved-data doctor, release comparison, error cause and cadence.
- `docs/RESEARCH-R51.md`: the three sources used for the 1.1.2 UI and safety work.
- `docs/RESEARCH-R52.md`: the sources and fit for PACE, the size cut and the chart text.
- `docs/VERIFY.md`: manual checks for a real browser.

## License

MIT. See [LICENSE](LICENSE).

Made by [ezurinho](https://github.com/ezurinho).
