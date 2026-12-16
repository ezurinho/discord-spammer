# Round 76 — Channel tokens and split long lines (1.19.0)

## Decision

Two gaps were left after channel rotation and the long-line warning. A queue
that walks several channels could not name the channel each message reached,
while the scheduler/bot tools in the niche expose a `{channel}` placeholder
that resolves per target; and a line over Discord's 2000-character limit is a
hard board error with only a drop button, so a long paste had to be split by
hand. This round fills both without adding a request, a storage key or a
token read.

Sources checked (2026-12-16):

- Mimu bot variables — `{channel}` is the channel mention and `{channel_name}`
  the plain name, resolved per event —
  https://docs.mimu.bot/autoresponder/resources/variables-placeholders-and-functions
- greed responder placeholders — `{channel}` among the channel variables —
  https://greed.best/docs/configuration/messages/responder
- AutoSender templates and variables — dynamic placeholders in saved messages —
  https://autosender.digital/docs/index.html
- Tareno Discord 2000-character splitter — breaks at natural points and
  reviews chunks for markdown that needs closing —
  https://tareno.co/tools/discord-character-counter
- MeoCord `splitMessage` — line end first, then last whitespace, never inside
  an emoji or a letter and its accent; code blocks closed and reopened —
  https://meocord.dev/docs/latest/api/utilities/splitMessage
- AfoxDesignz vc-splitLargeMessages — splits long Discord messages into
  several, code blocks included —
  https://github.com/AfoxDesignz/vc-splitLargeMessages

## Change

- **Core** (`src/core.js`):
  - `renderTemplate` reads `context.channel` and `context.channelId` when they
    are given and fills `{channel}` / `{channelid}` (case-insensitive like the
    other tokens). Without a channel context both stay literal, so a preview
    never invents a name. Spintax, `{pick:...}`, `{n}`, `{total}` and the rest
    behave as before.
  - `splitLongMessages(text, limit)` splits queue blocks longer than the limit
    (default 2000) into messages under it. A plain block breaks at line ends,
    then at the last space that fits, then at the last whole character, never
    between the two halves of a surrogate pair. A fenced block is closed and
    reopened around each piece with its opening line (language included), as
    long as the wrapper leaves at least 10 characters of body room. It returns
    `{ text, split, added, count, limit }`; blocks that fit come back
    unchanged.
  - `queueBoard(text)` adds `over`: the number of items above the 2000-char
    hard limit. `parseMessages` keeps throwing the same error for an
    over-limit line.
- **UI** (`src/ui.js`, `src/ui-shell.js`):
  - The queue tools add `split over 2000`, hidden until `board.over > 0`.
    `splitLongQueue()` calls the core helper, writes the result through the
    normal MESSAGES input event (so board, preflight and budget repaint),
    shows `Split N long line(s) into M messages.` and the button hides once
    the queue fits.
  - The run loop picks the rotation target before rendering the template and
    passes `channel: sendLabel` and `channelId: sendChannel`, so `{channel}`
    names the channel that send really goes to; the empty-message skip still
    does not advance the rotation turn. `paintNextUp` passes the first channel
    in the rotation (or an empty context when no channel is set).
  - COMPOSE gets `channel` and `channel id` insert buttons for the caret.

## Limits kept

- No new Discord request, no new storage key, no change to sends, delays,
  caps, window, retries, rotation, repeat guard or slowmode. Dry run still
  makes no API call.
- A single channel ID behaves exactly as before; `{channel}` resolves to its
  label and `{channelid}` to its ID.
- Splitting is a local composer edit only. A split can raise the message count
  past the 50-row queue limit, in which case the existing board error stays.
- The split button appears only above the 2000-char hard limit, not for the
  1800-char warning; `drop over 1800` and the preflight `drop long` fix are
  unchanged.

## Verification

- Unit: `tests/round76.test.js` (channel tokens with and without context,
  short/fenced/over-limit/surrogate splitting, `queueBoard().over`, parser
  error unchanged, panel contract and no-storage/no-network handler check,
  version agreement).
- Browser: `tools/round76-check.js` headless Chromium — channel tokens across
  a dry run over two channels, next-up preview, split button click, RGB
  animation running and stopped under reduced motion, layout at 1920x1080,
  1366x768, 1280x800, 1024x768 and 360x800 with screenshots in
  `docs/renders/panel-round76-*.png`.
