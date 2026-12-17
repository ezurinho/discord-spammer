# Round 77 — Custom template variables (1.20.0)

## Decision

The panel already had built-in tokens, spintax, saved drafts and per-send
channel placeholders. The remaining gap against message schedulers and
template senders is reusable named content: writing a name, greeting or block
once and dropping it into several lines. This round adds a local `VARIABLES`
box with `{{name}}` placeholders. It needs no new API call, storage key or
token read: the lines live in the existing config object.

Sources checked (2026-12-16):

- AutoSender templates and variables — dynamic placeholders in saved messages —
  https://autosender.digital/docs/index.html
- Mimu bot variables — `{channel}` and named placeholders resolved per event —
  https://docs.mimu.bot/autoresponder/resources/variables-placeholders-and-functions
- greed responder placeholders — channel variables — 
  https://greed.best/docs/configuration/messages/responder
- AutoMessageSender Vencord plugin — saved message sequences and per-channel
  rotation — https://github.com/Ar7340/Discord-Auto-Messages-Vencord
- xrszav mass-DM bot — preview, retry-from-log, status and cooldowns —
  https://github.com/xrszav/xrszav-massdm-dm-bot
- AutoSender docs — templates, CSV import, audit logs and retries —
  https://www.autosender.digital/

## Change

- **Core** (`src/core.js`):
  - `parseVariables(text)` reads `name=value` lines (CRLF or LF). Blank lines
    and `#` comments are ignored, names are trimmed and lowercased against
    `[a-z0-9_-]{1,24}`, values are trimmed to 200 characters, and at most 20
    names are kept. A repeated name keeps the last value. Bad lines are
    skipped without throwing.
  - `normalizeVariables(raw)` returns the canonical `name=value` text used in
    the config; `variablesMap(raw)` returns the lookup object. `DEFAULTS`
    carries `variables: ''`, `normalizeConfig` normalises the field, and
    `snapshotConfig` copies it with the rest of the config.
  - `renderTemplate(text, context, random)` resolves `{{name}}` (case
    insensitive, spaces allowed inside the braces) before spintax and the
    built-in `{token}` pass. Nested variable references expand up to four
    levels; a cycle or unknown name stays literal. A value can carry `{n}`,
    `{date}`, `{channel}` / `{channelid}` or spintax, which resolve in the
    same pass. `renderMessage` still strips mass mentions after variables fill
    in.
- **UI** (`src/ui.js`, `src/ui-shell.js`):
  - COMPOSE has a compact `VARIABLES` textarea with placeholder examples,
    a `varsCount` meta line (`N vars · name +N` or `0 vars`) and a static hint.
    `fillForm`, `readForm` and `commitForm` keep it in sync with the existing
    config key; export/import config includes it automatically.
  - The `.tokens` strip has a `variable` insert button that writes `{{name}}`
    at the caret. Key, paste, cut and input guards include the new field.
  - `paintNextUp` passes the live variables text, and the run loop passes
    `cfg.variables` into every `renderMessage`, so the preview and each real
    send agree. `{channel}` / `{channelid}` still resolve for the rotated
    target; a variable can contain them and they fill per send.

## Limits kept

- No new Discord request, no new storage key, no change to sends, delays,
  caps, window, retries, rotation, repeat guard or slowmode. Dry run still
  makes no API call.
- Unknown `{{name}}` stays literal; plain `{name}` is not a variable token.
  Variable values are capped, cycles stop at depth four, and `@everyone` /
  `@here` from a variable is neutralised by `renderMessage` like literal text.
- The variables box is optional: an empty box leaves every existing template
  unchanged. Configs saved before this round load with an empty variables
  field.

## Verification

- Unit: `tests/round77.test.js` covers parsing, comments, duplicate names,
  caps, normalisation, nesting, cycles, spintax and built-in tokens in
  values, mass-mention stripping, config snapshot/export shape, the panel
  contract and docs agreement.
- Browser: `tools/round77-check.js` headless Chromium — nested variables in
  NEXT UP and a rotated dry run, unknown-name literal, mass-mention strip,
  reload persistence, RGB animation and reduced motion, Check update
  changelog, and layout at 1920x1080, 1440x900 and 390x844 with screenshots in
  `docs/renders/panel-round77-*.png`.
