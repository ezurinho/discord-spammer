# Round 117 - embed author link and icons (1.59.0)

Date: 2026-12-23.

This round adds an author link and small icons to the embed card. It
finishes the rich embed shape from rounds 1.57.0 and 1.58.0.

## Author link and icons

- The `EMBED` fold has `AUTHOR URL` and `AUTHOR ICON` fields under
  the author and footer row, and a `FOOTER ICON` field before the image
  and thumbnail row.
- `AUTHOR URL` must start with `http://` or `https://`. Discord
  shows the author name as a link.
- `AUTHOR ICON` and `FOOTER ICON` take an `http(s)` URL or an
  `attachment://name` link to a file in the same message.
- An author URL or author icon needs an author name first. A footer
  icon needs footer text first. Start stops with a short notice:
  - `Add an embed author name first.`
  - `Add an embed footer text first.`
  - `Embed author URL must start with http:// or https://.`
  - `Embed author icon must start with http://, https:// or attachment://.`
  - `Embed footer icon must start with http://, https:// or attachment://.`
  - `Embed author icon needs an attached file named X.`
  - `Embed footer icon needs an attached file named X.`
- `core.embedFromConfig` builds `author: { name, url, icon_url }`
  and `footer: { text, icon_url }`. `api.cleanEmbed` checks the same
  rules on the request side.
- The preview footer shows the author icon and footer icon as small
  round images when the URL is `http(s)`. The fold hint adds `· icons`
  when an icon is on.
- `clear embed` empties the new fields too. The fold opens by itself
  when a saved config has an author link or icon.

## Tests and renders

- `tests/round117.test.js`: unit and source checks for every item above.
- `tools/round117-check.js`: offline Chromium check with mocked routes
  (icon fields, preview icons, bad author URL, bad icon, missing
  attachment icon, token send with icons, clear embed, reload restore)
  and renders at 1920, 1440 and 390 px plus the embed icons fold.
- Renders: `docs/renders/panel-round117-1920x1080.png`,
  `panel-round117-1440x900.png`, `panel-round117-390x844.png`,
  `panel-round117-icons-1440x900.png`.
