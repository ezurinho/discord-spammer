# Round 1.61.0 research

Date: 2026-12-23. Sources read before the design.

## Attachment spoilers

Source: Discord Developer Docs, Change Log, "Attachment Editing and
is_spoiler Param"
(https://docs.discord.com/developers/change-log#attachment-editing-and-is_spoiler-param).

- Attachments can be marked as a spoiler by setting `is_spoiler: true` in
  the attachment request object. Apps can read the flag `IS_SPOILER`
  (`1 << 3`) on the attachment object.
- The legacy `SPOILER_` filename prefix will continue to mark
  attachments as a spoiler, but not all spoilered attachments have the
  prefix.
- The panel uses Discord API v9. The `is_spoiler` field was added to the
  current docs in 2026 and the legacy prefix works in every version, so
  this round prefixes the upload filename with `SPOILER_` once.

Source: Discord Developer Docs, Message Resource, Attachment Object
(https://docs.discord.com/developers/resources/message#attachment-object).

- The `attachments` metadata array uses the file name, so the metadata
  name matches the upload name (with the prefix).

## Sticker IDs

Source: Discord Developer Docs, Message Resource, Create Message
(https://docs.discord.com/developers/resources/message#create-message).

- `sticker_ids` is an array of snowflakes: IDs of up to 3 stickers in
  the server to send in the message.
- At least one of `content`, `embeds`, `sticker_ids`, `components`,
  `files[n]`, `poll` or `shared_client_theme` is required.
- Sticker IDs are snowflakes, 15 to 22 digits, like channel and message
  IDs.

Source: Discord Developer Docs, Channel Resource, Start Thread in Forum
or Media Channel
(https://docs.discord.com/developers/resources/channel#start-thread-in-forum-or-media-channel).

- The forum thread message params object takes `sticker_ids` beside
  `content`, `embeds`, `components` and `attachments`.

Source: Discord Developer Docs, Webhook Resource, Execute Webhook
(https://docs.discord.com/developers/resources/webhook#execute-webhook).

- Execute Webhook has no `sticker_ids` field. Stickers need token mode,
  so Start blocks a webhook run with stickers and says so.

## Markdown format bar

Source: Discord Developer Docs, Reference, Message Formatting
(https://docs.discord.com/developers/reference#message-formatting).

- Bold: `**text**`. Italic: `*text*` or `_text_`.
- Inline code: `\`code\``. Block quote: `> text` at the start of a line.
- Spoiler: `||text||`.
- Masked link: `[text](https://example.com)`.

## Why this feature

- Round 1.60.0 added alt text to each file. A spoiler switch is the next
  small file control: some images should stay blurred until clicked.
- Stickers are a common Discord message part and the API takes up to 3
  sticker IDs. The panel had no way to send them.
- The message box had no quick markdown helpers. A small format bar
  makes bold, italic, code, spoiler, quote and link one click away.

## Design

- Each attachment row gets a `spoiler` checkbox. When it is on, the
  upload name gets the `SPOILER_` prefix once. The attachment hint adds
  `N spoiler(s)` and the preflight adds `marks N file(s) as spoiler`.
- The `STICKERS` field sits under the attachments box. It takes up to 3
  sticker IDs, comma or space separated. `core.stickerIdsFromConfig`
  checks the list and `api.cleanStickerIds` checks the request side.
- Token sends and forum thread starters carry `sticker_ids`. Webhook
  mode blocks stickers with `Stickers need token mode.` The preflight
  adds `sends N sticker(s)` or `stickers: <error>`. The receipt adds
  `Stickers: N sticker(s)`.
- The format bar sits above the message box with buttons for bold,
  italic, code, spoiler, quote and link. Each button wraps the selected
  text or drops a selected placeholder. Ctrl+B and Ctrl+I do the same.
- The format bar fires an input event after the edit, so the queue
  board, the saved draft and the preflight update at once.

## Not in this round

- Webhook tag picker: a webhook GET does not return the forum tag list.
- Interactive buttons and components v2 need a bot to answer clicks and
  turn off `content` and `embeds`.
- Message forwards and shared client themes are token-only and not in
  the panel yet.
