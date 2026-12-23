# Round 135 - server, widget, onboarding, integrations, stage, voice, role edit, member edit, overwrites and channel move (1.77.0)

Date: 2026-12-23.

This round adds a SERVER fold, a WIDGET fold, an ONBOARDING fold, an
INTEGRATIONS fold, a STAGE fold and a VOICE fold in the API box, plus
edit role, edit member, channel overwrite and channel move blocks.

## Server

- The API box has a `SERVER` fold in token mode with `load server`,
  `load preview`, `load vanity`, `save server` and `apply incidents`.
- `load server` sends `GET /guilds/{guild.id}?with_counts=true` and
  shows the name, ID, owner, member and online counts, verification
  level, boost tier, features, description and incident locks.
- The edit form fills from the reply. `save server` sends
  `PATCH /guilds/{guild.id}` with the name (2 to 100 chars),
  description (max 120), verification level (0 to 4), default
  notifications (0 or 1), content filter (0 to 2), AFK timeout (60,
  300, 900, 1800 or 3600), AFK, system, rules, public updates and
  safety alerts channel IDs (empty or `none` clears) and the boost bar
  switch, with the reason in `X-Audit-Log-Reason`.
- `load preview` reads `GET /guilds/{guild.id}/preview`.
- `load vanity` reads `GET /guilds/{guild.id}/vanity-url`; `copy`
  copies `https://discord.gg/<code>`.
- `apply incidents` sends `PUT /guilds/{guild.id}/incident-actions`
  with `invites_disabled_until` and `dms_disabled_until` from 0 to
  1440 minutes (0 clears).
- `api.guildUrl`, `api.guildPreviewUrl`, `api.guildVanityUrl`,
  `api.guildIncidentActionsUrl`, `api.guildFromJson`, `api.getGuild`,
  `api.modifyGuild`, `api.getGuildPreview`, `api.getGuildVanityUrl`
  and `api.modifyGuildIncidentActions` hold the request and decode side.

## Widget

- The API box has a `WIDGET` fold in token mode with `load widget`,
  `save widget`, `load widget json`, `copy image link` and
  `show image`.
- `load widget` reads `GET /guilds/{guild.id}/widget` and fills the
  `enabled` switch and `WIDGET CHANNEL ID`; `save widget` sends
  `PATCH` with `enabled` and `channel_id` (empty or `none` clears).
- `load widget json` reads `GET /guilds/{guild.id}/widget.json`
  without a token and shows the online count, voice channels, members
  and a `copy invite` button.
- `copy image link` copies
  `https://discord.com/api/guilds/{guild.id}/widget.png?style=<style>`
  for shield or banner1 to banner4; `show image` loads it in the fold.
- `api.guildWidgetUrl`, `api.guildWidgetJsonUrl`,
  `api.guildWidgetImageUrl`, `api.getGuildWidget`,
  `api.modifyGuildWidget` and `api.getGuildWidgetJson` hold the
  request side.

## Onboarding

- The API box has an `ONBOARDING` fold in token mode with
  `load onboarding` and `save onboarding`.
- `load onboarding` reads `GET /guilds/{guild.id}/onboarding` and
  shows the switch, mode, default channels and prompts with options
  (roles, channels, emoji).
- `save onboarding` sends `PUT /guilds/{guild.id}/onboarding` with
  `enabled`, `mode` (0 default, 1 advanced), `default_channel_ids`
  and the loaded prompts unchanged.
- `api.guildOnboardingUrl`, `api.onboardingFromJson`,
  `api.getGuildOnboarding` and `api.modifyGuildOnboarding` hold the
  request side.

## Integrations

- The API box has an `INTEGRATIONS` fold in token mode with
  `load integrations`.
- Rows show the name, type, on or off, account, syncing and subscriber
  count, with `copy` and a two-step `delete` that sends
  `DELETE /guilds/{guild.id}/integrations/{integration.id}` with the
  reason in `X-Audit-Log-Reason`.
- `api.guildIntegrationsUrl`, `api.guildIntegrationUrl`,
  `api.integrationFromJson`, `api.listGuildIntegrations` and
  `api.deleteGuildIntegration` hold the request side.

## Stage

- The API box has a `STAGE` fold in token mode with `get stage`,
  `start stage`, `update stage` and `end stage`.
- `get stage` reads `GET /stage-instances/{channel.id}`.
- `start stage` sends `POST /stage-instances` with `channel_id`,
  `topic` (1 to 120 chars), `privacy_level` (guild only or public),
  `send_start_notification` and an optional event ID.
- `update stage` sends `PATCH` with the topic and privacy.
- `end stage` needs a second press and sends `DELETE`.
- `api.stageInstancesUrl`, `api.stageInstanceUrl`,
  `api.stageInstanceFromJson`, `api.getStageInstance`,
  `api.createStageInstance`, `api.modifyStageInstance` and
  `api.deleteStageInstance` hold the request side.

## Voice

- The API box has a `VOICE` fold in token mode with `load regions`,
  `set status` and `clear status`.
- `load regions` reads `GET /guilds/{guild.id}/regions` and shows
  each region with `best`, `deprecated` or `custom` and a `copy`
  button.
- `set status` sends `PUT /channels/{channel.id}/voice-status` with
  `status` (max 500 chars); `clear status` sends `null`.
- `api.guildVoiceRegionsUrl`, `api.voiceRegionFromJson`,
  `api.listGuildVoiceRegions`, `api.voiceStatusUrl` and
  `api.setVoiceChannelStatus` hold the request side.

## Role edit

- The `ROLES` fold has an `edit role` block with `ROLE ID`,
  `ROLE NAME`, `COLOR`, `PERMISSIONS` (permission names or a
  number), `hoist` and `mentionable` switches, `load role` and
  `save role`.
- Each role row has an `edit` button that loads the role.
- `save role` sends `PATCH /guilds/{guild.id}/roles/{role.id}` with
  the name, color, hoist, mentionable and permissions.
- `api.getGuildRole`, `api.modifyGuildRole` and
  `api.parsePermissionBits` hold the request side.

## Member edit

- The `MODERATION` fold has an `edit member` block with `USER ID`,
  `NICK`, `VOICE CHANNEL ID` (empty keeps, `none` disconnects),
  `REASON`, `mute` and `deaf` switches, `load member` and
  `save member`.
- `load member` reads `GET /guilds/{guild.id}/members/{user.id}`;
  `save member` sends `PATCH` with the nick (empty clears), mute,
  deaf and voice channel.
- `api.guildMemberDetails` and `api.modifyGuildMember` hold the
  request side.

## Channel overwrites

- The `PERMS` fold has a `channel overwrite` block with
  `CHANNEL ID`, `TARGET ID`, `TYPE` (role or member), `REASON`,
  `ALLOW` and `DENY` (permission names or numbers),
  `load overwrites`, `save overwrite` and a two-step
  `delete overwrite`.
- `load overwrites` reads `GET /channels/{channel.id}` and lists
  each overwrite with readable allow and deny names and an `edit`
  button.
- `save overwrite` sends
  `PUT /channels/{channel.id}/permissions/{overwrite.id}` with
  `allow`, `deny` and `type`; `delete overwrite` sends `DELETE`.
- `api.channelPermissionUrl`, `api.overwriteFromJson`,
  `api.listChannelOverwrites`, `api.setChannelOverwrite` and
  `api.deleteChannelOverwrite` hold the request side.

## Channel move and follow

- The `CHANNEL EDIT` fold has a `move channel` block with
  `POSITION`, `CATEGORY ID` (empty keeps, `none` removes), a
  `lock permissions` switch and `move channel`, which sends
  `PATCH /guilds/{guild.id}/channels` with one entry.
- A `follow channel` block with `TARGET CHANNEL ID` sends
  `POST /channels/{channel.id}/followers`.
- `api.modifyGuildChannelPositions` and
  `api.followAnnouncementChannel` hold the request side.

## Tests and renders

- `tests/round135.test.js`: unit and source checks for every item above.
- `tools/round135-check.js`: offline Chromium check with mocked routes
  and 5 renders.
- Renders: `docs/renders/panel-round135-1920x1080.png`,
  `panel-round135-1440x900.png`, `panel-round135-390x844.png`,
  `panel-round135-server-1440x900.png`,
  `panel-round135-widget-1440x900.png`.
