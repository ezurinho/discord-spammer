# Discord Spammer

A Tampermonkey panel for Discord Web. It sends queued messages to one channel by
channel ID, so the target channel does not need to be open.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome, Edge or Firefox.
2. Open the [userscript](https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js) and confirm the install.
3. Open `https://discord.com/channels/`. The panel sits at the bottom right;
   press `Alt+Shift+S` if it is hidden. The script runs on `discord.com`,
   `ptb.discord.com` and `canary.discord.com`, not in the desktop app.

## Use

1. Turn on Discord **Developer Mode**, right-click the target channel, and copy
   its **Channel ID**. It is a long number, not the `#name`.
2. Paste the ID in **Compose**. The script detects the token from the page, or
   you can paste your own. Press **Check channel** to confirm the name.
3. Write one message per line, then press **Start**. **Dry run** is on by
   default and makes no API call.
4. Turn dry run off only in a server you own. Press `Alt+Shift+X` to stop.
5. Press **Clear saved** on a shared computer.

## Features

- **Queue**: up to 50 lines, repeat up to 50 times, or `0` until Stop with a
  2000-send cap. Three orders: in order, shuffle each pass, or random.
- **Timing**: Legit delay from 1 to 3600 seconds (default 3); Rage has no delay
  but still waits on a `429`. Optional typing pause, start delay, long breaks
  and `{n}`, `{total}`, `{time}`, `{date}`, `{random}`, `{pick:a|b}` templates.
- **Safety**: Start needs a valid channel ID and a token; DMs are refused;
  `@everyone` and `@here` are defused; three failed sends stop the run.
- **Run monitor**: queue budget, **Next up**, cadence and pace charts, runway,
  a run receipt with **Copy receipt**, a read-only **Check my setup** tab, and a
  draggable flat panel with three themes that fits 360 px.
- **Presets**: 36 short dividers and block text pieces, including `EZUR`.
- **Update**: one check per boot, cached for six hours, with a download link
  only when a newer release exists.

## Limits and risks

The token is a **user token**. Sending messages with it is a self-bot: it breaks
the [Discord Terms](https://discord.com/terms) and the
[community guidelines](https://discord.com/guidelines), and Discord can ban the
account. Use a test server that you own. Do not harass people, raid a server or
send ads. The token is stored in this browser's `localStorage`, so a script on
the Discord page can read it. Never share it.

A `429` waits for `retry_after`; a `401` means the token is expired or invalid;
a `403` means the channel denies the send. Slowmode, missing permissions or a
server block can stop a run. This project is not affiliated with Discord or
Tampermonkey.

## Build

```sh
npm run check   # build check, syntax check and tests
npm test        # unit tests only
```
