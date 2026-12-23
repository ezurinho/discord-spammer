# Round 1.62.0 research

Date: 2026-12-23. Sources read before the design.

## Shared client theme

Source: Discord Developer Docs, Message Resource, Shared Client Theme
Object
(https://docs.discord.com/developers/resources/message#shared-client-theme-object).

- `shared_client_theme` is a message field on Create Message.
- `colors` is an array of 1 to 5 hexadecimal strings. The example uses
  `5865F2` with no `#`.
- `gradient_angle` is 0 to 360. `base_mix` is 0 to 100.
- `base_theme` is optional: 0 unset, 1 dark, 2 light, 3 darker,
  4 midnight. Unset is the same as dark.
- At least one of `content`, `embeds`, `sticker_ids`, `components`,
  `files[n]`, `poll` or `shared_client_theme` is required.
- Execute Webhook does not list `shared_client_theme`. Forum thread
  message params do not list it either. So themes work in token sends
  only and the panel blocks webhook mode and forum starters.

Source: Discord Userdoccers, Message Resource
(https://docs.discord.food/resources/message).

- Confirms colors 1 to 5, angle 0 to 360, mix 0 to 100 and base theme
  values 0 to 4.

## Message forward

Source: Discord Developer Docs, Message Resource, Message Reference
Object
(https://docs.discord.com/developers/resources/message#message-reference-object).

- `message_reference.type` 1 is FORWARD. Type 0 is a reply.
- A forward needs `type`, `message_id` and `channel_id`. The requestor
  must have `VIEW_CHANNEL` in the source channel.
- A forward can only point to a basic message: DEFAULT, REPLY,
  CHAT_INPUT_COMMAND or CONTEXT_MENU_COMMAND. Polls, calls and activities
  are not supported.
- The requestor must be able to read the message content. Error 160014
  says `You cannot forward a message whose content you cannot read.`
- The panel already maps 160014 to a short sentence.

Source: Discord Developer Docs, Message Resource, Create Message
(https://docs.discord.com/developers/resources/message#create-message).

- When forwarding a message, only `message_reference` is required.
- A forward cannot carry extra content. Error 160011 says
  `Forward messages cannot have additional content`.

Source: Discord API docs pull request 7830 and issue 7648
(https://github.com/discord/discord-api-docs/pull/7830,
https://github.com/discord/discord-api-docs/issues/7648).

- A forward request sends only `message_reference`. Extra content is
  rejected.

## Webhook tag picker

Source: Discord Developer Docs, Webhook Resource, Webhook Object and
Execute Webhook
(https://docs.discord.com/developers/resources/webhook#webhook-object).

- A webhook read returns `channel_id` and `guild_id`, but no tag list.
- Execute Webhook takes `thread_name` and `applied_tags` for forum and
  media channels. Tag IDs come from the forum channel.

Source: Discord Developer Docs, Channel Resource, Channel Object
(https://docs.discord.com/developers/resources/channel#channel-object).

- A forum or media channel object has `available_tags`, up to 20 tags,
  each with an `id` and `name`.
- `GET /channels/{channel.id}` with a user token returns the channel
  object. The panel already reads it in Check channel.

## Why these features

- Round 1.61.0 left message forwards and shared client themes out because
  they are token-only. This round adds both with clear guards.
- The webhook box had a `TAG IDS` text field but no way to see the tag
  names. A picker makes forum webhook posts easier and less error-prone.

## Design

- The `THEME` fold sits under `BUTTONS`. It takes 1 to 5 colors, an
  angle, a base mix and a base theme. A gradient preview shows the result.
  Empty colors mean no theme. Token sends carry `shared_client_theme`.
  Webhook mode and forum starters block themes with clear notices.
- The `FORWARD A MESSAGE` fold sits in the API box in token mode. It
  takes a message ID and an optional source channel ID. The button sends
  one forward request with only `message_reference`. The log and notice
  name the message.
- The webhook box gets a `load tags` button. It reads the webhook channel
  with the saved token and shows the tags as chips. Clicking a chip adds
  or removes its ID in `TAG IDS`.

## Not in this round

- Interactive buttons and components v2 need a bot to answer clicks and
  turn off `content` and `embeds`.
- Multiple embeds per message: the panel still sends one rich embed.
- Attachment `is_spoiler` metadata: the legacy `SPOILER_` prefix still
  works in API v9 and stays for now.
