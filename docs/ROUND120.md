# Round 120 - shared client theme, message forward and webhook tag picker (1.62.0)

Date: 2026-12-23.

This round adds a shared client theme, a one-shot message forward tool and
a forum tag picker for webhook posts.

## Shared client theme

- COMPOSE has a `THEME` fold under `BUTTONS`.
- `COLORS` takes 1 to 5 hex colors, comma or space separated. A leading
  `#` is optional and short `#rgb` values grow to `#rrggbb`.
- `ANGLE` is 0 to 360. `BASE MIX` is 0 to 100. `BASE THEME` is dark,
  light, darker or midnight.
- The fold shows a small gradient preview and a hint like
  `theme on · 2 colors · angle 0° · mix 58 · dark`.
- Empty colors mean no theme. `clear theme` empties every theme field.
- `core.parseThemeColors` and `core.sharedThemeFromConfig` check the
  form side. `api.cleanSharedTheme` checks the request side.
- Token sends carry `shared_client_theme`. Webhook mode blocks themes
  with `Themes need token mode.` Forum starters block themes with
  `Themes are not supported in forum starters.`
- The preflight adds `shares a theme with N colors` or `theme: <error>`.
  The receipt adds `Theme: N colors` and the note adds `· theme`.

## Message forward

- The API box has a `FORWARD A MESSAGE` fold in token mode.
- `MESSAGE ID` is 15 to 22 digits. `FROM CHANNEL ID` is optional; empty
  means the target channel.
- `forward message` sends one request with only
  `message_reference: { type: 1, message_id, channel_id }`. A forward
  cannot carry extra content.
- The fold hint names the message and source channel, or the first bad
  field. The log says `#general · forwarded message <id> · <new id>`.
- `api.forwardBody` and `api.forwardMessage` hold the request side.

## Webhook tag picker

- The webhook box has a `load tags` button under `TAG IDS`.
- It reads the webhook channel with the saved token, then shows the forum
  tags as chips. Click a chip to add or remove its ID. Up to 5 tags.
- Without a saved token the note says `Add a token in token mode to load
  tags.` A webhook outside a forum or media channel says so.
- The tag IDs still live in `TAG IDS` and in the webhook store.

## Tests and renders

- `tests/round120.test.js`: unit and source checks for every item above.
- `tools/round120-check.js`: offline Chromium check with mocked routes
  (theme fold and preview, bad theme values, token send with theme,
  webhook theme guard, forward tool, webhook tag picker, reload restore)
  and renders at 1920, 1440 and 390 px plus the theme fold.
- Renders: `docs/renders/panel-round120-1920x1080.png`,
  `panel-round120-1440x900.png`, `panel-round120-390x844.png`,
  `panel-round120-forward-1440x900.png`,
  `panel-round120-tags-1440x900.png`.
