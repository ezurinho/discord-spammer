# Round 1.60.0 research

Date: 2026-12-23. Sources read before the design.

## Attachment alt text

Source: Discord Developer Docs, Message Resource, Attachment Object and
Attachment Request Structure
(https://docs.discord.com/developers/resources/message).

- An attachment object has a `description` field: the alt text for the
  file, max 1024 characters.
- A message create request can carry an `attachments` array of partial
  attachment request objects. Each item has an `id` (for new files this
  must match the `n` in `files[n]`), an optional `filename` and an
  optional `description`.
- The `attachments` array goes in `payload_json` for a multipart send.
  The docs example shows `attachments: [{ id: 0, description: "Image of
  a cute little cat", filename: "myfilename.png" }]` beside `files[0]`.
- Alt text helps screen readers and shows when an image fails to load.

Source: Discord Developer Docs, Uploading Files
(https://docs.discord.com/developers/reference#uploading-files).

- `files[n]` names must be unique and the index `n` is the placeholder
  used in the `attachments` field inside `payload_json`.

## Link buttons

Source: Discord Developer Docs, Component Reference, Action Row and
Button (https://docs.discord.com/developers/components/reference).

- An action row (type 1) holds up to 5 buttons.
- A button (type 2) has a `style`, an optional `label` (max 80 chars),
  an optional `emoji`, an optional `url` (max 512 chars) and an optional
  `disabled` flag.
- Style 5 is a link button. It must have a `url` and cannot have a
  `custom_id`. Link buttons do not send an interaction when clicked, so
  they work without a bot to answer them.
- Legacy messages allow up to 5 action rows as top-level components. The
  new components v2 flag turns off `content` and `embeds`, so this round
  uses the legacy shape: one action row of up to 5 link buttons beside
  the normal message text and embed.

Source: Discord Developer Docs, Webhook Resource, Execute Webhook
(https://docs.discord.com/developers/resources/webhook#execute-webhook).

- Execute Webhook takes a `components` field and a `with_components`
  query param. Non-application-owned webhooks cannot send interactive
  components, and the `components` field is ignored unless
  `with_components=true` is set. With it, non-owned webhooks can use
  non-interactive components such as link buttons.
- The request must carry at least one of `content`, `embeds`,
  `components`, `file` or `poll`.

Source: Discord Developer Docs, Channel Resource, Start Thread in Forum
or Media Channel
(https://docs.discord.com/developers/resources/channel#start-thread-in-forum-or-media-channel).

- The forum thread message params object takes `components` and an
  `attachments` metadata array beside `content` and `embeds`.

## Why this feature

- Round 1.54.0 added file attachments. A file could not carry alt text,
  so screen readers and failed image loads had nothing to show.
- Round 1.59.0 finished the embed shape. The message itself still had
  no buttons. Link buttons are the one button style that needs no bot
  and no interaction endpoint, so a userscript can send them.
- Both features are small, documented and useful in token mode, webhook
  mode and forum thread starters.

## Design

- Each attachment row gets an `alt text` input (max 1024 chars). Files
  stay in memory only and are never saved.
- `api.checkFileAlts` checks the length and names the file in the error.
  `api.attachmentMeta` builds the `attachments` array only when at least
  one file has alt text, so a plain upload keeps the same body as before.
- The `BUTTONS` fold sits under `EMBED`. Each row has a label (max 80
  chars) and an `http(s)` URL (max 512 chars), with `add button`,
  `clear buttons` and a `×` remove button. The list stops at 5.
- `core.linkButtonsFromConfig` checks the rows. `api.cleanComponents`
  builds one action row of style 5 buttons.
- Token sends, webhook sends, multipart `payload_json` and forum thread
  starters carry the components. Webhook sends add `with_components=true`
  to the query string.
- The fold hint reads `buttons on · N button(s)` or the error. A small
  chip preview shows the button labels.
- The preflight adds `N alt text(s)`, `adds N link button(s)` or
  `buttons: <error>`. The receipt adds `Buttons: N link button(s)`.

## Not in this round

- Attachment spoiler switch: `is_spoiler` is a v10 field and the panel
  uses API v9. The v9 way is a `SPOILER_` filename prefix.
- Webhook tag IDs are still typed by hand. A webhook GET does not return
  the forum tag list.
- Interactive buttons and components v2 need a bot to answer clicks and
  turn off `content` and `embeds`.
