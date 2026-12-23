# Round 1.59.0 research

Date: 2026-12-23. Sources read before the design.

## Embed author link and icons

Source: Discord Developer Docs, Message Resource, Embed Structure,
Embed Author Structure and Embed Footer Structure
(https://docs.discord.com/developers/resources/message).

- An embed author object has a `name` (max 256 chars), an optional
  `url` and an optional `icon_url`. The `url` must start with
  `http://` or `https://`. Discord shows the author name as a link
  when `url` is set.
- An embed footer object has a `text` (max 2048 chars) and an optional
  `icon_url`. Discord shows a small round icon to the left of the
  footer text.
- `icon_url` takes an `http(s)` URL or an `attachment://filename`
  URL that points at a file in the same message. This is the same rule
  as the embed image and thumbnail.
- The 6000 char total counts title, description, field names, field
  values, footer text and author name. URLs and icons do not count.
- A bad URL or a bad attachment name gets a 400 Bad Request reply from
  Discord. The panel should catch it before any request.

Source: discord-api-types `APIEmbedImage` and `APIEmbedAuthor`
(https://discord.js.org/docs/packages/discord-api-types/main/APIEmbedImage:Interface).

- The image URL type says "only supports http(s) and attachments". The
  author and footer icons use the same image URL type.

## Why this feature

- Round 1.57.0 added the embed card with title, text, color, author,
  footer, image and thumbnail. Round 1.58.0 added fields and time.
- The author and footer objects already carry `url` and `icon_url` in
  the Discord API, but the panel had no inputs for them. A card could
  not link the author name or show a small avatar or brand icon.
- This round finishes the rich embed shape: every text and image part
  of the embed object now has a field in the panel.

## Design

- The `EMBED` fold gets `AUTHOR URL` and `AUTHOR ICON` fields under
  the author and footer row, and a `FOOTER ICON` field before the image
  and thumbnail row.
- An author URL or author icon needs an author name first. A footer
  icon needs footer text first. Start stops with a short notice:
  - `Add an embed author name first.`
  - `Add an embed footer text first.`
- The author URL must start with `http://` or `https://`. The two
  icons take `http(s)` or `attachment://name`, like the image and
  thumbnail.
- The preview footer shows the author icon and footer icon as small
  round images when the URL is `http(s)`. The fold hint adds `· icons`
  when an icon is on.
- `core.embedFromConfig` and `api.cleanEmbed` build
  `author: { name, url, icon_url }` and `footer: { text, icon_url }`
  and check the same rules on both sides.
- `clear embed` empties the new fields too, and the fold opens by
  itself when a saved config has an author link or icon.

## Not in this round

- Attachment alt text (`description`, max 1024 chars) is documented
  but not in the panel yet.
- Webhook tag IDs are still typed by hand. The panel does not read the
  forum tag list because a webhook GET does not return the channel tags.
- Message components and buttons are not in this round.
