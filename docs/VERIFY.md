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
2. Read the seven rows.

Pass: installed script shows `v1.1.0`; newer release shows the latest tag or `not checked` with the error; browser, account, channel, queue and last error each show a value and a cause. The panel writes nothing and sends no message.

## 8. Cadence

1. Keep dry run on and send two messages with a 3 second gap.
2. Look at **CADENCE**.

Pass: two bars appear with heights in proportion to the gaps, and the label shows `Avg 3.xs · 2 gaps`. A reload keeps the last 12 gaps.

## 9. Pause and channel change

1. Start a run with a 10 second gap.
2. Press **Pause**. Wait 5 seconds. Press **Resume**.
3. Start again and switch to another channel.

Pass: pause holds the countdown, resume sends the next line, and a channel change stops the run with a warning.

## Automated check

```sh
npm run check
```

Pass: build is current, the userscript parses, and all 23 tests pass. The browser send path and the CHECK screen are covered by the Chromium preview check. Checks 2 and 6 are the real Discord checks.
