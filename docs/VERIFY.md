# Verify Discord Spammer

Use a test server you own. Keep dry run on for the first checks.

## 1. Install

1. Install the userscript from the raw URL in the README.
2. Open `https://discord.com/channels/` and pick a server channel.
3. The panel shows `#channel` and `DRY RUN`. If it is hidden, press `Alt+Shift+S`.

Pass: the panel is visible and the channel name matches the open channel.

## 2. Dry run

1. Put two lines in **Messages**.
2. Set **Max gap** to 3 seconds.
3. Press **Start**.
4. Watch the Discord message box.

Pass: the box fills with the first line, stays for the typing pause, clears, and the log shows `[dry]` entries. No message appears in the chat. The run ends at `DONE`.

## 3. Templates

1. Set the message to `test {n}/{total} {time}`.
2. Run two messages in dry run.

Pass: the box shows `test 1/2` with the current time, then `test 2/2`.

## 4. Mentions

1. Set the message to `hello @everyone and @here`.
2. Run it in dry run.

Pass: the box shows `hello @ everyone and @ here`. The panel does not create a mass mention.

## 5. Direct messages

1. Open a direct message at `/channels/@me/...`.

Pass: the panel shows `DM blocked` and Start does not run.

## 6. Live send

Use a private test channel.

1. Turn dry run off. The tag changes to `LIVE`.
2. Queue one short message.
3. Press **Start**.
4. Press **Stop** during the next gap, then start again.

Pass: one message appears, the log shows `sent`, and Stop ends the run before the next send. The message box is empty at the end.

## 7. Check my setup

1. Open **CHECK** and press **Run check**.
2. Read the nine rows.

Pass: installed script shows `v1.1.3`; newer release shows the latest tag or `not checked` with the error; browser, account, channel, queue, pace, safety mode and last error each show a value and a cause. The next-step line names the first item to fix. The panel writes nothing and sends no message.

## 8. Pace

1. Keep dry run on and send two messages with a 3 second gap.
2. Look at **PACE**.

Pass: twelve bars appear, the label shows `2 in the last 60s`, and the plan says
`plan peak 2/min`. The text names the local soft cap of 20 per minute and says
it is not a Discord limit. The bars turn red only at 20 or more sends in the
minute.

## 9. Cadence

1. Keep dry run on and send two messages with a 3 second gap.
2. Look at **CADENCE**.

Pass: one bar appears with the real gap, the text shows `Avg 3.xs · 1 gap`, and the labels show `Low`, `Last` and `Peak` values. A reload keeps the last 12 gaps.

## 10. Runway

1. Put three lines in **Messages**.
2. Keep the default timing.
3. Look at **RUNWAY**.

Pass: the strip has three ticks, the label shows `3 sends · ~31s`, and the detail names the 10–18s gap range. Change the break to 1 and check that a taller amber tick marks the break.

## 11. Keyboard tabs

1. Press `Tab` until the Compose tab has focus.
2. Press Right Arrow, End and Home.

Pass: focus moves to Timing, Check and Compose. The selected pane changes with focus, and only the active tab is in the normal tab sequence.

## 12. Hidden tab hold

1. Keep dry run on. Start two messages with a 3 second gap.
2. Switch to another tab. Wait one second, then come back.

Pass: the panel shows `PAUSED`, the notice says the tab is hidden, and no message is sent in the background. It does not resume by itself. Press Resume to finish.

## 13. Pause and channel change

1. Start a run with a 10 second gap.
2. Press **Pause**. Wait 5 seconds. Press **Resume**.
3. Start again and switch to another channel.

Pass: pause holds the countdown, resume sends the next line, and a channel change stops the run with a warning. The hidden-tab hold does not start a second send.

## Automated check

```sh
npm run check
```

Pass: build is current, the userscript parses, and all 38 tests pass. The browser send path, tabs, runway, PACE and CHECK screen were checked in Chromium for 1.1.3. `npm run test:browser` repeats that check when Playwright and Chromium are available. Checks 2 and 6 are the real Discord checks.
