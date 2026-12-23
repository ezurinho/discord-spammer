# Round 1.57.0 research

Date: 2026-12-23. Sources read before the design.

## Embeds

Source: Discord Developer Docs, Message Resource, Embed Structure and
Embed Limits (https://docs.discord.com/developers/resources/message).

- An embed is a rich card that rides with a message. The message body
  takes an `embeds` array. A message can have up to 10 embeds. This
  round sends one embed per message.
- Embed fields: `title`, `type`, `description`, `url`, `timestamp`,
  `color`, `footer`, `image`, `thumbnail`, `video`, `audio`,
  `provider`, `author` and `fields`.
- `footer` is an object with `text` and an optional `icon_url`.
  `image` and `thumbnail` are objects with a `url`. `author` is an
  object with a `name` and an optional `url` and `icon_url`.
- `color` is an integer color code. A hex color like `#63d69b` is
  `0x63d69b` = `6543003`.
- `url` is a link on the embed title. It must start with `http://` or
  `https://`.
- Image and thumbnail URLs only support `http(s)` and attachments.
  An attached file is named `attachment://file.png`.
- Limits: title 256 chars, description 4096 chars, footer text 2048
  chars, author name 256 chars, up to 25 fields, field name 256 chars,
  field value 1024 chars. The sum of title, description, field names,
  field values, footer text and author name across all embeds in one
  message must not exceed 6000 chars.
- Leading and trailing whitespace is trimmed. A bad embed gets a 400
  Bad Request reply.
- Embeds are deduplicated by URL. If a message has two embeds with the
  same URL, only the first shows. This round sends one embed, so this
  does not bite.

Source: Discord Developer Docs, Webhook Resource, Execute Webhook
(https://docs.discord.com/developers/resources/webhook#execute-webhook).

- The execute webhook body takes `embeds` next to `content`,
  `username`, `avatar_url`, `poll` and the other fields.
- A webhook message needs at least one of `content`, `embeds`,
  `components`, `file` or `poll`. An embed alone is enough.
- With files, `embeds` goes inside `payload_json` in the multipart
  body. The `attachment://name` URL points at one of the files.

Source: Discord Developer Docs, Channel Resource, Start Thread from
Message (https://docs.discord.com/developers/resources/channel).

- A forum thread starter takes a `message` object. The starter message
  can carry `embeds` next to `content`. This round adds the embed to
  the starter message too.

## Why this feature

- The panel could send plain text, files and polls. A rich card with a
  title, text, color, footer and image is the next common Discord
  message shape. Servers use embeds for news, alerts, rules and links.
- The panel already has a COMPOSE fold for polls. A second fold for
  embeds fits the same pattern: empty fields mean no embed, so nothing
  changes for users who do not want one.
- The embed is saved in the config, frozen at Start and named in the
  preflight and the receipt. It works in token mode, webhook mode and
  forum starters.

## Design

- COMPOSE has an `EMBED` fold under `POLL`. It has fields for title
  (max 256), link, text (max 4096), color (hex like `#63d69b`), author
  (max 256), footer (max 2048), image and thumbnail (http(s) or
  `attachment://name`).
- Empty fields mean no embed. A color alone is not enough: the embed
  needs a title, text, footer, author or image.
- `core.parseEmbedColor` reads `#rgb` and `#rrggbb` and returns the
  integer color. `core.embedFromConfig` builds the embed object and
  checks the limits. `api.cleanEmbed` checks the same limits again on
  the request side.
- The embed preview in the panel uses `textContent` only. It shows the
  title, a short text cut, the author and footer line, the color bar and
  a small thumbnail when the URL is http(s).
- The preflight adds `sends an embed` or `embed: <error>`. Start blocks
  a bad embed with a short notice before any request.
- The receipt text adds `Embed: <title or 1>` and the receipt note adds
  `· embed`.
- A forum thread starter carries the same embed. A poll is still blocked
  in forum starters.

## Not in this round

- The `fields` array (up to 25 name/value rows) and `timestamp` are
  documented but not in the panel yet. The current embed has one card
  with title, text, color, author, footer, image and thumbnail.
- Webhook forum `thread_name` and `applied_tags` are still not in the
  webhook box. A webhook URL with `thread_id` in the query works today.
