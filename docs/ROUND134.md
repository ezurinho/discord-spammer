# Round 134 - auto mod, channels, soundboard and welcome screen (1.76.0)

Date: 2026-12-23.

This round adds an AUTO MOD fold, a CHANNELS fold, a SOUNDBOARD fold
and a WELCOME fold in the API box.

## Auto mod

- The API box has an `AUTO MOD` fold in token mode with `load rules`.
- Rows show the name, ID, trigger, on or off, the actions and the
  trigger filters, with `copy`, `turn on` or `turn off`, and a
  two-step `delete`.
- `create rule` takes `RULE NAME`, `TRIGGER` (keyword, spam, keyword
  preset, mention spam, member profile), `ACTION` (block message, send
  alert, timeout, block interaction), `KEYWORDS`, `REGEX`, `ALLOW
  LIST`, `MENTION LIMIT`, `PRESET`, `ALERT CHANNEL ID`, `TIMEOUT
  MINUTES`, `CUSTOM MESSAGE`, `EXEMPT ROLE IDS`, `EXEMPT CHANNEL
  IDS` and an `enabled` switch.
- A keyword or profile rule needs at least one keyword or regex. A
  timeout works only with keyword or mention spam rules. An alert
  channel adds a send alert action next to the main action.
- `api.guildAutoModRulesUrl`, `api.guildAutoModRuleUrl`,
  `api.autoModRuleFromJson`, `api.listAutoModRules`,
  `api.createAutoModRule`, `api.modifyAutoModRule` and
  `api.deleteAutoModRule` hold the request and decode side.

## Channels

- The API box has a `CHANNELS` fold in token mode.
- `create channel` takes `CHANNEL NAME`, `TYPE` (text, voice,
  category, announcement, stage, forum), `TOPIC`, `CATEGORY ID`,
  `SLOWMODE (S)`, an `age-restricted` switch and `USER LIMIT`. It
  sends `POST /guilds/{guild.id}/channels` and shows the new channel
  with a `copy` button for its ID.
- `delete channel` takes `CHANNEL ID` (empty means the target
  channel) and `REASON`. It needs a second press inside 4 seconds and
  sends `DELETE /channels/{channel.id}`.
- `api.createGuildChannel` and `api.deleteChannel` hold the request
  side.

## Soundboard

- The API box has a `SOUNDBOARD` fold in token mode with `load
  sounds` and `default sounds`.
- Rows show the emoji, name, ID, volume, ready or unavailable and the
  creator, with `copy` and a two-step `delete`.
- `add sound` takes `SOUND NAME`, an mp3 or ogg file up to 512 KB,
  `VOLUME` (0 to 100 %) and `EMOJI`. The file is read as a data URI
  and sent to `POST /guilds/{guild.id}/soundboard-sounds`.
- `default sounds` reads `GET /soundboard-default-sounds`.
- `api.guildSoundboardSoundsUrl`, `api.guildSoundboardSoundUrl`,
  `api.defaultSoundboardSoundsUrl`, `api.soundboardSoundFromJson`,
  `api.listGuildSoundboardSounds`, `api.listDefaultSoundboardSounds`,
  `api.createGuildSoundboardSound` and `api.deleteGuildSoundboardSound`
  hold the request side.

## Welcome screen

- The API box has a `WELCOME` fold in token mode with `load welcome`.
- `DESCRIPTION` (max 140 chars), `CHANNELS` (one line per channel:
  channel ID, text and emoji, separated by |, up to 5), an `enabled`
  switch and `save welcome`.
- The GET reply has no `enabled` field, so the switch is sent only
  when the user flips it.
- `api.guildWelcomeScreenUrl`, `api.welcomeScreenFromJson`,
  `api.parseWelcomeChannelLines`, `api.welcomeChannelLines`,
  `api.getGuildWelcomeScreen` and `api.modifyGuildWelcomeScreen` hold
  the request and parse side.

## Tests and renders

- `tests/round134.test.js`: unit and source checks for every item above.
- `tools/round134-check.js`: offline Chromium check with mocked routes
  (auto mod list, copy, toggle, delete, create keyword and mention
  rules, errors; channel create text and voice, copy, delete two-step,
  errors; soundboard list, add from file, default sounds, delete
  two-step, errors; welcome load, save, enabled switch, errors; reload
  and clear saved) and 5 renders.
- Renders: `docs/renders/panel-round134-1920x1080.png`,
  `panel-round134-1440x900.png`, `panel-round134-390x844.png`,
  `panel-round134-automod-1440x900.png`,
  `panel-round134-soundboard-1440x900.png`.
