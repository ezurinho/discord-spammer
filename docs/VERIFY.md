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

## 7. Pause and channel change

1. Start a run with a 10 second gap.
2. Press **Pause**. Wait 5 seconds. Press **Resume**.
3. Start again and switch to another channel.

Pass: pause holds the countdown, resume sends the next line, and a channel change stops the run with a warning.

## Automated check

```sh
npm run check
```

Pass: build is current, the userscript parses, and all core tests pass. The browser send path is not covered by these tests. Checks 2 and 6 are the real send checks.
