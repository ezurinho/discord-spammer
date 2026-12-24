# Round 142 research - 1.84.0

Date: 2026-12-23.

This round fills four gaps left after round 141: components v2 card
messages, more message flags and scan extras, attachment editing on edit
message, and member flags plus server info extras.

## Sources

- Components reference: https://docs.discord.com/developers/components/reference
  - Components v2 messages use the `IS_COMPONENTS_V2` message flag (1 << 15
    = 32768). A message with this flag has no `content`, `embeds`, `poll`,
    `stickers` or `shared_client_theme`; the content lives in `components`.
  - Container (type 17) holds a list of components and takes
    `accent_color` (0 to 16777215) and `spoiler` (bool).
  - Text Display (type 10) has `content` (max 4000 chars).
  - Separator (type 14) has `divider` (bool) and `spacing` (1 small, 2
    large).
  - Media Gallery (type 12) has `items`, each with `media: { url }` and an
    optional description.
  - File (type 13) has `file: { url }` with an `attachment://name` URL and
    an optional `spoiler` bool.
  - Action Row (type 1) holds buttons; Button (type 2) style 5 is a link
    button with `label` and `url`.
  - The components v2 flag works with Execute Webhook when the request adds
    `with_components=true`, and with forum thread starters.
- Message resource: https://docs.discord.com/developers/resources/message
  - Message flags: `SUPPRESS_NOTIFICATIONS` 4096, `IS_VOICE_MESSAGE` 8192,
    `IS_COMPONENTS_V2` 32768.
  - Attachment flags: `IS_SPOILER` 8, `CONTAINS_EXPLICIT_MEDIA` 16,
    `IS_ANIMATED` 32, `CONTAINS_GORE_MEDIA` 64,
    `CONTAINS_SELF_HARM_MEDIA` 128.
  - Embed flags use the same content scan bits 16, 64 and 128.
  - Edit Message takes an `attachments` array of partial attachment objects
    with `id`, `description` (max 1024 chars) and `is_spoiler`. Content is
    optional when attachments are edited.
- Guild member object: https://docs.discord.com/developers/resources/guild#guild-member-object
  - Member `flags`: `DID_REJOIN` 1, `COMPLETED_ONBOARDING` 2,
    `BYPASSES_VERIFICATION` 4, `STARTED_ONBOARDING` 8.
- Guild object: https://docs.discord.com/developers/resources/guild#guild-object
  - `preferred_locale`, `mfa_level`, `nsfw_level`, `system_channel_flags`,
    `max_members`, `max_presences`, `max_video_channel_users` and
    `max_stage_video_channel_users`.
- Webhook resource: https://docs.discord.com/developers/resources/webhook#execute-webhook
  - `with_components` query parameter turns on components v2 for webhook
    messages.

## Notes

- The repo already had link buttons, embeds, polls, stickers and themes, but
  no components v2 card. `api.cleanCard` and `api.cardComponents` build the
  container; `core.cardFromConfig` checks the form side. The card rides in
  token sends, multipart uploads, webhook sends and forum thread starters.
- A card cannot share a message with an embed, a poll, stickers or a theme.
  The form check and the request check both block it with a short notice.
- The card preview shows the accent bar, the message text, an `http(s)`
  image and a meta line. An `attachment://` image shows `file image` in the
  meta line because the file is not loaded in the panel.
- `api.messageExtras` now reads the voice, card and silent flags, the
  components count, spoiler and animated files, and the content scan bits
  from files and embeds. `api.messageExtrasText` adds the new words.
- `load message` and `load webhook message` return `files` from
  `api.attachmentList`. `EDIT A MESSAGE` shows the `FILES` list and sends
  `attachments` with `api.cleanEditAttachments`. Changing the message ID or
  pressing `use last sent` clears the loaded files.
- Member rows show the four member flags on the joined line. The server
  info card adds one row with the locale, MFA level, NSFW level, max
  members, video limits and system channel flags.
- Not in this round: Slack and GitHub compatible webhooks, application
  emojis, entitlements, SKU subscriptions, user role connections (OAuth or
  bot only), channel extras such as `last_pin_timestamp` and
  `total_message_sent`.
