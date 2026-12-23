# Round 139 - role extras, event edit, auto mod edit, webhook edit and my DMs (1.81.0)

Date: 2026-12-23.

This round adds gradient colors, icons, emojis and move buttons to ROLES,
an edit block in EVENTS, an edit block in AUTO MOD, an edit block in
WEBHOOKS and a my DMs list in USER. All of it is token mode only.

## Role extras

- The `ROLES` fold now accepts a single color (`#rrggbb`) or a gradient
  (`#rrggbb,#rrggbb` or the holographic `#a9c9ff,#ffbbec,#ffc3a0`) in the
  create and edit color fields. A 3 color gradient must be the holographic
  values the API enforces.
- `create role` and `edit role` have a `ROLE ICON` file input (PNG, JPG or
  GIF, max 256 KB) and an `OR EMOJI` field. Picking an icon clears the
  emoji and typing an emoji clears the icon. `clear icon` removes the icon
  on save; type `none` in the edit emoji field to clear the emoji.
- Role rows show the gradient colors, `icon` or the emoji, and `hoist`.
  Each row has `up` and `down` buttons that send
  `PATCH /guilds/{guild.id}/roles` with the swapped positions.
- `api.ROLE_ICON_MAX_BYTES`, `api.ROLE_GRADIENT_HOLOGRAPHIC`,
  `api.roleFromJson`, `api.parseRoleColors`, `api.roleIconCheck` and
  `api.modifyGuildRolePositions` hold the check and request side.

## Event edit

- The `EVENTS` fold has an `edit event` block with `EVENT ID`,
  `EVENT NAME`, `DESCRIPTION`, `START TIME`, `END TIME`, `TYPE`,
  `CHANNEL ID`, `LOCATION`, `COVER IMAGE` (PNG, JPG or GIF, max 8 MB),
  `REASON`, `load event`, `save event` and `clear image`.
- Each event row has an `edit` button that fills the block. `load event`
  reads `GET /guilds/{guild.id}/scheduled-events/{event.id}?with_user_count=true`.
  `save event` sends only the changed fields to
  `PATCH /guilds/{guild.id}/scheduled-events/{event.id}` with the reason in
  `X-Audit-Log-Reason`. Changing the type to external sends
  `channel_id: null`, the location and the end time.
- `api.EVENT_IMAGE_MAX_BYTES`, `api.getGuildScheduledEvent` and
  `api.modifyGuildScheduledEvent` hold the check and request side.

## Auto mod edit

- The `AUTO MOD` fold has an `edit rule` block with `RULE ID`,
  `RULE NAME`, `ACTION`, `PRESET`, `KEYWORDS`, `REGEX`, `ALLOW LIST`,
  `MENTION LIMIT`, `ALERT CHANNEL ID`, `TIMEOUT MINUTES`,
  `CUSTOM MESSAGE`, `EXEMPT ROLE IDS`, `EXEMPT CHANNEL IDS`, an `enabled`
  switch, `REASON`, `load rule` and `save rule`.
- Each rule row has an `edit` button that fills the block. `load rule`
  reads `GET /guilds/{guild.id}/auto-moderation/rules/{rule.id}`.
  `save rule` sends the trigger metadata, actions, exempt lists and state
  to `PATCH /guilds/{guild.id}/auto-moderation/rules/{rule.id}` with the
  reason in `X-Audit-Log-Reason`. The trigger type stays the same.
- `api.getAutoModRule` and the extended `api.modifyAutoModRule` hold the
  request side.

## Webhook edit

- The `WEBHOOKS` fold has an `edit webhook` block with `WEBHOOK ID`,
  `NEW NAME`, `NEW AVATAR` (PNG, JPG or GIF, max 10 MB),
  `MOVE TO CHANNEL ID`, `REASON`, `load webhook`, `save webhook` and
  `clear avatar`.
- Channel and server webhook rows have an `edit` button that fills the
  block. `load webhook` reads `GET /webhooks/{webhook.id}`. `save webhook`
  sends only the changed fields to `PATCH /webhooks/{webhook.id}` with the
  reason in `X-Audit-Log-Reason`.
- `api.getWebhook` and `api.modifyWebhook` hold the request side.

## My DMs

- The `USER` fold has a `my DMs` block with `load my DMs`. It reads
  `GET /users/@me/channels` and lists each DM and group DM channel with
  the name, ID, type, people count and recipients, with `copy` and `use`.
  `use` sets the channel as the target channel.
- `api.userDmsUrl`, `api.dmChannelFromJson` and `api.listUserDms` hold the
  request and decode side.

## Checks

- 1015 unit tests pass (`npm test` and `npm run check`), 0 fail. New
  `tests/round139.test.js` has 19 tests.
- New browser check `tools/round139-check.js` passes all sections A to G
  and 8 renders.
- Full Chromium suite re-run and pass: browser-check, discord-check,
  round108 to round139.
