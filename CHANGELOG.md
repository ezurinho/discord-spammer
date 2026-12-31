# Changelog

## 1.99.0 - 2026-12-31

- **New repo agent check and action**: `readme_install` checks that `README.md` has a `## Install` section with steps for Tampermonkey and `discord-spammer.user.js`, and `fix_readme_install` adds or repairs it before `## Updates` (or `## License`) while keeping the rest of the README.
- **Sharper rules and learning**: after 12 tries on the top action, an unblocked medium-confidence action (3 to 7 tries, base 0.6 or more, fast rate 0.75 or more, score at least 50% of the top score) gets one try and reports `explore_reason: 'medium_confidence_action'`; `status` takes an optional `now` clock so the learned, fast and context rates fade with the 7 day half-life and `time_aware` is true.
- **Better observation and repo files**: observation adds `readme_install` (29 checks in total); the README install section is checked on the real repo.
- **Tests and docs**: `tests/round157.test.js` covers the README install check and action, the medium-confidence rule, the time-aware status, the CLI output, the real cycle, the browser line and the real repo checks; docs in `docs/ROUND157.md`, `docs/research/round-1.99.0.md` and `docs/VERIFY.md` section 111.
- Version 1.99.0.

## 1.98.0 - 2026-12-31

- **New repo agent checks and actions**: `package_metadata` checks that `package.json` has the MIT license and `"private": true`, and `fix_package_metadata` sets them while keeping every other key; `dependabot_config` checks that `.github/dependabot.yml` asks Dependabot for weekly npm updates, and `create_dependabot_config` writes the real config when it is missing or weak.
- **Sharper rules and learning**: `fastRate` adds a faster recency-weighted rate (`fast_rate`, alpha 0.6 over the newest 5 outcomes) for each kind and context in `status`, the CLI and each candidate; after 8 tries on the top action, an unblocked one-try action with a base of 0.55 or more, a past success and a score of at least 50% of the top score gets one more try and reports `explore_reason: 'single_try_action'`.
- **Better observation and repo files**: observation adds `package_metadata` and `dependabot_config` (28 checks in total), the English check also scans `.github/dependabot.yml`, and the repo adds `.github/dependabot.yml` with weekly npm updates.
- **Tests and docs**: `tests/round156.test.js` covers the package metadata check and action, the Dependabot config check and action, the fast rate, the single-try rule, the CLI output, the real cycle, the browser line and the real repo checks; `tools/round156-check.js` runs the offline Chromium check; docs in `docs/ROUND156.md`, `docs/research/round-1.98.0.md` and `docs/VERIFY.md` section 110.
- Version 1.98.0.

## 1.97.0 - 2026-12-31

- **New repo agent checks and actions**: `readme_license` checks that the README has a `## License` section that names MIT and links `LICENSE`, and `fix_readme_license` adds the real section when it is missing or weak; `package_engines` checks that `package.json` asks for Node 22 or newer in `engines.node`, and `fix_package_engines` sets `engines.node` to `>=22` and keeps the rest of the file.
- **Sharper rules and learning**: when the top action was already tried 5 or more times and another unblocked action with a base of 0.6 or more has 2 tries and a score of at least 60% of the top score, the agent gives it one try and reports `explore_reason: 'low_confidence_action'`; untried actions still use `untried_action` first and blocked actions stay out.
- **Better observation and repo files**: observation adds `readme_license` and `package_engines` (26 checks in total) and runs test files with `--test-concurrency=2` to keep CPU use lower; `package.json` adds `"engines": { "node": ">=22" }`.
- **Tests and docs**: `tests/round155.test.js` covers the README license check and action, the Node engine check and action, the low-confidence exploration rule, the CLI output, the real cycle, the browser line and the real repo checks; `tools/round155-check.js` runs the offline Chromium check; docs in `docs/ROUND155.md`, `docs/research/round-1.97.0.md` and `docs/VERIFY.md` section 109.
- Version 1.97.0.

## 1.96.0 - 2026-12-30

- **New repo agent checks and actions**: `contributing_guide` checks that `CONTRIBUTING.md` has setup steps, test commands, build steps and pull request notes, and `create_contributing` writes the real guide when the file is missing or weak; `gitignore` checks that `.gitignore` ignores `node_modules/`, agent temp files and logs, and `fix_gitignore` creates the file or adds only the missing lines.
- **Sharper checks and rules**: the healthier action rule now also runs when the top action has a falling recent trend, not only after a recent failure; candidates add `best_win_streak` and ties break by confidence, win streak and best win streak; the English check also scans `CONTRIBUTING.md`.
- **Better observation and repo files**: observation adds `contributing_guide` and `gitignore` (24 checks in total); the repo adds a real `CONTRIBUTING.md` and adds `.agent/*.tmp-*` and `*.log` to `.gitignore`.
- **Tests and docs**: `tests/round154.test.js` covers the contributing guide check and action, the `.gitignore` check and action, the falling trend healthier rule, the `best_win_streak` candidate field, the CLI output, the real cycle, the browser line and the real repo checks; `tools/round154-check.js` runs the offline Chromium check; docs in `docs/ROUND154.md`, `docs/research/round-1.96.0.md` and `docs/VERIFY.md` section 108.
- Version 1.96.0.

## 1.95.0 - 2026-12-30

- **New repo agent check and action**: `license_file` checks that `LICENSE` has the MIT license text, and `create_license` writes the real license when the file is missing or weak.
- **Sharper checks and rules**: `docs_index` now requires a description after the colon on each docs line and `fix_docs_index` rebuilds empty lines with a real description; when the top action has a recent failure and a healthier unblocked action (base 0.6 or more) has a better learned rate, `run_cycle` tries the healthier action and reports `explore_reason: 'healthier_action'`.
- **Better learning and observation**: `longestWinStreak` adds `best_win_streak` to each kind and context in `status()` and the CLI; observation adds `checks_ok` and `checks_failed` counts.
- **Tests and docs**: `tests/round153.test.js` covers the license check and action, the docs description rule, the healthier action rule, the best win streak, the CLI output, the real cycle, the browser line and the real repo checks; `tools/round153-check.js` runs the offline Chromium check; docs in `docs/ROUND153.md`, `docs/research/round-1.95.0.md` and `docs/VERIFY.md` section 107.
- Version 1.95.0.

## 1.94.0 - 2026-12-30

- **New repo agent check and action**: `changelog_entry` checks that `CHANGELOG.md` has a heading for the current version with a date and at least one bullet, and `create_changelog_entry` adds or repairs that entry.
- **Sharper checks and rules**: `research_note` now requires the current version and `create_research_note` rewrites a note that does not name it; candidates add `confidence`, `confidence_label` and `win_streak`, and ties break by confidence and win streak.
- **Better learning and faster observation**: `winStreak` counts the successes at the end of the history; `status()` adds `win_streak` for each kind and context and the CLI prints it. Observation reads `package.json` and `package-lock.json` through the per-cycle read cache.
- **Tests and docs**: `tests/round152.test.js` covers the changelog check and action, the research note version rule, the win streak and candidate fields, the CLI output, the real cycle, the browser line and the real repo checks; `tools/round152-check.js` runs the offline Chromium check; docs in `docs/ROUND152.md`, `docs/research/round-1.94.0.md` and `docs/VERIFY.md` section 106.
- Version 1.94.0.

## 1.93.0 - 2026-12-30

- **New repo agent check and action**: `security_policy` checks that `SECURITY.md` has the supported versions, the private reporting steps and the script data notes; `create_security_policy` writes the real policy when it is missing or weak.
- **Sharper checks and repairs**: `ci_workflow` now requires read-only permissions, 40 character action pins and `persist-credentials: false` (`workflowIssues`), and `create_ci_workflow` replaces a workflow that is not hardened. `fix_readme_agent_section` updates an incomplete section (and the check requires `--tests-json`); `research_note` requires `## Sources` and `## Notes`; `round_note` requires the current version; the create actions rewrite short or broken notes.
- **Better learning and faster observation**: `exploreThreshold` drops from 5 to 3 tries after a recent failure or a falling trend (`explore_threshold` in the report); `status()` adds per-kind and per-context `recent` windows and `last_detail` / `last_failed_at` for blocked entries; the CLI prints the last error; `readGit` uses one `git status --porcelain=v2 --branch` call (`parseGitStatusV2`) and adds `git.dirty_files`.
- **Tests and docs**: `tests/round151.test.js` covers the new helpers, the security policy check and action, the hardened CI check, the README section repair, the sharper note checks, the dynamic explore threshold, the richer status, the CLI dry run, the real cycle, the browser line, the git read and the real repo checks; `tools/round151-check.js` runs the offline Chromium check; docs in `docs/ROUND151.md`, `docs/research/round-1.93.0.md` and `docs/VERIFY.md` section 105.
- Version 1.93.0.

## 1.92.0 - 2026-12-30

- **Better repo agent learning**: a blocked action now waits a cooldown that doubles on each failed retry, from 24 hours up to 7 days (`cooldownFor`, `MAX_COOLDOWN_MS`). `status()` adds a recent window (`recent`: the last 10 outcomes with wins, losses, hit rate and a `trend` of `up`, `down` or `flat`) plus a trend for each kind and context, and blocked entries show their own `cooldown_ms`. The CLI prints the recent line, the kind and context confidence and the trend.
- **New repo agent checks and actions**: `round_note` checks that `docs/ROUND<N>.md` exists for the current version and `create_round_note` writes a real note from the observation when it is missing or too short; `memory_consistent` checks that memory stats agree with the history and `repair_memory` now rebuilds stats and drops blocks that the history does not support; `ci_workflow` now checks that a workflow runs `npm run check` and `create_ci_workflow` writes the real workflow when it is missing or wrong.
- **Sharper rules and faster observation**: `decide` lists one candidate per id and keeps the higher base when two checks map to the same action. A saved CI result is reused while the git head stays the same and the run is finished (`cachedCi`), and the gh timeout is shorter. The round lookup shares the per-observation read cache. `node tools/agent-cli.mjs run --tests-json <file>` feeds a saved test result (from CI or a light local run) to the agent so it can observe without running the suite again.
- **Tests and docs**: `tests/round150.test.js` covers the cooldown backoff, the recent window and trend, memory consistency and repair, the round note and CI workflow checks and actions, the CI cache, candidate dedupe, the CLI output, the browser repair and the real cycle; `tools/round150-check.js` runs the offline Chromium check for the panel strip and the new status fields; docs in `docs/ROUND150.md`, `docs/research/round-1.92.0.md` and `docs/VERIFY.md` section 104.
- Version 1.92.0.

## 1.91.0 - 2026-12-29

- **Sharper repo agent rules**: the candidate score now divides by `1 + 0.2 * streak`, so an action that keeps failing drops faster. When the top available action was already tried 5 or more times, `run_cycle` tries an untried lower-ranked action once and marks the report with `explored: true` and `explore_reason: 'untried_action'` (blocked-top exploration keeps `blocked_top`). The agent reloads memory after an action before it saves the outcome, so actions that edit memory keep their change.
- **Better repo agent learning**: `learnedRate(memory, kind, context, now)` fades old outcomes with a 7 day half-life (`RECENCY_HALF_LIFE_MS`) and `decide` passes the clock, so stale history moves back toward the 0.5 prior. `status()` adds per-kind `contexts` with wins, losses, tries, plain rate, weighted rate, confidence and streak, plus `recency_half_life_ms`, `streak_penalty` and `explore_after_tries`; the CLI prints one context line per kind.
- **New repo agent checks and actions**: `docs_stale` checks that every docs list line in `README.md` points to a real file and `prune_docs_index` removes stale lines; `package_scripts` checks the core npm scripts (`build`, `agent`, `agent:status`, `test`, `check`) and `sync_package_scripts` fixes missing or wrong ones while keeping every other script; `blocks_fresh` checks for blocked entries whose 24 hour cooldown is over and `prune_blocks` removes them (an expired block whose check still fails is retried instead of pruned). Every action stays safe and idempotent.
- **Faster and more useful observation**: one read cache per observation shares file reads between the test fingerprint, the English check, the research note check and the file checks. The observation adds a `git` object (head, branch, dirty, ahead, behind) read with hidden git calls and skipped when there is no `.git` or with `git: false`.
- **Tests and docs**: `tests/round149.test.js` covers the streak penalty, time decay, context stats, untried exploration, the new checks and actions, the memory reload, the git signal, the read cache, the CLI output and the real cycle; `tools/round149-check.js` runs the offline Chromium check with renders `docs/renders/panel-round149-*`; docs in `docs/ROUND149.md`, `docs/research/round-1.91.0.md` and `docs/VERIFY.md` section 103.
- Version 1.91.0.

## 1.90.0 - 2026-12-29

- **Smarter repo agent learning**: `src/agent.js` now ranks actions with a context-aware, recency-weighted rate (`learnedRate`, exponential moving average with alpha 0.35) while keeping the plain Laplace rate `(wins + 1) / (wins + losses + 2)`. A failure streak resets on success. Blocked actions wait a 24 hour cooldown before one retry; a failed retry refreshes the cooldown and a success clears the block. When the top-ranked action is blocked, `run_cycle` explores the next available action (`explored`, `skipped_blocked`). `status()` shows per-kind `confidence` (0 to 1) and a `confidence_label` (`none`, `low`, `medium`, `high`), plus `weighted_rate` and `streak`; the CLI prints them and blocked entries show `retry after`.
- **New repo agent checks and actions**: `research_note` checks `docs/research/round-<version>.md` and `create_research_note` writes a real note from the observation when it is missing; `observation_current` checks `.agent/observation.json` against the version and file fingerprint; `agent_clean` checks for leftover `.agent/*.tmp-*` files and `clean_temp_files` removes them. Every action stays safe and idempotent.
- **Faster observation**: `tests_signature` (a SHA-256 over tests, source, tools, docs and package files) lets repeated observations reuse the saved test result when nothing changed; `freshTests: true` forces a full run. The observation JSON keeps the same fields and adds the new checks.
- **Tests and docs**: `tests/round148.test.js` covers the new learning rules, cooldown, explore, confidence, new checks and actions, the observation cache and the real cycle; `tools/round148-check.js` runs the offline Chromium check with renders `docs/renders/panel-round148-*`; docs in `docs/ROUND148.md`, `docs/research/round-1.90.0.md` and `docs/VERIFY.md` section 102.
- Version 1.90.0.

## 1.89.0 - 2026-12-29

- **Repo agent**: every repo now has one small self-learning agent with the same loop: OBSERVE (version, build, checksums, docs list, README truth, English check, memory, unit tests, CI), DECIDE (rules ranked by the learned success rate of each action kind), ACT (safe, idempotent fixes) and LEARN (memory of what worked and what failed; an action that fails twice is blocked and skipped, a success clears the block). `src/agent.js` holds the pure core built into the bundle; `tools/agent-cli.mjs` runs `run [--dry-run] [--json]`, `status [--json]` and `reset-memory`; memory lives in `.agent/memory.json` and the last observation in `.agent/observation.json`. The rate for each kind is `(wins + 1) / (wins + losses + 2)`.
- **Repo agent actions**: `sync_versions` (package-lock.json and src/ui.js follow package.json), `repair_memory` (schema, 200-entry history cap, blocked list), `rebuild_bundle` (node tools/build.js), `refresh_checksums` (SHA256SUMS.txt), `fix_docs_index` (README docs list covers every docs/ROUND*.md and docs/research/round-*.md), `fix_readme_agent_section` (the Repo agent section), `sync_readme_test_count` (README npm test count) and `save_observation` (latest observation snapshot). Every action is safe, idempotent and supports `--dry-run`.
- **Panel agent line**: the CHECK tab has a REPO AGENT strip with a `run agent` button and one line: `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`. The panel runs a light browser cycle (panel mount, storage, memory schema, version in the header, English panel text) and keeps its own copy in browser storage with the same schema. The paper (light) theme gives the strip its own paper ticket look.
- `tools/build.js` includes `src/agent.js` in the bundle; `package.json` adds `npm run agent`, `npm run agent:status` and `npm run test:round147`.
- `tests/round147.test.js` and `tools/round147-check.js` (offline Chromium check with mocked routes); docs in `docs/ROUND147.md` and `docs/research/round-1.89.0.md`; renders `docs/renders/panel-round147-*`.
- Version 1.89.0.

## 1.88.0 - 2026-12-29

- **Create group DM**: the `USER` fold `group DM` block has a `create group DM` group with `ACCESS TOKENS` (one per line, 1 to 9, never saved) and optional `NICKS` (`USER ID: NICK` per line, up to 9). `create group DM` sends `POST /users/@me/channels` with `access_tokens` and an optional `nicks` map, shows the new group DM with `copy` and `use`, clears the tokens after a success and never logs them. `api.createGroupDm`, `api.cleanGroupDmTokens`, `api.cleanGroupDmNicks` and `api.groupDmTokens` hold the check and request side.
- **User connections**: the `USER` fold has a `connections` group with `load connections`. It reads `GET /users/@me/connections` and lists each linked account with type, name, ID, verified, visible, friend sync, activity, two-way link, revoked and app count, with `copy`. `api.userConnectionsUrl`, `api.connectionFromJson` and `api.listUserConnections` hold the read side.
- **Add member**: the `MEMBERS` fold has an `add member` group with `USER ID`, `ACCESS TOKEN` (for add, never saved), `NICK`, `ROLE IDS`, `mute`, `deaf` and `add member`. It sends `PUT /guilds/{guild.id}/members/{user.id}` with `access_token` and the optional fields, clears the access token after a success and never logs it. `api.addGuildMember` holds the request side.
- **Delete server**: the `SERVER` fold has a `danger zone` group with `delete server`. The first press arms the button for 4 seconds; the second press sends `DELETE /guilds/{guild.id}` and hides the server info card. Only the owner can delete a server. `api.deleteGuild` holds the request side.
- **Random range token**: `{random:1-6}` picks a whole number in a range, both ends included, up to 9 digits each. A bad range falls back to the plain 4-digit `{random}` value. The INSERT bar adds a `range` button that drops `{random:1-6}` at the caret. `core.randomRange` holds the rule.
- `src/api.js`: group DM create, user connections, add member and delete server helpers; `src/core.js`: `randomRange` and the `{random:min-max}` token in `renderTemplate`; `src/ui.js`: the new groups, handlers and clear wiring; `src/ui-shell.js`: the new markup and the `range` insert button.
- `tests/round146.test.js` and `tools/round146-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.88.0.md`; renders `docs/renders/panel-round146-*`.
- Version 1.88.0.

## 1.87.0 - 2026-12-29

- **Card collapsible items**: COMPOSE has a `COLLAPSIBLE ITEMS` list in the `CARD` fold with up to 10 rows. Each row has a label (1 to 100 chars), text (max 4000 chars), an optional description (max 100 chars) and an `open at start` switch. Each item becomes a child text display inside one Collapsible (type 24). The preview shows `▸ <label>` tags and the hint counts the items. `api.cleanCardCollapsible` and `core.normalizeCardCollapsible` hold the check side.
- **Card overflow menu links**: the `CARD` fold has an `OVERFLOW MENU LINKS` list with up to 8 link rows. Each row has a label (max 80 chars), an `http(s)` URL (max 512 chars), an optional description (max 100 chars) and an optional group label (max 80 chars). Items with the same group label share a group. The card adds one Overflow Menu (type 25) with link Menu Action Items (type 26, style 3) in its own action row. `api.cleanCardOverflow` and `core.normalizeCardOverflow` hold the check side.
- **Card thumbnail**: the `CARD` fold has `THUMBNAIL` (`http(s)` or `attachment://name`), `THUMBNAIL SIZE` (large responsive, large, medium responsive, medium, small) and a `spoiler thumbnail` switch. With a thumbnail the main text becomes a Section (type 9) with a Thumbnail (type 11) accessory that carries `size` 0 to 4 and an optional `spoiler` flag. The preview shows a small square thumbnail. `api.cleanCardThumb` holds the request check. Cards count every component toward Discord's 40 component limit and stop with `Cards allow up to 40 components.`
- **Group DM recipients**: the `USER` fold has a `group DM` block with `CHANNEL ID` (empty = target channel), `USER ID`, `ACCESS TOKEN` (for add, never saved or logged), `NICK` (optional, max 100 chars), `add recipient` and `remove recipient`. `add recipient` sends `PUT /channels/{channel.id}/recipients/{user.id}` with `access_token` and an optional `nick`; `remove recipient` sends `DELETE /channels/{channel.id}/recipients/{user.id}` with no body. `api.groupDmRecipientUrl`, `api.addGroupDmRecipient` and `api.removeGroupDmRecipient` hold the request side.
- **Shuffle queue**: the queue tools add a `shuffle queue` button next to `reverse queue`. One click puts the composer lines in a random order and keeps fenced blocks whole; `undo` puts the old order back. One line says `Need at least two lines to shuffle.` and repeated lines say `Need at least two different lines to shuffle.` `core.shuffleMessages(text, random)` holds the order side.
- `src/api.js`: card collapsible, overflow and thumbnail checks and builders, group DM recipient helpers; `src/core.js`: card config fields and checks, preflight notes, `shuffleMessages`; `src/ui.js`: the card lists, preview, group DM handlers and shuffle queue; `src/ui-shell.js`: the new markup and styles.
- `tests/round145.test.js` and `tools/round145-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.87.0.md`; renders `docs/renders/panel-round145-*`.
- Version 1.87.0.

## 1.86.0 - 2026-12-29

- **Channel info extras**: `Check channel` now shows a channel info card under the channel line. It reads the extra fields from `GET /channels/{id}`: position, last message, last pin time, total messages sent, overwrites, channel flags with names, voice bitrate, user limit, region, video quality, thread slowmode, forum sort, forum layout, default reaction, tags, applied tags, thread member and message counts, group DM recipients, owner, icon, managed and app. The last message row has `edit`, `reply` and `copy` buttons. The notice adds a short summary of the extras. `api.channelFlagNames`, `api.channelInfoExtrasFromJson` and `api.channelInfoExtrasText` hold the read and text side; `api.channelInfo` returns the new fields.
- `src/api.js`: channel flag names, channel info extras and text helpers; `src/ui.js`: the card, the last message actions and the notice; `src/ui-shell.js`: the card markup.
- `tests/round144.test.js` and `tools/round144-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.86.0.md`; renders `docs/renders/panel-round144-*`.
- Version 1.86.0.

## 1.85.0 - 2026-12-28

- **Reverse queue**: the queue tools add a `reverse queue` button next to `dedupe queue`. One click flips the order of the composer lines and keeps fenced blocks whole. The board, next up and budget repaint through the same input event a paste uses, and `undo` puts the old order back. One line or repeated lines say `Need at least two different lines to reverse.`
- `src/core.js`: `reverseMessages(text)` returns `{ text, count, reversed }`; `src/ui-shell.js`: the button; `src/ui.js`: the handler and the listener.
- `tests/round143.test.js` and `tools/round143-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.85.0.md`; renders `docs/renders/panel-round143-*`.
- Version 1.85.0.

## 1.84.0 - 2026-12-23

- **Card messages**: COMPOSE has a `CARD` fold under `EMBED` with `send as a card`, `ACCENT` (hex like `#63d69b`), `IMAGE` (`http(s)` or `attachment://name`), `spoiler card`, a live preview and `clear card`. A card sends one components v2 container (type 17) with a text display (type 10), an optional divider and image gallery (types 14 and 12), one file component (type 13) per attached file and the link buttons from `BUTTONS`, with the `IS_COMPONENTS_V2` flag (32768) and no `content`. Cards work in token mode, webhook mode (with `with_components=true`) and forum thread starters. A card cannot share a message with an embed, a poll, stickers or a theme. `api.cleanCard`, `api.cardComponents` and `core.cardFromConfig` hold the check and build side; the preflight adds `sends a card` or `card: <error>`, and the receipt adds `Card: yes` or `Card: spoiler`.
- **Message flags and scan extras**: `api.messageExtras` reads the voice message flag (8192), the card flag (32768), the silent flag (4096), the components count, spoiler files (flag 8), animated files (flag 32) and the content scan flags explicit (16), gore (64) and self-harm (128) from files and embeds. `api.messageExtrasText` adds `voice message`, `card`, `silent`, `N spoiler file(s)` and `flagged explicit, gore, self-harm`. Recent message rows, `load message` and `load webhook message` show the new text.
- **Attachment editing**: `load message` and `load webhook message` return the files of the message. `EDIT A MESSAGE` shows a `FILES` list with each file name, a `spoiler` switch and an `alt text` input (max 1024 chars). `edit message` and `edit webhook message` send `attachments: [{ id, description, is_spoiler }]` and allow an empty text when files are loaded. Changing the message ID or pressing `use last sent` clears the loaded files. `api.attachmentList` and `api.cleanEditAttachments` hold the read and check side.
- **Member flags**: `api.memberFlagNames` reads the four member flags: `rejoined` (1), `onboarding done` (2), `bypasses verification` (4) and `onboarding started` (8). Member rows show them on the joined line after the join date.
- **Server info extras**: `api.getGuild` reads `preferred_locale`, `mfa_level`, `nsfw_level`, `system_channel_flags`, `max_members`, `max_presences`, `max_video_channel_users` and `max_stage_video_channel_users`. The server info card adds a row with `locale`, `mfa`, `nsfw`, `max N members`, `video`, `stage video` and `system flags` when they are set.
- `src/api.js`: card, message flag, attachment edit, member flag and server info helpers; `src/core.js`: card config, preflight and receipt; `src/ui.js`: the card fold, edit files list, member flags and server info row; `src/ui-shell.js`: the new markup; `src/boot.js`: card on the send path.
- `tests/round142.test.js` and `tools/round142-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.84.0.md`; renders `docs/renders/panel-round142-*`.
- Version 1.84.0.

## 1.83.0 - 2026-12-23

- **Event recurrence**: the `EVENTS` fold has a `recurrence` group in the create and edit blocks with `REPEAT` (none, every day, every weekday, every week, every 2 weeks, every month, every year), `WEEKDAY`, `WEEK OF MONTH`, `MONTH` and `DAY OF MONTH`. Create sends `recurrence_rule` with `start` set to the event start time. Edit fills the fields from the loaded event, sends `recurrence_rule` only when the repeat changed or the start time changed with a repeat, and sends `recurrence_rule: null` to clear it. Event rows show the repeat text. `api.recurrenceRuleFromJson`, `api.recurrenceRuleBody` and `api.recurrenceText` hold the parse, build and summary side.
- **Message extras**: `api.messageExtras` and `api.messageExtrasText` read replies, forwards, stickers, embeds, files, polls, threads, pins, edits, webhooks and commands. Recent message rows show the extras after the ID and time. `load message` and `load webhook message` show the same summary in the edit note. `api.listMessages`, `api.getMessage` and `api.getWebhookMessage` return `extras` and `extrasText`.
- **Member extras**: `api.guildMember`, `api.searchGuildMembers` and `api.listGuildMembers` read `premium_since` as `premiumSince` and `pending`. Member rows show `boosting since <date>` and `pending`.
- `src/api.js`: recurrence, message extras and member extras helpers; `src/ui.js`: the new fields, handlers, clear and listeners; `src/ui-shell.js`: the new markup.
- `tests/round141.test.js` and `tools/round141-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.83.0.md`; renders `docs/renders/panel-round141-*`.
- Version 1.83.0.

## 1.82.0 - 2026-12-23

- **Ban lookup**: the `MODERATION` fold has a `load ban` button. It reads `GET /guilds/{guild.id}/bans/{user.id}` with the `USER ID` field and shows a card with the name, the ID, the reason and a `copy` button. A user who is not banned says `This user is not banned.` and the card hides. `api.getGuildBan` holds the request side.
- **List members**: the `MEMBERS` fold has a `list members` group with `LIMIT` (1 to 1000, default 25) and `AFTER USER ID` (optional, 15 to 22 digits). The button reads `GET /guilds/{guild.id}/members?limit=N&after=ID`; rows show the name, the ID, `bot`, the roles count and the join date, with `copy` and `mention`. Bots need the `GUILD_MEMBERS` intent; user tokens work without it. `api.guildMembersUrl` and `api.listGuildMembers` hold the request side.
- **Thread member lookup**: the `THREADS` fold has a `load member` button. It reads `GET /channels/{channel.id}/thread-members/{user.id}?with_member=true` and shows one row with the name, the ID, the join date, the flags and the roles count. A user who is not in the thread says `That user is not in this thread.` `api.getThreadMember` holds the request side.
- **Webhook message lookup**: the `EDIT A MESSAGE` fold has a `load webhook message` button in webhook mode. It reads `GET /webhooks/{webhook.id}/{webhook.token}/messages/{message.id}` with an optional `thread_id`, fills `NEW TEXT` and names the author, the embeds and the files in the note. A message with no text says `Webhook message <id> has no text.` `api.getWebhookMessage` holds the request side.
- **Get emoji**: the `EMOJIS` fold has a `get emoji` button. It reads `GET /guilds/{guild.id}/emojis/{emoji.id}`, fills the edit fields and adds the emoji to the list. `api.getGuildEmoji` was already in the API layer; the panel now uses it.
- **Guild tag on user cards**: `api.userFromJson` reads `primary_guild` as `primaryGuild` with the guild ID, the tag, the badge and the enabled flag. The user card and the profile card show `tag <tag>` when the user has a guild tag.
- `src/api.js`: ban lookup, list members, thread member lookup, webhook message lookup and guild tag helpers; `src/ui.js`: the new buttons, cards, clear and listeners; `src/ui-shell.js`: the new markup.
- `tests/round140.test.js` and `tools/round140-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.82.0.md`; renders `docs/renders/panel-round140-*`.
- Version 1.82.0.

## 1.81.0 - 2026-12-23

- **Role extras**: the `ROLES` fold now takes a single color (`#rrggbb`) or a gradient (`#rrggbb,#rrggbb`, or the holographic `#a9c9ff,#ffbbec,#ffc3a0`) in the create and edit color fields, plus a `ROLE ICON` file (PNG, JPG or GIF, max 256 KB) or an `OR EMOJI` field. Picking an icon clears the emoji and typing an emoji clears the icon; `clear icon` removes the icon on save and `none` in the edit emoji field clears the emoji. Role rows show the gradient colors, `icon` or the emoji, and `hoist`, and each row has `up` and `down` buttons that send `PATCH /guilds/{guild.id}/roles` with the swapped positions. `api.ROLE_ICON_MAX_BYTES`, `api.ROLE_GRADIENT_HOLOGRAPHIC`, `api.roleFromJson`, `api.parseRoleColors`, `api.roleIconCheck` and `api.modifyGuildRolePositions` hold the check and request side.
- **Event edit**: the `EVENTS` fold has an `edit event` block with `EVENT ID`, `EVENT NAME`, `DESCRIPTION`, `START TIME`, `END TIME`, `TYPE`, `CHANNEL ID`, `LOCATION`, `COVER IMAGE` (PNG, JPG or GIF, max 8 MB), `REASON`, `load event`, `save event` and `clear image`. Each event row has an `edit` button that fills the block. `load event` reads `GET /guilds/{guild.id}/scheduled-events/{event.id}?with_user_count=true`; `save event` sends only the changed fields to `PATCH /guilds/{guild.id}/scheduled-events/{event.id}` with the reason in `X-Audit-Log-Reason`. Changing the type to external sends `channel_id: null`, the location and the end time. `api.EVENT_IMAGE_MAX_BYTES`, `api.getGuildScheduledEvent` and `api.modifyGuildScheduledEvent` hold the check and request side.
- **Auto mod edit**: the `AUTO MOD` fold has an `edit rule` block with `RULE ID`, `RULE NAME`, `ACTION`, `PRESET`, `KEYWORDS`, `REGEX`, `ALLOW LIST`, `MENTION LIMIT`, `ALERT CHANNEL ID`, `TIMEOUT MINUTES`, `CUSTOM MESSAGE`, `EXEMPT ROLE IDS`, `EXEMPT CHANNEL IDS`, an `enabled` switch, `REASON`, `load rule` and `save rule`. Each rule row has an `edit` button that fills the block. `load rule` reads `GET /guilds/{guild.id}/auto-moderation/rules/{rule.id}`; `save rule` sends the trigger metadata, actions, exempt lists and state to `PATCH /guilds/{guild.id}/auto-moderation/rules/{rule.id}` with the reason in `X-Audit-Log-Reason`. The trigger type stays the same. `api.getAutoModRule` and the extended `api.modifyAutoModRule` hold the request side.
- **Webhook edit**: the `WEBHOOKS` fold has an `edit webhook` block with `WEBHOOK ID`, `NEW NAME`, `NEW AVATAR` (PNG, JPG or GIF, max 10 MB), `MOVE TO CHANNEL ID`, `REASON`, `load webhook`, `save webhook` and `clear avatar`. Channel and server webhook rows have an `edit` button that fills the block. `load webhook` reads `GET /webhooks/{webhook.id}`; `save webhook` sends only the changed fields to `PATCH /webhooks/{webhook.id}` with the reason in `X-Audit-Log-Reason`. `api.getWebhook` and `api.modifyWebhook` hold the request side.
- **My DMs**: the `USER` fold has a `my DMs` block with `load my DMs`. It reads `GET /users/@me/channels` and lists each DM and group DM channel with the name, ID, type, people count and recipients, with `copy` and `use`; `use` sets the channel as the target channel. `api.userDmsUrl`, `api.dmChannelFromJson` and `api.listUserDms` hold the request and decode side.
- `src/api.js`: role extras, event edit, auto mod edit, webhook edit and DM list helpers; `src/ui.js`: the new blocks, row buttons, clear and listeners; `src/ui-shell.js`: the new markup.
- `tests/round139.test.js` and `tools/round139-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.81.0.md`; renders `docs/renders/panel-round139-*`.
- Version 1.81.0.

## 1.80.0 - 2026-12-23

- **Polls**: the API box has a `POLLS` fold in token mode with `load voters` and `end poll`. `load voters` sends `GET /channels/{channel.id}/polls/{message.id}/answers/{answer_id}` with `limit` (1 to 100, default 25) and optional `after`, and lists the users who picked that answer with `copy` for the user ID. `end poll` needs a second press and sends `POST /channels/{channel.id}/polls/{message.id}/expire`; the result card shows the question, open or ended, the expiry, the answers and the vote counts. `api.POLL_ANSWER_ID_MIN`, `api.POLL_ANSWER_ID_MAX`, `api.POLL_VOTERS_LIMIT_MAX`, `api.pollAnswerFromJson`, `api.pollFromJson`, `api.pollAnswersUrl`, `api.pollExpireUrl`, `api.getPollVoters` and `api.endPoll` hold the request and decode side.
- **Soundboard send and edit**: the `SOUNDBOARD` fold now also has `send sound` (`VOICE CHANNEL ID`, `SOUND ID`, optional `SOURCE SERVER ID`, sends `POST /channels/{channel.id}/send-soundboard-sound`) and `edit sound` (`SOUND ID`, `NEW NAME` 2 to 32 chars, `NEW VOLUME` 0 to 1, `NEW EMOJI` as an emoji or ID with `none` to clear, `REASON` max 512 chars). `load sound` reads `GET /guilds/{guild.id}/soundboard-sounds/{sound.id}` and fills the edit fields; `save sound` sends only the changed fields to `PATCH /guilds/{guild.id}/soundboard-sounds/{sound.id}` with the reason in `X-Audit-Log-Reason`. `api.sendSoundboardSoundUrl`, `api.sendSoundboardSound`, `api.getGuildSoundboardSound` and `api.modifyGuildSoundboardSound` hold the request side.
- **Voice states and all regions**: the `VOICE` fold has an `all regions` button that reads `GET /voice/regions`, and a `voice state` block with `USER ID` (empty means you), `MOVE TO CHANNEL ID`, `load state`, `suppress`, `unsuppress`, `request to speak` and `clear request`. `load state` reads `GET /guilds/{guild.id}/voice-states/@me` or `/{user.id}` and shows the channel, mute, deaf, camera, stream, suppress and speak request flags. The change buttons send `PATCH` with `suppress`, `channel_id` and `request_to_speak_timestamp`. `api.voiceRegionsUrl`, `api.listVoiceRegions`, `api.guildVoiceStateUrl`, `api.voiceStateFromJson`, `api.getVoiceState` and `api.modifyVoiceState` hold the request and decode side.
- **Server invites and invite target users**: the `INVITE` fold now has `load server invites` (`GET /guilds/{guild.id}/invites`) with `copy` and a two-step `revoke`, and an `invite target users` block with `INVITE CODE OR LINK`, `USER ID`, `BULK USER IDS` (max 1000), `load targets`, `add user`, `remove user`, `bulk add`, `bulk remove` and `job status`. `load targets` reads the CSV from `GET /invites/{invite.code}/target-users`; `add user` and `remove user` send `PUT` and `DELETE` to `/invites/{invite.code}/target-users/{user.id}`; `bulk add` and `bulk remove` send `POST` to `/bulk-add` and `/bulk-delete` with `user_ids`; `job status` reads `GET /invites/{invite.code}/target-users/job-status` and shows the status, processed and total users and any error. `api.guildInvitesUrl`, `api.listGuildInvites`, `api.inviteTargetUsersUrl`, `api.inviteTargetBulkUrl`, `api.inviteTargetJobUrl`, `api.parseTargetUsersCsv`, `api.textRequest`, `api.getInviteTargetUsers`, `api.addInviteTargetUser`, `api.removeInviteTargetUser`, `api.bulkInviteTargetUsers`, `api.getInviteTargetJob` and `api.VOICE_STATE_JOB_NAMES` hold the request and decode side.
- **Server webhooks**: the `WEBHOOKS` fold now has `load server webhooks` (`GET /guilds/{guild.id}/webhooks`) with `use` and `copy` on each row. `api.guildWebhooksUrl` and `api.listGuildWebhooks` hold the request side.
- `src/api.js`: poll, soundboard, voice state, invite target and server webhook helpers; `src/ui.js`: the polls fold, the new blocks, clear and listeners; `src/ui-shell.js`: the new markup.
- `tests/round138.test.js` and `tools/round138-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.80.0.md`; renders `docs/renders/panel-round138-*`.
- Version 1.80.0.

## 1.79.0 - 2026-12-23

- **Profile editor**: the API box has a `PROFILE` fold in token mode with `load profile` and `save profile`. `load profile` sends `GET /users/@me` and shows the name, ID, created date, avatar hash, banner hash and flags, with `copy` for the ID. `save profile` sends `PATCH /users/@me` with the new username, avatar or banner (PNG, JPG or GIF files up to 10 MB, read as data URIs). A username change needs a second press inside 5 seconds. Usernames are 2 to 32 characters, cannot contain `@`, `#`, `:`, ```` ``` ```` or `discord`, and cannot be `everyone` or `here`. `api.USERNAME_MIN`, `api.USERNAME_MAX`, `api.usernameValue`, `api.usernameCheck`, `api.getCurrentUser` and `api.modifyCurrentUser` hold the check and request side.
- **Channel settings**: the `CHANNEL EDIT` fold now also edits the voice, stage, thread and forum settings: `BITRATE` (8000 to 384000), `USER LIMIT` (0 to 10000), `VOICE REGION` (empty means automatic), `AUTO ARCHIVE` (1 hour, 1 day, 3 days or 7 days), `THREAD SLOWMODE` (0 to 21600 seconds), `FORUM SORT` (latest activity or creation date), `FORUM LAYOUT` (not set, list or gallery), `DEFAULT REACTION` (an emoji or `name:id`), `FORUM TAGS` (one per line as `name | emoji`, max 20) and `REASON` (max 512 chars, sent in `X-Audit-Log-Reason`). `load channel` fills the new fields from `GET /channels/{channel.id}`; `save channel` sends only the changed fields to `PATCH /channels/{channel.id}`. An empty region sends `rtc_region: null`; an empty reaction sends `default_reaction_emoji: null`; an empty tags box sends `available_tags: []`. Existing tags keep their ID and moderated flag when the name matches. The fold hint lists the pending changes. `api.CHANNEL_BITRATE_MIN`, `api.CHANNEL_BITRATE_MAX`, `api.CHANNEL_USER_LIMIT_MAX`, `api.CHANNEL_ARCHIVE_VALUES`, `api.CHANNEL_REASON_MAX`, `api.FORUM_TAG_MAX`, `api.FORUM_TAG_NAME_MAX`, `api.reactionEmoji`, `api.forumTags`, `api.channelTagFromJson`, `api.channelReactionFromJson`, `api.channelExtrasFromJson` and `api.channelExtrasFallback` hold the check and decode side.
- **Fold filter**: a filter row sits above the folds in the API box with a text input, a `clear` button and a count note. Typing words hides the folds that do not match the summary text or the fold ID; every word must match. The note shows `N tools`, `X of N tools` or `no tools match`. When exactly one fold matches, it opens on its own. `Escape` in the input or the `clear` button shows every fold again. The filter row hides in webhook mode with the other token-only tools.
- `src/api.js`: profile and channel settings helpers; `src/ui.js`: the profile fold, the channel settings, the fold filter, clear and listeners; `src/ui-shell.js`: the new markup and the filter style.
- `tests/round137.test.js` and `tools/round137-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.79.0.md`; renders `docs/renders/panel-round137-*`.
- Version 1.79.0.

## 1.78.0 - 2026-12-23

- **Emoji manager**: the API box has an `EMOJIS` fold in token mode with `load emojis`, `create emoji`, `save emoji` and `delete emoji`. `load emojis` sends `GET /guilds/{guild.id}/emojis` and rows show the name, animated or static, managed or custom, available or unavailable, the role count, the ID and the markup, with `copy`, `edit` and a two-step `delete`. `copy` copies `<:name:id>` or `<a:name:id>`. `create emoji` takes `EMOJI NAME` (2 to 32 letters, numbers or `_`), an image file (PNG, JPG, GIF or WebP, max 256 KB, read as a data URI), optional role IDs and a reason, and sends `POST /guilds/{guild.id}/emojis` with `name`, `image` and `roles`. `edit` fills the emoji ID, name and roles; `save emoji` sends `PATCH /guilds/{guild.id}/emojis/{emoji.id}` with the new name and roles (an empty roles field clears the roles when the emoji had roles). `delete emoji` needs a second press and sends `DELETE /guilds/{guild.id}/emojis/{emoji.id}`. Needs Manage Expressions. `api.guildEmojiUrl`, `api.emojiFromJson`, `api.emojiName`, `api.emojiRoles`, `api.emojiImage`, `api.listGuildEmojis`, `api.getGuildEmoji`, `api.createGuildEmoji`, `api.modifyGuildEmoji` and `api.deleteGuildEmoji` hold the request and decode side.
- **Sticker manager**: the API box has a `STICKERS` fold in token mode with `load stickers`, `load packs`, `create sticker`, `save sticker`, `delete sticker`, `get sticker` and `get pack`. `load stickers` sends `GET /guilds/{guild.id}/stickers` and rows show the name, format, type, available or unavailable, tags, ID and description, with `copy`, `edit` and a two-step `delete`. `create sticker` takes `STICKER NAME` (2 to 30 chars), `TAGS` (max 200), optional `DESCRIPTION` (empty or 2 to 100 chars), a file (PNG, APNG, GIF or Lottie JSON, max 512 KB) and a reason, and sends a `multipart/form-data` body to `POST /guilds/{guild.id}/stickers` with `name`, `description`, `tags` and `file`. `edit` fills the sticker ID, name, tags and description; `save sticker` sends `PATCH /guilds/{guild.id}/stickers/{sticker.id}` with the new name, tags and description (an empty description clears it when the sticker had one). `delete sticker` needs a second press and sends `DELETE /guilds/{guild.id}/stickers/{sticker.id}`. `get sticker` reads `GET /stickers/{sticker.id}`. `load packs` reads `GET /sticker-packs` and lists each pack with `copy` and `get`; `get pack` reads `GET /sticker-packs/{pack.id}`. Needs Manage Expressions. `api.guildStickerUrl`, `api.stickerUrl`, `api.stickerPacksUrl`, `api.stickerPackUrl`, `api.stickerFromJson`, `api.stickerPackFromJson`, `api.stickerName`, `api.stickerDescription`, `api.stickerTags`, `api.stickerFileCheck`, `api.listGuildStickers`, `api.getGuildSticker`, `api.createGuildSticker`, `api.modifyGuildSticker`, `api.deleteGuildSticker`, `api.getSticker`, `api.listStickerPacks` and `api.getStickerPack` hold the request and decode side.
- **Templates**: the API box has a `TEMPLATES` fold in token mode with `load templates`, `create template`, `save template`, `sync template`, `delete template` and `get template`. `load templates` sends `GET /guilds/{guild.id}/templates` and rows show the name, code, uses, synced or needs sync, creator, link and description, with `copy code`, `copy link`, `edit`, `sync` and a two-step `delete`. `create template` takes `TEMPLATE NAME` (1 to 100 chars) and optional `DESCRIPTION` (max 120 chars) and sends `POST /guilds/{guild.id}/templates`. `edit` fills the code, name and description; `save template` sends `PATCH /guilds/{guild.id}/templates/{code}` with the new name and description (an empty description clears it when the template had one). `sync template` sends `PUT /guilds/{guild.id}/templates/{code}`. `delete template` needs a second press and sends `DELETE /guilds/{guild.id}/templates/{code}`. `get template` reads `GET /guilds/templates/{code}`. Needs Manage Server. `api.templateCode`, `api.guildTemplatesUrl`, `api.guildTemplateUrl`, `api.templateByCodeUrl`, `api.templateFromJson`, `api.templateName`, `api.templateDescription`, `api.listGuildTemplates`, `api.getGuildTemplate`, `api.createGuildTemplate`, `api.syncGuildTemplate`, `api.modifyGuildTemplate` and `api.deleteGuildTemplate` hold the request and decode side.
- **User tools**: the API box has a `USER` fold in token mode with `my servers`, `create DM`, `send typing`, `get user`, `load my member` and `save my member`. `my servers` sends `GET /users/@me/guilds?with_counts=true` and rows show the name, owner, member and online counts, features and ID, with `copy` and a two-step `leave` that sends `DELETE /users/@me/guilds/{guild.id}`. `create DM` takes a user ID and sends `POST /users/@me/channels` with `recipient_id`; the result row shows the DM channel ID with `copy` and `use`, and `use` sets it as the target channel. `send typing` sends `POST /channels/{channel.id}/typing` for the channel ID field or the target channel. `get user` reads `GET /users/{user.id}` and shows the name, bot or user, ID, created date, avatar, banner and flags, with `copy`. `load my member` reads `GET /users/@me/guilds/{guild.id}/member` and fills the nick and bio; `save my member` sends `PATCH /guilds/{guild.id}/members/@me` with the nick, bio, avatar and banner (PNG, JPG or GIF files up to 10 MB, read as data URIs) and the reason in `X-Audit-Log-Reason`. `api.currentUserGuildsUrl`, `api.leaveGuildUrl`, `api.createDmUrl`, `api.typingUrl`, `api.userByIdUrl`, `api.currentUserGuildMemberUrl`, `api.currentMemberUrl`, `api.myGuildFromJson`, `api.userFromJson`, `api.myMemberFromJson`, `api.imageDataCheck`, `api.listMyGuilds`, `api.leaveGuild`, `api.createDm`, `api.sendTyping`, `api.getUser`, `api.getMyMember` and `api.modifyMyMember` hold the request and decode side.
- `src/api.js`: emoji, sticker, template and user helpers; `src/ui.js`: the new folds, clear and listeners; `src/ui-shell.js`: the new markup.
- `tests/round136.test.js` and `tools/round136-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.78.0.md`; renders `docs/renders/panel-round136-*`.
- Version 1.78.0.

## 1.77.0 - 2026-12-23

- **Server settings**: the API box has a `SERVER` fold in token mode with `load server`, `load preview`, `load vanity`, `save server` and `apply incidents`. `load server` sends `GET /guilds/{guild.id}?with_counts=true` and shows the name, ID, owner, member and online counts, verification level, boost tier, features, description and incident locks. The edit form fills from the reply and `save server` sends `PATCH /guilds/{guild.id}` with the name (2 to 100 chars), description (max 120), verification level (0 to 4), default notifications (0 or 1), content filter (0 to 2), AFK timeout (60, 300, 900, 1800 or 3600), AFK, system, rules, public updates and safety alerts channel IDs (empty or `none` clears) and the boost bar switch, with the reason in `X-Audit-Log-Reason`. `load preview` reads `GET /guilds/{guild.id}/preview`; `load vanity` reads `GET /guilds/{guild.id}/vanity-url` and `copy` copies `https://discord.gg/<code>`. `apply incidents` sends `PUT /guilds/{guild.id}/incident-actions` with `invites_disabled_until` and `dms_disabled_until` from 0 to 1440 minutes (0 clears). `api.guildUrl`, `api.guildPreviewUrl`, `api.guildVanityUrl`, `api.guildIncidentActionsUrl`, `api.guildFromJson`, `api.getGuild`, `api.modifyGuild`, `api.getGuildPreview`, `api.getGuildVanityUrl` and `api.modifyGuildIncidentActions` hold the request and decode side.
- **Widget**: the API box has a `WIDGET` fold in token mode with `load widget`, `save widget`, `load widget json`, `copy image link` and `show image`. `load widget` reads `GET /guilds/{guild.id}/widget` and fills the `enabled` switch and `WIDGET CHANNEL ID`; `save widget` sends `PATCH` with `enabled` and `channel_id` (empty or `none` clears). `load widget json` reads `GET /guilds/{guild.id}/widget.json` without a token and shows the online count, voice channels, members and a `copy invite` button. `copy image link` copies `https://discord.com/api/guilds/{guild.id}/widget.png?style=<style>` for shield or banner1 to banner4; `show image` loads it in the fold. `api.guildWidgetUrl`, `api.guildWidgetJsonUrl`, `api.guildWidgetImageUrl`, `api.getGuildWidget`, `api.modifyGuildWidget` and `api.getGuildWidgetJson` hold the request side.
- **Onboarding**: the API box has an `ONBOARDING` fold in token mode with `load onboarding` and `save onboarding`. `load onboarding` reads `GET /guilds/{guild.id}/onboarding` and shows the switch, mode, default channels and prompts with options (roles, channels, emoji). `save onboarding` sends `PUT /guilds/{guild.id}/onboarding` with `enabled`, `mode` (0 default, 1 advanced), `default_channel_ids` and the loaded prompts unchanged. `api.guildOnboardingUrl`, `api.onboardingFromJson`, `api.getGuildOnboarding` and `api.modifyGuildOnboarding` hold the request side.
- **Integrations**: the API box has an `INTEGRATIONS` fold in token mode with `load integrations`. Rows show the name, type, on or off, account, syncing and subscriber count, with `copy` and a two-step `delete` that sends `DELETE /guilds/{guild.id}/integrations/{integration.id}` with the reason in `X-Audit-Log-Reason`. `api.guildIntegrationsUrl`, `api.guildIntegrationUrl`, `api.integrationFromJson`, `api.listGuildIntegrations` and `api.deleteGuildIntegration` hold the request side.
- **Stage**: the API box has a `STAGE` fold in token mode with `get stage`, `start stage`, `update stage` and `end stage`. `get stage` reads `GET /stage-instances/{channel.id}`; `start stage` sends `POST /stage-instances` with `channel_id`, `topic` (1 to 120 chars), `privacy_level` (guild only or public), `send_start_notification` and an optional event ID; `update stage` sends `PATCH` with the topic and privacy; `end stage` needs a second press and sends `DELETE`. `api.stageInstancesUrl`, `api.stageInstanceUrl`, `api.stageInstanceFromJson`, `api.getStageInstance`, `api.createStageInstance`, `api.modifyStageInstance` and `api.deleteStageInstance` hold the request side.
- **Voice**: the API box has a `VOICE` fold in token mode with `load regions`, `set status` and `clear status`. `load regions` reads `GET /guilds/{guild.id}/regions` and shows each region with `best`, `deprecated` or `custom` and a `copy` button. `set status` sends `PUT /channels/{channel.id}/voice-status` with `status` (max 500 chars); `clear status` sends `null`. `api.guildVoiceRegionsUrl`, `api.voiceRegionFromJson`, `api.listGuildVoiceRegions`, `api.voiceStatusUrl` and `api.setVoiceChannelStatus` hold the request side.
- **Role edit**: the `ROLES` fold has an `edit role` block with `ROLE ID`, `ROLE NAME`, `COLOR`, `PERMISSIONS` (permission names or a number), `hoist` and `mentionable` switches, `load role` and `save role`. Each role row has an `edit` button that loads the role. `save role` sends `PATCH /guilds/{guild.id}/roles/{role.id}` with the name, color, hoist, mentionable and permissions. `api.getGuildRole`, `api.modifyGuildRole` and `api.parsePermissionBits` hold the request side.
- **Member edit**: the `MODERATION` fold has an `edit member` block with `USER ID`, `NICK`, `VOICE CHANNEL ID` (empty keeps, `none` disconnects), `REASON`, `mute` and `deaf` switches, `load member` and `save member`. `load member` reads `GET /guilds/{guild.id}/members/{user.id}`; `save member` sends `PATCH` with the nick (empty clears), mute, deaf and voice channel. `api.guildMemberDetails` and `api.modifyGuildMember` hold the request side.
- **Channel overwrites**: the `PERMS` fold has a `channel overwrite` block with `CHANNEL ID`, `TARGET ID`, `TYPE` (role or member), `REASON`, `ALLOW` and `DENY` (permission names or numbers), `load overwrites`, `save overwrite` and a two-step `delete overwrite`. `load overwrites` reads `GET /channels/{channel.id}` and lists each overwrite with readable allow and deny names and an `edit` button. `save overwrite` sends `PUT /channels/{channel.id}/permissions/{overwrite.id}` with `allow`, `deny` and `type`; `delete overwrite` sends `DELETE`. `api.channelPermissionUrl`, `api.overwriteFromJson`, `api.listChannelOverwrites`, `api.setChannelOverwrite` and `api.deleteChannelOverwrite` hold the request side.
- **Channel move and follow**: the `CHANNEL EDIT` fold has a `move channel` block with `POSITION`, `CATEGORY ID` (empty keeps, `none` removes), a `lock permissions` switch and `move channel`, which sends `PATCH /guilds/{guild.id}/channels` with one entry. A `follow channel` block with `TARGET CHANNEL ID` sends `POST /channels/{channel.id}/followers`. `api.modifyGuildChannelPositions` and `api.followAnnouncementChannel` hold the request side.
- `src/api.js`: server, widget, onboarding, integration, stage, voice, role edit, member edit, overwrite and channel move helpers; `src/ui.js`: the new folds and blocks, clear and listeners; `src/ui-shell.js`: the new markup and the widget image style.
- `tests/round135.test.js` and `tools/round135-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.77.0.md`; renders `docs/renders/panel-round135-*`.
- Version 1.77.0.

## 1.76.0 - 2026-12-23

- **Auto mod**: the API box has an `AUTO MOD` fold in token mode with `load rules`. Rows show the name, ID, trigger, on or off, the actions and the trigger filters, with `copy`, `turn on` or `turn off`, and a two-step `delete`. `create rule` takes `RULE NAME`, `TRIGGER` (keyword, spam, keyword preset, mention spam, member profile), `ACTION` (block message, send alert, timeout, block interaction), `KEYWORDS`, `REGEX`, `ALLOW LIST`, `MENTION LIMIT`, `PRESET`, `ALERT CHANNEL ID`, `TIMEOUT MINUTES`, `CUSTOM MESSAGE`, `EXEMPT ROLE IDS`, `EXEMPT CHANNEL IDS` and an `enabled` switch. It sends `POST /guilds/{guild.id}/auto-moderation/rules`; `turn on` and `turn off` send `PATCH` with `enabled`; `delete` sends `DELETE`. A keyword or profile rule needs at least one keyword or regex; timeout works only with keyword or mention spam rules; an alert channel adds a send alert action. `api.guildAutoModRulesUrl`, `api.guildAutoModRuleUrl`, `api.autoModRuleFromJson`, `api.listAutoModRules`, `api.createAutoModRule`, `api.modifyAutoModRule` and `api.deleteAutoModRule` hold the request and decode side.
- **Channels**: the API box has a `CHANNELS` fold in token mode. `create channel` takes `CHANNEL NAME`, `TYPE` (text, voice, category, announcement, stage, forum), `TOPIC`, `CATEGORY ID`, `SLOWMODE (S)`, an `age-restricted` switch and `USER LIMIT`, sends `POST /guilds/{guild.id}/channels` and shows the new channel with a `copy` button for its ID. `delete channel` takes `CHANNEL ID` (empty means the target channel) and `REASON`, needs a second press inside 4 seconds and sends `DELETE /channels/{channel.id}`. `api.createGuildChannel` and `api.deleteChannel` hold the request side.
- **Soundboard**: the API box has a `SOUNDBOARD` fold in token mode with `load sounds` and `default sounds`. Rows show the emoji, name, ID, volume, ready or unavailable and the creator, with `copy` and a two-step `delete`. `add sound` takes `SOUND NAME`, an mp3 or ogg file up to 512 KB, `VOLUME` (0 to 100 %) and `EMOJI`, reads the file as a data URI and sends `POST /guilds/{guild.id}/soundboard-sounds`. `default sounds` reads `GET /soundboard-default-sounds`. `api.guildSoundboardSoundsUrl`, `api.guildSoundboardSoundUrl`, `api.defaultSoundboardSoundsUrl`, `api.soundboardSoundFromJson`, `api.listGuildSoundboardSounds`, `api.listDefaultSoundboardSounds`, `api.createGuildSoundboardSound` and `api.deleteGuildSoundboardSound` hold the request side.
- **Welcome screen**: the API box has a `WELCOME` fold in token mode with `load welcome`. `DESCRIPTION` (max 140 chars), `CHANNELS` (one line per channel: channel ID, text and emoji, separated by |, up to 5), an `enabled` switch and `save welcome`. The GET reply has no `enabled` field, so the switch is sent only when the user flips it. `api.guildWelcomeScreenUrl`, `api.welcomeScreenFromJson`, `api.parseWelcomeChannelLines`, `api.welcomeChannelLines`, `api.getGuildWelcomeScreen` and `api.modifyGuildWelcomeScreen` hold the request and parse side.
- `src/api.js`: auto mod, channel create and delete, soundboard and welcome screen helpers; `src/ui.js`: auto mod, channels, soundboard and welcome folds, clear and listeners; `src/ui-shell.js`: auto mod, channels, soundboard and welcome markup.
- `tests/round134.test.js` and `tools/round134-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.76.0.md`; renders `docs/renders/panel-round134-*`.
- Version 1.76.0.

## 1.75.0 - 2026-12-23

- **Audit log**: the API box has an `AUDIT LOG` fold in token mode with `ACTION` (all or a common action), `USER ID` and `load audit log`. It sends `GET /guilds/{guild.id}/audit-logs?limit=25` with `action_type` and `user_id` when set. Rows show the action name, who did it, the target ID, the time from the entry snowflake, the reason and the change count, with a `copy` button for the target ID or the entry ID. `api.guildAuditLogUrl`, `api.listAuditLog`, `api.auditActionName`, `api.AUDIT_ACTIONS` and `api.snowflakeTime` hold the request and decode side.
- **Bulk ban**: the `MODERATION` fold has a `bulk ban` block with `USER IDS` (up to 200) and `DELETE MESSAGES (S)`. `bulk ban` needs a second press inside 4 seconds and sends `POST /guilds/{guild.id}/bulk-ban` with `user_ids` and `delete_message_seconds` when set. The note and notice say `Banned N users.` and add `Failed: M.` when some users failed. `api.guildBulkBanUrl` and `api.bulkBanMembers` hold the request side.
- **Prune inactive members**: the `MODERATION` fold has a `prune inactive members` block with `DAYS` (1 to 30), `INCLUDE ROLE IDS`, `count prune` and `run prune`. `count prune` sends `GET /guilds/{guild.id}/prune?days=N` and says `N members would be removed.` `run prune` needs a second press inside 4 seconds and sends `POST /guilds/{guild.id}/prune` with `days`, `compute_prune_count` and `include_roles` when set. `api.guildPruneUrl`, `api.countGuildPrune` and `api.beginGuildPrune` hold the request side.
- **Scheduled events**: the API box has an `EVENTS` fold in token mode. `load events` reads `GET /guilds/{guild.id}/scheduled-events?with_user_count=true`. Rows show the name, ID, type, status, start and end time, interested count, location or channel, with `copy`, `users`, `start`, `end`, `cancel` and `delete`. `create event` takes `EVENT NAME`, `DESCRIPTION`, `START TIME`, `END TIME`, `TYPE` (voice, stage, external), `CHANNEL ID` and `LOCATION` and sends `POST /guilds/{guild.id}/scheduled-events`. `start`, `end` and `cancel` send `PATCH` with status 2, 3 or 4; `end`, `cancel` and `delete` need a second press. `users` reads `GET /guilds/{guild.id}/scheduled-events/{event.id}/users?limit=100&with_member=true`. `api.guildScheduledEventsUrl`, `api.guildScheduledEventUrl`, `api.guildScheduledEventUsersUrl`, `api.scheduledEventFromJson`, `api.listGuildScheduledEvents`, `api.createGuildScheduledEvent`, `api.modifyGuildScheduledEventStatus`, `api.deleteGuildScheduledEvent` and `api.listGuildScheduledEventUsers` hold the request side.
- `src/api.js`: audit log, bulk ban, prune and scheduled event helpers; `src/ui.js`: audit log fold, bulk ban and prune blocks, events fold, clear and listeners; `src/ui-shell.js`: audit log, events, bulk ban and prune markup.
- `tests/round133.test.js` and `tools/round133-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.75.0.md`; renders `docs/renders/panel-round133-*`.
- Version 1.75.0.

## 1.74.0 - 2026-12-23

- **Moderation**: the API box has a `MODERATION` fold in token mode with `USER ID`, `ACTION` (timeout, remove timeout, kick, ban, unban), `TIMEOUT MINUTES`, `DELETE MESSAGES (S)`, `REASON`, `run action` and `load bans`. Timeout sends `PATCH /guilds/{guild.id}/members/{user.id}` with `communication_disabled_until`; remove timeout sends `null`. Kick sends `DELETE /guilds/{guild.id}/members/{user.id}`. Ban sends `PUT /guilds/{guild.id}/bans/{user.id}` with `delete_message_seconds` when set. Unban sends `DELETE /guilds/{guild.id}/bans/{user.id}`. Kick, ban and unban need a second press inside 4 seconds. `load bans` reads `GET /guilds/{guild.id}/bans?limit=25` and shows rows with `@name`, `ID <id>`, the reason and a two-step `unban` button. The reason goes in `X-Audit-Log-Reason`. `api.guildBansUrl`, `api.guildBanUrl`, `api.listGuildBans`, `api.banMember`, `api.unbanMember`, `api.kickMember` and `api.timeoutMember` hold the request side.
- **Role management**: the `ROLES` fold has a `create role` block with `ROLE NAME`, `COLOR`, `hoist` and `mentionable` switches. It sends `POST /guilds/{guild.id}/roles` and adds the new role to the list. Each role row that is not `@everyone` or managed has a `delete` button that needs a second press inside 4 seconds and sends `DELETE /guilds/{guild.id}/roles/{role.id}`. A `member roles` block with `USER ID` and `ROLE ID` feeds `add role` (`PUT /guilds/{guild.id}/members/{user.id}/roles/{role.id}`) and `remove role` (`DELETE` on the same route). `api.guildRoleUrl`, `api.guildMemberRoleUrl`, `api.parseRoleColor`, `api.createGuildRole`, `api.deleteGuildRole`, `api.addMemberRole` and `api.removeMemberRole` hold the request side.
- **Invite upgrades**: the `INVITE` fold has `ROLE IDS` and `TARGET USER IDS` fields. `create invite` adds `role_ids` and `target_user_ids` to the body when set. A `check invite` block takes a code or link and reads `GET /invites/{code}?with_counts=true`; the row shows the server, channel, inviter, member count, online count, expiry and roles, with a `copy` button. It works without a token. `api.inviteCodeFromInput`, `api.parseIdList`, `api.inviteInfoUrl` and `api.inviteInfo` hold the request side.
- **Search filters**: the `SEARCH` fold adds a `MENTION @EVERYONE` select, an `include NSFW` switch, `LINK HOST` and `FILE NAME`. `search messages` adds `mention_everyone`, `include_nsfw`, `link_hostname` and `attachment_filename` to the query; `more results` reuses them. The hint adds `· @everyone`, `· no @everyone`, `· nsfw`, `· host <host>` and `· file <file>`.
- `src/api.js`: ban, kick, timeout and role helpers, invite info and create invite options, search filter params; `src/ui.js`: moderation fold, role create and delete, member roles, invite options and check, search fields, clear and listeners; `src/ui-shell.js`: moderation fold, role management, invite check and search filter markup.
- `tests/round132.test.js` and `tools/round132-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.74.0.md`; renders `docs/renders/panel-round132-*`.
- Version 1.74.0.

## 1.73.0 - 2026-12-23

- **Channel edit**: the API box has a `CHANNEL EDIT` fold in token mode with `CHANNEL NAME`, `TOPIC`, `SLOWMODE (S)`, an `age-restricted` switch, `load channel` and `save channel`. `load channel` sends `GET /channels/{id}` and fills the current values, keeping the full 1024-char topic. `save channel` sends `PATCH /channels/{id}` with only the changed fields and says `Nothing changed.` when there is nothing to send. The note says `Editing #<name>.` or `Saved #<name>.` and the log says `updated channel #<name> (<id>)`. Needs Manage Channels. `api.getChannel` and `api.editChannel` hold the request side.
- **Role member counts**: the ROLES fold has a `load counts` button. It sends `GET /guilds/{guild.id}/roles/member-counts` and adds `· N members` to each role row. The note says `N role counts loaded.` or `No role counts found.` `api.guildRoleMemberCountsUrl` and `api.guildRoleMemberCounts` hold the request side.
- **Permission checks**: the API box has a `PERMS` fold in token mode with `TARGET` (member or role), `SCOPE` (this channel or whole server), `USER OR ROLE ID`, a `skip implicit masking` switch and `check perms`. It uses the four new permission endpoints: `GET /guilds/{guild.id}/permissions/member/{user.id}`, `GET /guilds/{guild.id}/permissions/role/{role.id}`, `GET /channels/{channel.id}/permissions/member/{user.id}` and `GET /channels/{channel.id}/permissions/role/{role.id}`. Channel checks add `implicit=false` when the switch is on. Rows show readable names such as `View Channel` and `Send Messages` plus the raw bitfield. `api.checkPermissions` and `api.permissionNames` hold the request and decode side.
- **Member lookup by ID**: the MEMBERS fold has a `find by id` block with `USER ID` and `find by id`. It sends `GET /guilds/{guild.id}/members/{user.id}` and shows the same member row with `copy` and `mention`. `api.guildMemberUrl` and `api.guildMember` hold the request side.
- `src/api.js`: member lookup, role counts, permission URLs and bitfield decode, channel read and edit; `src/ui.js`: channel edit fold, role counts, perms fold, member lookup, clear and listeners; `src/ui-shell.js`: channel edit, perms, role counts and member lookup markup.
- `tests/round131.test.js` and `tools/round131-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.73.0.md`; renders `docs/renders/panel-round131-*`.
- Version 1.73.0.

## 1.72.0 - 2026-12-23

- **Server roles**: the API box has a `ROLES` fold in token mode with `load roles`. `load roles` sends `GET /guilds/{guild.id}/roles` and shows rows with `@name`, `ID <id>` (with `· color #rrggbb`, `· managed`, `· everyone`) and `position N` (`· mentionable`). `copy` copies the role ID; `mention` inserts `<@&id>` into the message box at the cursor. The note says `N roles loaded.` or `No roles found.` `api.guildRolesUrl` and `api.guildRoles` hold the request side.
- **Private archived threads**: the THREADS fold has a `load private archived` button. It sends `GET /channels/{id}/users/@me/threads/archived/private?limit=25` and shows rows with `#name`, `ID <id> · archived <date>`, `N messages` (`· locked`) and `· private`, with `use` and `unarchive`. `unarchive` sends `PATCH /channels/{id}` with `{ archived: false }` and removes the row from the private list. `api.privateArchivedThreadsUrl` and `api.guildPrivateArchivedThreads` hold the request side.
- **Search filters**: the SEARCH fold has a `PINNED` select (any, pinned, not pinned), `MENTION USER ID` and `MENTION ROLE ID`. `search messages` adds `pinned`, `mentions` and `mentions_role_id` to the query when set; `more results` reuses them. The hint adds `· pinned`, `· not pinned`, `· mentions <id>` and `· role <id>`. Bad IDs stop before any request.
- `src/api.js`: role list, private archived threads and search filter params; `src/ui.js`: roles fold, private archived rows, unarchive from the private list, search filter fields, clear and listeners; `src/ui-shell.js`: roles fold, private archived row and search filter markup.
- `tests/round130.test.js` and `tools/round130-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.72.0.md`; renders `docs/renders/panel-round130-*`.
- Version 1.72.0.

## 1.71.0 - 2026-12-23

- **Server member search**: the API box has a `MEMBERS` fold in token mode with `MEMBER NAME` and `search members`. `search members` sends `GET /guilds/{guild.id}/members/search?query=...&limit=25` and shows rows with `@name`, `ID <id>` (with `· @username` and `· bot` when present) and `joined <date>`. `copy` copies the user ID; `mention` inserts `<@id>` into the message box at the cursor. The note says `N members loaded.` or `No members found.` `api.guildMembersSearchUrl` and `api.searchGuildMembers` hold the request side.
- **Edit a thread**: the THREADS fold has an `edit thread` block with `THREAD NAME`, `ARCHIVE AFTER`, `SLOWMODE (S)`, a `locked` switch, `load thread` and `save thread`. `load thread` reads `GET /channels/{id}` and fills the current values; a normal channel says `This channel is not a thread.` `save thread` sends `PATCH /channels/{id}` with only the changed fields and says `Nothing changed.` when there is nothing to send. `api.editThread` holds the request side and `api.channelInfo` now returns a `thread` object with `archived`, `locked`, `autoArchive` and `archiveTimestamp`.
- **Thread members**: the THREADS fold has a `thread members` block with `USER ID`, `load members` and `add member`. `load members` reads `GET /channels/{id}/thread-members?with_member=true&limit=100` and shows rows with `@name`, `ID <id>` and `joined <date>`. `add member` sends `PUT /channels/{id}/thread-members/{user}`. Each row has a `remove` button that needs a second press inside 4 seconds and sends `DELETE /channels/{id}/thread-members/{user}`. `api.threadMembersUrl`, `api.threadMemberUrl`, `api.listThreadMembers`, `api.addThreadMember` and `api.removeThreadMember` hold the request side.
- `src/api.js`: member search, thread edit and thread member helpers, thread metadata in `channelInfo`; `src/ui.js`: members fold, thread edit block, thread member block, clear and listeners; `src/ui-shell.js`: members fold, thread edit and thread member markup.
- `tests/round129.test.js` and `tools/round129-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.71.0.md`; renders `docs/renders/panel-round129-*`.
- Version 1.71.0.

## 1.70.0 - 2026-12-23

- **Message search**: the API box has a `SEARCH` fold in token mode with `SEARCH TEXT`, optional `AUTHOR ID`, `HAS` (file, image, link, embed, poll, sticker), `SORT` (newest, oldest, relevance) and a `whole server` switch. `search messages` sends `GET /guilds/{guild.id}/messages/search` with `content`, `limit=25`, `offset=0` and the chosen filters; `whole server` leaves out `channel_id`. Rows show `@author · #channel`, the text, `ID <id> · time`, an `edit` button for results in the target channel and a `copy` button for the message ID. `more results` adds the next 25 rows without duplicates. A 202 indexing reply says `Search index is not ready. Try again in N s.` `api.guildSearchUrl` and `api.searchGuildMessages` hold the request side.
- **Archived threads and archive/unarchive**: active thread rows have an `archive` button that sends `PATCH /channels/{id}` with `{ archived: true }`. The THREADS fold has `load archived` to read `GET /channels/{id}/threads/archived/public?limit=25` and shows rows with `use` and `unarchive`; `unarchive` sends `PATCH /channels/{id}` with `{ archived: false }`. `api.archivedThreadsUrl`, `api.modifyChannelUrl`, `api.guildArchivedThreads` and `api.setThreadArchived` hold the request side.
- **Channel webhooks**: the API box has a `WEBHOOKS` fold in token mode. `create webhook` sends `POST /channels/{id}/webhooks` with `{ name }` and checks the name rules; `load webhooks` reads `GET /channels/{id}/webhooks`; `use` fills the hidden webhook URL field and turns on webhook mode without logging the URL or token; `delete` needs a second press inside 4 seconds and sends `DELETE /webhooks/{id}`. Deleting the saved webhook clears the saved URL. Code 10015 says `Webhook was already gone.` `api.channelWebhooksUrl`, `api.webhookUrl`, `api.listWebhooks`, `api.createWebhook` and `api.deleteWebhook` hold the request side.
- `src/api.js`: search, archived thread, modify channel and webhook helpers; `src/ui.js`: search fold, archived thread rows, archive and unarchive, webhook manager, clear and listeners; `src/ui-shell.js`: search, webhooks and archived thread markup.
- `tests/round128.test.js` and `tools/round128-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.70.0.md`; renders `docs/renders/panel-round128-*`.
- Version 1.70.0.

## 1.69.0 - 2026-12-23

- **Reaction tools**: the API box has a `REACTIONS` fold in token mode. `MESSAGE ID` and `EMOJI` (one emoji or `name:id`) feed four buttons plus six quick emoji chips. `add reaction` sends `PUT /channels/{id}/messages/{message}/reactions/{emoji}/@me`, `remove mine` sends the same route with `DELETE`, `clear emoji` sends `DELETE .../reactions/{emoji}` and `clear all` sends `DELETE .../reactions`. The two clear buttons need a second press inside 4 seconds and need Manage Messages. `load users` reads `GET .../reactions/{emoji}?limit=25` and shows one row per user with a two-step `remove` button that sends `DELETE .../reactions/{emoji}/{user}`. Bad IDs and an empty emoji stop before any request. `api.reactionsUrl`, `api.reactionEmojiUrl`, `api.reactionUsersUrl`, `api.userReactionUrl`, `api.removeReaction`, `api.clearReactionEmoji`, `api.clearReactions`, `api.removeUserReaction` and `api.listReactionUsers` hold the request side.
- **Older messages**: RECENT MESSAGES has a `load older` button. It sends `GET /channels/{id}/messages?limit=10&before=<oldest id>` and appends the older rows without duplicates. The note says `N messages loaded · older added.` or `N messages loaded · no older messages.`
- **Pick all**: the bulk delete row has a `pick all` button that ticks every row up to 100 and turns into `unpick all`. `delete picked` keeps its second press guard and its 100 message cap.
- `src/api.js`: reaction URL helpers, `removeReaction`, `clearReactionEmoji`, `clearReactions`, `removeUserReaction`, `listReactionUsers`; `src/ui.js`: reaction fold logic, quick chips, two-step clears, user list and remove, `loadOlder`, `pickAllRecent` and clear; `src/ui-shell.js`: reaction fold, load older and pick all buttons, pressed chip CSS.
- `tests/round127.test.js` and `tools/round127-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.69.0.md`; renders `docs/renders/panel-round127-*`.
- Version 1.69.0.

## 1.68.0 - 2026-12-23

- **Bulk delete recent messages**: each row in RECENT MESSAGES has a checkbox. The row under the list says `Pick 2 or more messages.` or `N messages picked`. `delete picked` says `Pick at least 2 messages to delete.` with fewer than 2 picks. The first press turns it into `sure?` for 4 seconds; the second sends `POST /channels/{channel.id}/messages/bulk-delete` with `{ messages: [...] }` and removes the rows on success. The notice says `Deleted N messages.` and the log says `#<channel> · deleted N messages`. A 400 shows the real reason from Discord. `api.bulkDeleteUrl` and `api.bulkDelete` hold the request side.
- **Channel invites**: the API box has an `INVITE` fold in token mode. `MAX AGE` (1 hour, 1 day, 7 days, never), `MAX USES` (0 to 100), `temporary` and `unique` feed `create invite`, which sends `POST /channels/{channel.id}/invites`. The result row shows `discord.gg/<code>`, the age and uses line and a `copy` button. `load invites` reads `GET /channels/{channel.id}/invites` and shows rows with `copy` and `revoke`. `revoke` needs a second press inside 4 seconds and sends `DELETE /invites/{code}`. A missing invite says `Invite was already gone.` `clear saved` resets the tool and its options. `api.channelInvitesUrl`, `api.inviteUrl`, `api.createInvite`, `api.listInvites` and `api.deleteInvite` hold the request side.
- `src/api.js`: `channelInvitesUrl`, `inviteUrl`, `createInvite`, `listInvites`, `deleteInvite`, `bulkDeleteUrl`, `bulkDelete`; `src/ui.js`: recent checkboxes, bulk delete loop, invite form, result, list, copy, revoke and clear; `src/ui-shell.js`: invite fold, invite CSS, bulk row and CSS.
- `tests/round126.test.js` and `tools/round126-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.68.0.md`; renders `docs/renders/panel-round126-*`.
- Version 1.68.0.

## 1.67.0 - 2026-12-23

- **Server emoji picker**: COMPOSE has an `EMOJIS` fold in token mode. `load emojis` reads the channel to find its server, then calls `GET /guilds/{guild.id}/emojis` with the saved token. Each emoji shows as a chip `:name:`; unavailable emojis are skipped. Click a chip to insert `<:name:id>` or `<a:name:id>` into the message box at the cursor and the notice says `Emoji :<name>: added.` The hint says `optional · add a server emoji`, then `N emojis · click to add`. The note says `N emojis loaded.`, `This server has no emojis.` or `Add a token in token mode to load emojis.` `api.guildEmojisUrl` and `api.guildEmojis` hold the request side.
- **Load message for edit**: EDIT A MESSAGE has a `load message` button in token mode. It calls `GET /channels/{channel.id}/messages/{message.id}` and fills `NEW TEXT` with the raw message text. The hint reads `edits message <id> · N chars`, the notice says `Loaded message <id> from @<author>.` and the log says `loaded message <id> from @<author>`. Bad IDs, a gone message and an empty message stop with short notes. The button hides in webhook mode. `api.getMessageUrl` and `api.getMessage` hold the request side.
- **Thread extras**: with `MESSAGE ID` empty, type `THREAD NAME` and pick `ARCHIVE AFTER`; the hint says `starts an empty thread`. `start empty thread` sends `POST /channels/{channel.id}/threads` with `{ name, type: 11 }` and the picked archive time, then makes the new thread the target. Joined rows show a `leave` button that sends `DELETE /channels/{id}/thread-members/@me` and turns the row back into `join`. `api.startThread` and `api.leaveThread` hold the request side.
- **Narrow layout fix**: `.pin-list` gets `min-width: 0`, and `.embed-actions` and `.tag-row` wrap at 390 px.
- `src/api.js`: `guildEmojisUrl`, `guildEmojis`, `getMessageUrl`, `getMessage`, `startThread`, `leaveThread`; `src/ui.js`: emoji picker, load message, empty thread, leave thread and clear; `src/ui-shell.js`: emoji fold, load message button, thread buttons and CSS.
- `tests/round125.test.js` and `tools/round125-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.67.0.md`; renders `docs/renders/panel-round125-*`.
- Version 1.67.0.

## 1.66.0 - 2026-12-23

- **Thread from message**: the API box has a `THREADS` fold in token mode. Fill `MESSAGE ID` (15 to 22 digits), `THREAD NAME` (1 to 100 chars) and pick `ARCHIVE AFTER`, then press `start thread`. It sends `POST /channels/{id}/messages/{messageId}/threads` with `{ name }` and, when picked, `auto_archive_duration` (60, 1440, 4320 or 10080). On success the new thread becomes the target channel, the fields clear, the notice says `Started thread #<name>. It is the target channel.` and the log says `started thread <id> · <name>`. Bad input stops before any request. A forum or media channel says `Thread from message works in a text or announcement channel.` `api.threadFromMessageUrl` and `api.startThreadFromMessage` hold the request side.
- **Active threads and join**: `load threads` reads the target channel to find its server, then calls `GET /guilds/{guildId}/threads/active` with the saved token. Rows show `#name`, `ID <id> · in <parentId>`, `N messages` and `joined` when the member list names the thread. `use` sets a thread as the target channel. `join` sends `PUT /channels/{id}/thread-members/@me` and turns into a disabled `joined` label. The note says `N threads loaded.`, `No active threads.` or `Add a token in token mode to load threads.` Changing the target is blocked while a run is active. `api.activeThreadsUrl`, `api.guildActiveThreads`, `api.joinThreadUrl` and `api.joinThread` hold the request side.
- `src/api.js`: `threadFromMessageUrl`, `startThreadFromMessage`, `activeThreadsUrl`, `guildActiveThreads`, `joinThreadUrl`, `joinThread`; `src/ui.js`: threads fold hint, rows, use and join, start thread, listeners and clear; `src/ui-shell.js`: threads fold, fields and CSS.
- `tests/round124.test.js` and `tools/round124-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.66.0.md`; renders `docs/renders/panel-round124-*`.
- Version 1.66.0.

## 1.65.0 - 2026-12-23

- **Server sticker picker**: the STICKERS field has a `load stickers` button and note. It reads the channel to find its server, then calls `GET /guilds/{id}/stickers` with the saved token. Stickers show as chips; click a chip to add or remove its ID, up to 3. A fourth click says `Use up to 3 sticker IDs.` The note says `N stickers loaded · M picked`. A direct message says `This channel is not in a server.` An empty server says `This server has no stickers.` `api.guildStickersUrl` and `api.guildStickers` hold the request side.
- **Recent messages picker**: the API box has a `RECENT MESSAGES` fold in token mode. `load recent` calls `GET /channels/{id}/messages?limit=10` and shows rows with author, short text, ID, time and `edit`, `reply` and `delete` buttons. `edit` fills the edit message ID and opens the edit fold. `reply` fills the reply field in TIMING. `delete` needs two presses inside 4 seconds; the first press shows `sure?`, the second sends `DELETE /channels/{id}/messages/{id}` and removes the row. `api.messagesUrl` and `api.listMessages` hold the request side.
- `src/api.js`: `messagesUrl`, `listMessages`, `guildStickersUrl`, `guildStickers`; `src/ui.js`: sticker chips, recent list, edit/reply fill, two-step delete, listeners and clear; `src/ui-shell.js`: sticker row and chips, recent fold and CSS.
- `tests/round123.test.js` and `tools/round123-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.65.0.md`; renders `docs/renders/panel-round123-*`.
- Version 1.65.0.

## 1.64.0 - 2026-12-23

- **Pins manager**: the API box has a `PINS` fold in token mode. Fill `MESSAGE ID` and press `pin message` or `unpin message` to hit the current `PUT` or `DELETE /channels/{id}/messages/pins/{message}` route. `load pins` reads `GET /channels/{id}/messages/pins` and shows each pin with author, text, ID, pinned date and an `unpin` button. The note says `Load the pins with a saved token.`, then `N pins loaded.` or `No pins in this channel.` Bad IDs stop before any request. The pin field stays in memory only and `clear saved` resets the list and note. `api.pinsUrl`, `api.listPins` and `api.unpinMessage` hold the request side.
- **Webhook edit message**: the `EDIT A MESSAGE` fold now works in webhook mode with `PATCH /webhooks/{id}/{token}/messages/{message}`. A new `THREAD ID` field shows only in webhook mode, and the hint says `edits webhook message <id> · N chars`. `no pings` adds `allowed_mentions: { parse: [] }`. Bad input stops before any request. `api.editWebhookMessage` holds the request side and maps webhook errors to short text.
- **Use last sent**: the edit fold has a `use last sent` button that fills `MESSAGE ID` from the last sent message in the current mode. Before any send the notice says `Send a message first.`
- `src/api.js`: `pinsUrl`, `listPins`, `unpinMessage`, `editWebhookMessage`, shared pin request helper; `src/ui.js`: pins fold, webhook edit branch, `use last sent`, listeners and clear; `src/ui-shell.js`: pins fold, thread ID field, button and CSS.
- `tests/round122.test.js` and `tools/round122-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.64.0.md`; renders `docs/renders/panel-round122-*`.
- Version 1.64.0.

## 1.63.0 - 2026-12-23

- **Pin after send**: TIMING has a `pin message` switch. After each live token send the panel calls `PUT /channels/{id}/messages/pins/{message}` with the sent message ID. It needs the Pin Messages permission; the old route is deprecated and not used. A pin failure only logs a warning and the send still counts. The preflight says `pins each message`, the receipt adds `Pinned: N message(s)` and the note adds `· pinned N`. Webhook mode blocks it with `Pin needs token mode.` The new error text covers the 50 pin cap and system messages. `api.pinUrl` and `api.pinMessage` hold the request side.
- **Edit message**: the API box has an `EDIT A MESSAGE` fold in token mode. `MESSAGE ID` is 15 to 22 digits and `NEW TEXT` is up to 2000 chars. `edit message` sends `PATCH /channels/{id}/messages/{id}` and adds `allowed_mentions: { parse: [] }` when `no pings` is on. Bad input stops before any request. The edit fields stay in memory only. `api.editBody` and `api.editMessage` hold the request side.
- **is_spoiler metadata**: spoiler files now send `is_spoiler: true` in the `attachments` array of `payload_json`, next to the `SPOILER_` upload name prefix. Alt text alone sends only `description`; a spoiler without alt text sends `filename` and `is_spoiler`.
- `src/core.js`: `pinMessage` config, preflight note and receipt line; `src/api.js`: `pinUrl`, `pinMessage`, `editMessageUrl`, `editBody`, `editMessage`, `is_spoiler` metadata and pin error text; `src/ui.js`: pin switch, edit fold, hints, checks, run loop and receipt; `src/ui-shell.js`: edit fold and pin switch.
- `tests/round121.test.js` and `tools/round121-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.63.0.md`; renders `docs/renders/panel-round121-*`.
- Version 1.63.0.

## 1.62.0 - 2026-12-23

- **Shared client theme**: COMPOSE has a `THEME` fold under `BUTTONS`. `COLORS` takes 1 to 5 hex colors, comma or space separated, with or without a leading `#`. `ANGLE` is 0 to 360, `BASE MIX` is 0 to 100 and `BASE THEME` is dark, light, darker or midnight. The fold shows a gradient preview and a hint like `theme on · 2 colors · angle 0° · mix 58 · dark`. Empty colors mean no theme and `clear theme` empties every field. `core.parseThemeColors` and `core.sharedThemeFromConfig` check the form side; `api.cleanSharedTheme` checks the request side. Token sends carry `shared_client_theme`. Webhook mode blocks themes with `Themes need token mode.` Forum starters block themes with `Themes are not supported in forum starters.` The preflight adds `shares a theme with N colors` or `theme: <error>`. The receipt adds `Theme: N colors` and the note adds `· theme`.
- **Message forward**: the API box has a `FORWARD A MESSAGE` fold in token mode. `MESSAGE ID` is 15 to 22 digits and `FROM CHANNEL ID` is optional; empty means the target channel. `forward message` sends one request with only `message_reference: { type: 1, message_id, channel_id }`. The fold hint names the message and source channel, or the first bad field. The log says `#general · forwarded message <id> · <new id>`. `api.forwardBody` and `api.forwardMessage` hold the request side.
- **Webhook tag picker**: the webhook box has a `load tags` button under `TAG IDS`. It reads the webhook channel with the saved token and shows the forum tags as chips. Click a chip to add or remove its ID, up to 5. Without a saved token the note says `Add a token in token mode to load tags.` A webhook outside a forum or media channel says so.
- `src/core.js`: theme limits, `parseThemeColors`, `sharedThemeFromConfig`, preflight notes and receipt line; `src/api.js`: `cleanSharedTheme`, `shared_client_theme` in `buildBody`, webhook and forum theme guards, `forwardBody`, `forwardMessage`; `src/boot.js`: passes `theme`; `src/ui.js`: theme fold, forward tool, webhook tag picker, checks, run loop and preflight; `src/ui-shell.js`: theme fold, forward box, tag picker and CSS.
- `tests/round120.test.js` and `tools/round120-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.62.0.md`; renders `docs/renders/panel-round120-*`.
- Version 1.62.0.

## 1.61.0 - 2026-12-23

- **Attachment spoilers**: each row in the `ATTACHMENTS` list has a `spoiler` checkbox. When it is on, the upload name gets the `SPOILER_` prefix once. The prefix works in API v9 and in token, webhook and forum sends. The attachment hint adds `N spoiler(s)` and the preflight adds `marks N file(s) as spoiler`. The spoiler list is frozen at Start with the files.
- **Sticker IDs**: the `STICKERS` field sits under the attachments box. It takes up to 3 sticker IDs, comma or space separated. `core.parseStickerIds` splits the list and `core.stickerIdsFromConfig` checks it: `Use up to 3 sticker IDs.` and `Sticker IDs must be 15 to 22 digits.` `api.cleanStickerIds` checks the request side. Token sends and forum thread starters carry `sticker_ids`. Webhook mode blocks stickers with `Stickers need token mode.` The preflight adds `sends N sticker(s)` or `stickers: <error>`. The receipt adds `Stickers: N sticker(s)`.
- **Markdown format bar**: a small toolbar sits above the message box with buttons for bold, italic, inline code, spoiler, quote and link. Each button wraps the selected text or drops a placeholder that stays selected. Quote prefixes each selected line with `> `. Link wraps the text as `[text](https://)` and selects the URL. Ctrl+B and Ctrl+I run bold and italic. The edit fires an input event so the queue board, the saved draft and the preflight update at once.
- `src/core.js`: `stickerIds` config, `parseStickerIds`, `stickerIdsFromConfig`, preflight notes and receipt line; `src/api.js`: `STICKERS_MAX`, `uploadName`, `cleanStickerIds`, `sticker_ids` in `buildBody` and `createForumThread`, `SPOILER_` names in `buildUploadRequest`, `sendWebhook` and `createForumThread`, webhook sticker guard; `src/boot.js`: passes `stickerIds` and `fileSpoilers`; `src/ui.js`: spoiler checkbox, sticker field, format bar, checks, run loop and preflight; `src/ui-shell.js`: format bar, sticker field, spoiler CSS.
- `tests/round119.test.js` and `tools/round119-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.61.0.md`; renders `docs/renders/panel-round119-*`.
- Version 1.61.0.

## 1.60.0 - 2026-12-23

- **Attachment alt text**: each row in the `ATTACHMENTS` list has an `alt text` input under the file name (max 1024 chars). Files stay in memory only. `api.checkFileAlts` checks the length and names the file: `Alt text for pic.png is over 1024 characters.` `api.attachmentMeta` adds `attachments: [{ id, filename, description }]` to `payload_json` only when at least one file has alt text. Token multipart sends, webhook multipart sends and forum thread starters carry the array. The preflight adds `N alt text(s)`.
- **Link buttons**: the `BUTTONS` fold sits under `EMBED`. Each row has a label (max 80 chars) and an `http(s)` URL (max 512 chars), with `add button`, `clear buttons` and a `×` remove button. The list stops at 5. `core.normalizeLinkButtons` keeps up to 6 rows and one char past each limit. `core.linkButtonsFromConfig` checks the rows: `Use up to 5 buttons.`, `Button 1 needs a label.`, `Button 1 needs a URL.`, `Button 1 label is over 80 characters.`, `Button 1 URL is over 512 characters.` and `Button 1 URL must start with http:// or https://.` `api.cleanComponents` builds one action row of style 5 link buttons. Token sends, webhook sends, multipart `payload_json` and forum thread starters carry the components. Webhook sends add `with_components=true` to the query string. The fold hint reads `buttons on · N button(s)` or the error, and a small chip preview shows the labels. The preflight adds `adds N link button(s)` or `buttons: <error>`. The receipt adds `Buttons: N link button(s)`.
- `src/core.js`: link button limits, `normalizeLinkButtons`, `linkButtonsFromConfig`, preflight notes and receipt line; `src/api.js`: `ATTACHMENT_ALT_MAX`, `checkFileAlts`, `attachmentMeta`, `cleanComponents`, `with_components` in `webhookExecuteUrl`, components and attachments in `buildBody`, `buildUploadRequest`, `sendWebhook` and `createForumThread`; `src/boot.js`: passes `components` and `fileAlts`; `src/ui.js`: alt text inputs, button rows, preview, checks, run loop and preflight; `src/ui-shell.js`: buttons fold, preview chips and CSS.
- `tests/round118.test.js` and `tools/round118-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.60.0.md`; renders `docs/renders/panel-round118-*`.
- Version 1.60.0.

## 1.59.0 - 2026-12-23

- **Embed author link and icons**: the `EMBED` fold has `AUTHOR URL` and `AUTHOR ICON` fields under the author and footer row, and a `FOOTER ICON` field before the image and thumbnail row. `AUTHOR URL` must start with `http://` or `https://` and links the author name. `AUTHOR ICON` and `FOOTER ICON` take an `http(s)` URL or an `attachment://name` link to a file in the same message. An author URL or icon needs an author name first, and a footer icon needs footer text first. Start stops with a short notice: `Add an embed author name first.`, `Add an embed footer text first.`, `Embed author URL must start with http:// or https://.`, `Embed author icon must start with http://, https:// or attachment://.`, `Embed footer icon must start with http://, https:// or attachment://.`, `Embed author icon needs an attached file named X.` and `Embed footer icon needs an attached file named X.`
- **Preview and clear**: the preview footer shows the author icon and footer icon as small round images when the URL is `http(s)`. The fold hint adds `· icons` when an icon is on. `clear embed` empties the new fields too, and the fold opens by itself when a saved config has an author link or icon.
- `src/core.js`: `embedAuthorUrl`, `embedAuthorIcon` and `embedFooterIcon` config fields, checks and the `author` and `footer` objects in `embedFromConfig`; `src/api.js`: the same checks and objects in `cleanEmbed`; `src/ui.js`: form read and fill, preview icons, hint and clear; `src/ui-shell.js`: the three fields, the preview footer wrapper and CSS.
- `tests/round117.test.js` and `tools/round117-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.59.0.md`; renders `docs/renders/panel-round117-*`.
- Version 1.59.0.

## 1.58.0 - 2026-12-23

- **Embed fields**: the `EMBED` fold has a `FIELDS` list under the image row. Each row has a name (max 256 chars), a value (max 1024 chars), an `inline` switch and a `×` remove button. `add field` adds a row up to 25 and the hint reads `N of 25 fields`. Empty rows drop on save. A row with a name but no value, or a value but no name, stops Start with a short notice. The preview shows up to 3 field lines and `+N more`. `core.normalizeEmbedFields` keeps up to 26 rows and one char past each limit. `core.embedFromConfig` and `api.cleanEmbed` check the field count, each name and value, and the 6000 char total. The empty-embed error now reads `Add an embed title, description, footer, author, image or field.`
- **Embed time**: the `EMBED` fold has an `add time` switch. When it is on, the embed gets the run start time as an ISO8601 timestamp. The preview footer line adds `time on` and the fold hint adds `· time`. `api.cleanEmbed` checks the timestamp shape and rejects a bad value with `Embed timestamp is not valid.`
- **Webhook forum posts**: the webhook box has `THREAD NAME` (max 100 chars) and `TAG IDS` (comma or space separated, up to 5) fields under `AVATAR URL`. `api.sendWebhook` adds `thread_name` and `applied_tags` to the JSON body and to `payload_json` in a multipart send. Start blocks a bad setup before any request: `Use a thread ID in the URL or a thread name, not both.`, `Tag IDs need a thread name.`, `Use up to 5 tag IDs.` and `Tag IDs must be 15 to 22 digits.` The thread name and tags live in the webhook store with the URL and are frozen at Start. The preflight adds `starts a forum post: <name>` and `applies N tag(s)`.
- `src/core.js`: embed field limits, `normalizeEmbedFields`, `parseTagIds`, fields and time in `embedFromConfig`, preflight notes; `src/api.js`: `EMBED_FIELDS_MAX`, `EMBED_FIELD_NAME_MAX`, `EMBED_FIELD_VALUE_MAX`, fields and time in `cleanEmbed`, `thread_name` and `applied_tags` in `sendWebhook`; `src/boot.js`: passes `threadName` and `appliedTags`; `src/ui.js`: field rows, add and remove, time switch, preview lines, webhook thread fields, start checks, run loop and preflight; `src/ui-shell.js`: field list, time switch, preview fields, webhook thread fields and CSS.
- `tests/round116.test.js` and `tools/round116-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.58.0.md`; renders `docs/renders/panel-round116-*`.
- Version 1.58.0.

## 1.57.0 - 2026-12-23

- **Rich embeds**: COMPOSE has an `EMBED` fold under `POLL`. It has fields for `TITLE` (max 256 chars), `COLOR` (hex like `#63d69b`), `LINK` (http or https), `TEXT` (max 4096 chars), `AUTHOR` (max 256 chars), `FOOTER` (max 2048 chars), `IMAGE` and `THUMBNAIL` (http(s) or `attachment://name`). Empty fields mean no embed. A color alone is not enough: the card needs a title, text, footer, author or image. The fold opens by itself when the saved config has an embed, and `clear embed` empties every field.
- **Embed preview**: the fold shows a small card with a color bar, title, text (cut at 240 chars), author and footer line, and a thumbnail when the URL starts with http or https. The preview uses `textContent` only.
- **Core**: `core.parseEmbedColor` reads `#rgb` and `#rrggbb` and returns the integer color. `core.embedFromConfig` builds the embed object and checks the Discord limits: title 256, description 4096, footer 2048, author 256 and 6000 chars in total. It also checks the link, the media links and `attachment://name` against the attached files. Config keys: `embedTitle`, `embedUrl`, `embedDescription`, `embedColor`, `embedFooter`, `embedImage`, `embedThumbnail` and `embedAuthor`. The preflight adds `sends an embed` or `embed: <error>`. The receipt text adds `Embed: <title or 1>` and the note adds `· embed`.
- **API and send**: `api.cleanEmbed` checks the same limits and builds the embed object. `api.buildBody` adds `embeds: [embed]`. Token sends, multipart uploads, webhook JSON sends, webhook multipart sends and forum thread starters all carry the embed. `boot.send` passes `embed: api.embed || null` in token mode and webhook mode. A bad embed stops Start with a short notice before any request.
- **Run**: the run freezes the embed at Start with the rest of the config. The receipt names the embed title.
- `src/core.js`: embed limits, defaults, `normalizeBlock`, `parseEmbedColor`, `embedFromConfig`, preflight and receipt lines; `src/api.js`: `cleanEmbed`, embed limits, embed in `buildBody`, `sendWebhook` and `createForumThread`; `src/boot.js`: passes `embed`; `src/ui.js`: embed fields, preview, clear button, preflight, start, run loop, receipt and forum starter; `src/ui-shell.js`: embed fold, preview and CSS.
- `tests/round115.test.js` and `tools/round115-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.57.0.md`; renders `docs/renders/panel-round115-*`.
- Version 1.57.0.

## 1.56.0 - 2026-12-23

- **Webhook mode**: the API box has a `SEND WITH` switch with `TOKEN` and `WEBHOOK`. Webhook mode sends through a Discord webhook URL without a user token. `api.parseWebhookUrl` reads `discord.com`, `discordapp.com`, `ptb` and `canary` URLs, with an optional version and `thread_id`. `api.webhookBase`, `api.webhookExecuteUrl` and `api.webhookMessageUrl` build the URLs; execute adds `wait=true` to get the message ID. The webhook URL is a secret and lives in the userscript storage (`ds.webhook.v1` via `GM_setValue`), with localStorage as fallback. It never goes in `ds.api.v1`, the config, the log, the receipt or the doctor.
- **Check webhook**: `api.webhookInfo` calls `GET /webhooks/{id}/{token}` with no auth header and returns the webhook name, channel ID, guild ID and type. `Check webhook` shows `Webhook "name" · channel 123 · ready`. Bad token, missing access, missing webhook and rate limits each get a short line. The readiness steps read `webhook` and `ready`, and the setup hint asks for a webhook URL.
- **Webhook send**: `api.sendWebhook` posts `content`, optional `username` (max 80 chars), `avatar_url`, `tts`, `allowed_mentions`, `flags` and `poll`. With files it sends multipart with `payload_json` and `files[n]`. It never sends an Authorization header. `boot.send` routes webhook runs and checks the `webhook:{id}` run key. Files, polls, no pings, silent send, no link previews and TTS work in webhook mode. Reply, reactions and announcement publish need a user token; Start blocks them with a clear notice. The preflight adds `sends by webhook`.
- **Webhook delete**: `api.deleteWebhookMessage` calls `DELETE /webhooks/{id}/{token}/messages/{message.id}`. A 404 with code `10008` counts as already gone. The run keeps the webhook URL with each sent message, so `delete sent` and `delete after` work in webhook mode without a token.
- **Doctor**: webhook mode shows `webhook saved`, `not used` for the token account and the webhook name in the send channel row. The doctor input never carries the URL.
- `src/api.js`: `parseWebhookUrl`, `webhookBase`, `webhookExecuteUrl`, `webhookMessageUrl`, `webhookRunKey`, `webhookRunKeyAllows`, `webhookInfo`, `sendWebhook`, `deleteWebhookMessage`; `src/boot.js`: webhook send branch; `src/core.js`: preflight webhook note; `src/doctor.js`: webhook rows; `src/ui.js`: webhook storage, mode switch, check webhook, readiness, preflight, startRun branch, run loop, delete branches and doctor input; `src/ui-shell.js`: mode switch, webhook fields, buttons and CSS.
- `tests/round114.test.js` and `tools/round114-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.56.0.md`; renders `docs/renders/panel-round114-*`.
- Version 1.56.0.

## 1.55.0 - 2026-12-23

- **Polls**: COMPOSE has a `POLL` fold under `ATTACHMENTS`. It has a question (max 300 chars), answers (one per line, 2 to 10, max 55 chars each), an open time in hours (1 to 768, default 24) and a `multi pick` switch. Empty fields mean no poll. `core.pollFromConfig` builds the request object and `api.cleanPoll` checks the same limits. `api.buildBody` adds `poll` to the JSON body and to `payload_json` in a multipart upload. The run freezes the poll at Start. The preflight adds `sends a poll with N answers` or `poll: <error>`. The receipt text adds `Poll: N answers` and the receipt note adds `· poll N answers`. A forum thread starter blocks while a poll is on and says `Polls are not supported in forum starters.`
- **Reactions after send**: Advanced TIMING has a `REACT WITH` field in the `reply, tts & react` group. It takes a unicode emoji or a custom `name:id` emoji. `api.reactionUrl` builds `/channels/{channel.id}/messages/{message.id}/reactions/{emoji}/@me` with the emoji URL encoded, and `api.addReaction` sends a PUT with the token in the header. After a live send the panel adds the reaction; a success logs `#general · reacted 🔥 · text`, a failure logs a warning and the send still counts. Code `10014` shows `Unknown emoji. Check the emoji name.` The preflight adds `adds reaction 🔥`.
- **Attachment UX**: drop files anywhere on the panel to attach them, paste an image from the clipboard while the panel has focus, see a small thumbnail for images and a short kind badge (`TXT`, `PDF`, `ZIP`, `FILE`) for other files. Object URLs are revoked when the list repaints and on page hide.
- `src/api.js`: `POLL_QUESTION_MAX`, `POLL_ANSWER_MAX`, `POLL_ANSWERS_MAX`, `POLL_DURATION_MAX`, `cleanPoll`, `reactionUrl`, `addReaction`, poll in `buildBody` and `send`, `10014` friendly error; `src/core.js`: poll and reaction config fields, `normalizePollAnswers`, `pollFromConfig`, preflight and receipt lines; `src/boot.js`: passes `poll`; `src/ui.js`: poll fold, poll painter, frozen poll, reaction after send, drag and drop, paste image, thumbnails and kind badges; `src/ui-shell.js`: poll box, react field, attachment and poll CSS.
- `tests/round113.test.js` and `tools/round113-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.55.0.md`; renders `docs/renders/panel-round113-*`.
- Version 1.55.0.

## 1.54.0 - 2026-12-23

- **File attachments**: COMPOSE has an `ATTACHMENTS` box under the message box. The file input takes multiple files, shows each name and size with a `×` remove button, and has a `clear files` button. The list is held in memory only and is not saved in the config or storage. `api.checkFiles` allows up to 10 files, 20 MiB per file and 25 MiB in total. `core.formatBytes` prints short sizes.
- **Multipart send**: `api.buildBody` builds the JSON body shared by a plain send and an upload. `api.buildUploadRequest` builds a `FormData` body with `payload_json` and `files[n]`, keeps the token in the Authorization header and leaves the `Content-Type` header to the browser. `api.send` uses the upload request when `files` is a non-empty list and keeps the JSON request when it is empty. `api.createForumThread` uses the same multipart shape when files are selected. `boot.send` passes the frozen file list.
- **Frozen files**: the run freezes the file list at Start, so adding or removing files during a run cannot change what later sends carry. A bad file list stops Start with a short notice before any request.
- **Preflight and receipt**: the preflight adds `sends N attachment(s)` when files are selected. The receipt text adds `Attachments: N file(s)` and the receipt note adds `N file(s)`.
- `src/api.js`: `MAX_FILES`, `MAX_FILE_BYTES`, `MAX_UPLOAD_BYTES`, `checkFiles`, `buildBody`, `buildUploadRequest`, multipart in `send` and `createForumThread`; `src/core.js`: `formatBytes`, preflight and receipt attachment lines; `src/boot.js`: passes `files`; `src/ui.js`: attachment list, add, remove, clear, frozen files, preflight and receipt; `src/ui-shell.js`: attachment box, file input, list, clear button and CSS.
- `tests/round112.test.js` and `tools/round112-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.54.0.md`; renders `docs/renders/panel-round112-*`.
- Version 1.54.0.

## 1.53.0 - 2026-12-23

- **Delete sent messages**: `api.deleteMessage` calls `DELETE /channels/{channel.id}/messages/{message.id}` with the token in the header and a 15 s timeout. Own messages need no extra permission. A 404 with code `10008` counts as already gone. The run loop keeps every live send ID, and the receipt shows a `delete sent · N` button. One click deletes the messages one by one with a 250 ms gap and a 429 wait. A success logs `#general · deleted · text`; a failure logs a warning and stays in the list so the button reads `retry delete · M`. The notice says `Deleted N sent messages.` plus `M already gone.` or `M failed.` when they apply.
- **Delete after send**: TIMING has a `DELETE AFTER` field in seconds (0 = off, 1 to 3600), saved as `deleteAfter`. After a live send, the panel schedules one delete after the delay. A delete failure logs a warning and the send still counts as sent. The preflight adds `deletes each message after Ns`, the receipt text adds `Delete after: N s`, and the doctor safety row adds `Delete after send is on (N s).`
- **Clear errors**: `api.friendlyError` maps common Discord codes to one short sentence: `10008` unknown message, `50001` missing access, `50006` empty message, `50007` cannot send to this user, `50013` missing permission, `50034` message over 2000 characters, `50083` archived thread, `160005` locked thread and `160014` cannot forward a message you cannot read. `api.classify` and `api.deleteMessage` use it. Unknown codes keep the real message from Discord, and `50035` keeps the field detail.
- **Channel filter**: the server channel picker has a `filter channels` input. It matches every typed word against the channel name and type, keeps the current choice when it still matches, and shows `N of M channels` under the select. Picking a channel hides the picker and clears the filter.
- **Forum archive time**: the forum thread box has an `ARCHIVE AFTER` select: server default, 1 hour, 1 day, 3 days or 7 days. The value goes in the thread create body as `auto_archive_duration` only when it is one of the four allowed numbers.
- `src/api.js`: `deleteMessageUrl`, `deleteMessage`, `friendlyError`; `src/core.js`: `deleteAfter`, `LIMITS.deleteAfterMax`, preflight note, receipt line; `src/ui.js`: sent message tracking, delete queue, receipt delete button, delete after field and note, channel filter, archive select; `src/ui-shell.js`: delete sent button, delete after field and note, filter input and hint, archive select; `src/doctor.js`: safety row note.
- `tests/round111.test.js` and `tools/round111-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.53.0.md`; renders `docs/renders/panel-round111-*`.
- Version 1.53.0.

## 1.52.0 - 2026-12-23

- **Server channel list**: `api.guildChannels` calls `GET /guilds/{guild.id}/channels` with a 15 s timeout. The API box has a `List channels` button. It keeps sendable channels plus forum and media, sorts by position then name, and shows a picker under the channel ID field. Picking a channel fills the ID and runs Check channel. The notice says `Channel list loaded: N channels. Pick one.` The token stays in the header.
- **Forum and media thread starter**: `api.createForumThread` calls `POST /channels/{channel.id}/threads` with `{ name, message: { content } }`, optional `applied_tags` and optional `auto_archive_duration`. Check channel on a forum or media channel shows a `new forum thread` box. The first queue line becomes the starter message, the thread name defaults to the first line (max 100 chars), and `available_tags` fill a tag select. A forum with `REQUIRE_TAG` blocks until a tag is picked. On success the new thread ID becomes the channel ID, the first line leaves the queue, and the panel checks the new thread. The notice says `Thread created: #name. First line sent as starter.` and the log says `Thread created in #forum: #name (ID).`
- **Announcement publish**: `api.crosspostMessage` calls `POST /channels/{channel.id}/messages/{message.id}/crosspost`. TIMING has a `publish announcement` switch, off by default and saved as `crosspost`. After a live send in an announcement channel (type 5), the run publishes the message with the ID from the send reply. A success logs `#news · published · text`; a failure logs a warning and the send still counts as sent. A message that is already published counts as done. Other channel types skip the call. The doctor safety row names the switch.
- `src/api.js`: `threadsUrl`, `guildChannelsUrl`, `crosspostUrl`, `createForumThread`, `guildChannels`, `crosspostMessage`, channel `flags` and `availableTags`, send result `id`; `src/core.js`: `crosspost`; `src/ui.js`: channel picker, thread starter, publish switch and run loop call; `src/ui-shell.js`: `List channels` button, picker row, thread box, publish switch; `src/doctor.js`: safety row note.
- `tests/round110.test.js` and `tools/round110-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.52.0.md`; renders `docs/renders/panel-round110-*`.
- Version 1.52.0.

## 1.51.0 - 2026-12-23

- **Channel type checks**: `api.channelTypeInfo` names the channel type and marks the sendable types (text, announcement, announcement thread, public thread, private thread). `api.channelBlock` gives one short reason for direct messages, forum, media, voice, category, stage, directory and any other type. Check channel, Start, readiness and the doctor block a channel that cannot take messages before a run. The ready line names the type and the NSFW flag.
- **Check all rotation channels**: Check channel now checks every target in the rotation, blocks a bad one with its label, and says `Channel checked: #name + N more.`
- **Token account check**: `api.currentUser` calls `GET /users/@me` with a 15 s timeout. The token row has a `Check token` button and an account line (`Account @name · ID 123`, plus `· bot` for a bot token). A 401 says `Token expired or invalid.` The doctor adds a `Token account` row. The token never enters the result, the log, the notice or the doctor.
- **Reply and TTS**: Advanced has a `reply & tts` group. `replyTo` takes a message ID of 15 to 22 digits and adds `message_reference: { message_id, channel_id, fail_if_not_exists: false }`. `tts` adds `tts: true`. A reply needs one channel and Start blocks extra channels. With `no pings` on, a reply sets `allowed_mentions.replied_user: false`. Both are off by default and saved in the config.
- **Bucket wait before the 429**: `core.bucketWaitMs` reads the last reply for the send channel. When `remaining` is 0, Legit waits until the reset plus a 100 ms margin before the next send and logs `bucket empty · wait Ns`. Rage keeps its no-wait rule. A 429 wait already covers the reset, so the next try does not wait twice.
- `src/core.js`: `replyTo`, `tts`, `messageId`, `bucketWaitMs`; `src/api.js`: `channelTypeInfo`, `channelBlock`, `userUrl`, `currentUser`, reply and TTS body fields, channel type fields; `src/boot.js`: reply and TTS options; `src/ui.js`: Check token, account line, all-channel check, reply and TTS fields, blocked channel checks, bucket wait; `src/ui-shell.js`: Check token button, account line, `reply & tts` group; `src/doctor.js`: `Token account` row, channel type and NSFW info.
- `tests/round109.test.js` and `tools/round109-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.51.0.md`; renders `docs/renders/panel-round109-*`.
- Version 1.51.0.

## 1.50.0 - 2026-12-22

- **Templates no longer overwrite edited lines**: `normalizeConfig` fills the queue from an active template only when the queue is missing or empty. Edited lines win and clear the template. `commitForm` clears the template whenever the lines differ from the active template, so typing, paste, insert token, insert preset, random presets, load draft and every queue tool all leave the template behind. Start and reload keep the edited queue.
- **Next up tells the truth**: `core.nextUp` accepts the built queue, the real queue index and the rotation turn. During a run the panel reads the real queue slot, so shuffle, random, failed or skipped lines and rotation all show the true next line and channel. While idle it builds a preview queue once per config, so shuffle and random show the true first pick. `doctorInput` uses the same input.
- **Readiness needs a valid queue**: `paintReadiness` requires `!board.error`, so an over-long line no longer shows ready/all.
- **Local time**: `historyLine` and the receipt `Finished` line use local time. CSV and JSON keep ISO.
- **Pause during the channel check**: `waitIfPaused` holds the start after every channel check and before the run until Resume. Stop still wins.
- **Frozen Start**: `startRun` freezes the config, token, channel ID, extra channels, targets and channel names before the first await. `buildQueue`, `run`, the send token and the receipt read those frozen facts. A form or channel edit during the check cannot change the run or its receipt.
- **Rage repeat**: `buildQueue` does not cut a Rage queue with `repeat > 0` at `maxSends`; the whole repeat is built. Legit keeps the cap.
- **Scheduled guards**: `clearApi`, `setRunMode`, `start` and `sendRandomPresets` cover `scheduled`. `clearApi` stops a scheduled run.
- **Dry run is never saved**: the switch text and README say it: live mode is never saved, every reload starts in dry run.
- **API follows the page host**: `api.baseFor(origin)` accepts `https://discord.com` and `https://<sub>.discord.com` (ptb, canary) and returns `origin + /api/v9`; any other origin falls back to discord.com. `messageUrl`, `channelUrl`, `buildRequest`, `send` and `channelInfo` take the origin. `boot.send` passes `location.origin`; the panel passes `apiOrigin()`.
- **Token storage**: `token.js` uses `GM_getValue` / `GM_setValue` / `GM_deleteValue` when available and falls back to localStorage. An old token in page storage moves to GM storage on read. `saveApi` stores only `channelId` and `extraChannels`; `loadApi` migrates an old `saved.token` and rewrites the record without it. `clearApi` clears both stores. The header adds the four GM grants.
- **Pending token**: a different valid token in an Authorization header is kept as `ds.token.pending.v1`; the current token stays. The panel says `Another token was seen. Press Detect again to use it.` and Detect again adopts the pending token.
- **Timeouts cover the body**: `send` keeps its AbortController timer until `readJson` finishes. `channelInfo` gets the same 15 s timeout and signal.
- **Inline template name**: the template row has a `template name` input (32 chars max) and Enter saves. `window.prompt` is gone.
- **Background update tab**: Install uses `GM_openInTab(target, { active: false, insert: true, setParent: true })` when available, with the `window.open` fallback. The header adds `@grant GM_openInTab`.
- **Dead hold code removed**: `holdHidden` and `shouldHold` are gone from core, UI and tests.
- **No link previews**: TIMING has a `no link previews` switch (off by default). It adds `SUPPRESS_EMBEDS` (flag 4); with `silent send` the flags combine to 4100.
- **Per-channel rate buckets**: the panel keeps one bucket per channel ID and shows the bucket of the channel the next send lands on. A 429 marks that channel's bucket empty.
- **Retry-After dates**: `headerSeconds` reads delay-seconds or an HTTP-date (RFC 9110). A past date reads 0; a bad value reads 0.
- **Simple mode**: Simple hides the `typing & breaks`, `limits` and `schedule` groups in TIMING and shows a short note; Advanced shows them.
- `src/core.js`: template rule, `buildQueue` Rage cap, `nextUp` queue input, `localStamp`, `historyLine` local time, `noEmbeds`, `shouldHold` removed; `src/api.js`: `baseFor`, origin URLs, `NO_EMBEDS_FLAG`, flags bitfield, HTTP-date `headerSeconds`, body-read timeout, `channelInfo` timeout; `src/token.js`: GM storage, migration, pending token; `src/ui.js`: `waitIfPaused`, frozen Start, `runMeta`, `nextUpInput`, `bucketForNext`, `apiOrigin`, inline template name, `GM_openInTab`, pending notice, scheduled guards; `src/ui-shell.js`: template name input, `noEmbeds` switch, `data-advanced` groups, mode note, dry-run copy; `src/boot.js`: origin and `noEmbeds`; `tools/build.js`: GM grants.
- `tests/round108.test.js` and `tools/round108-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.50.0.md`; renders `docs/renders/panel-round108-*` (1920, 1440, 390, template row, TIMING Simple and Advanced).
- Version 1.50.0.

## 1.49.0 - 2026-12-22

- **Safe retries**: every live send now carries a short `nonce` (run id + queue index, 25 chars max) and `enforce_nonce: true`. Discord keeps the nonce for a few minutes and returns the first message when the same nonce arrives again, so a retry after a network timeout or a 5xx reply cannot post the same message twice. A 429 retry and the 5xx/network retry loop reuse the same nonce for the same line; the next line gets a new one.
- **Quiet send**: TIMING has two new switches. `no pings` adds `allowed_mentions: { parse: [] }`, so `<@id>` and `<@&id>` mentions show as text and ping nobody (`@everyone` and `@here` are still defused). `silent send` adds `flags: 4096` (`SUPPRESS_NOTIFICATIONS`), so the message shows in the channel with no push notification. Both are off by default and saved in the config.
- **Clear errors**: a 400 or 404 reply now shows the real reason from Discord (`Discord answered 400: Invalid Form Body: content: Must be 2000 or fewer in length.`) instead of only the status code. A 400 or 404 is not retried anymore: only a retryable reply (5xx, 408, network) gets another try, so a bad message fails at once with the reason. A wrong channel ID on Check channel says `Channel not found. Check the channel ID.` A global 429 is named (`429 global · wait Ns`, `Discord global rate limit. Waiting Ns...`) and the bucket line reads `global limit · resets Ns`.
- **Over-long render guard**: a line that grows past 2000 characters after render (variables, channel names) is skipped with `over 2000 chars after render · skipped` instead of a failed request. It counts as a failed line, so `retry failed` brings it back.
- **Import empty config**: importing a config with an empty queue works again (the 1.48.0 export could not be imported back). Import now also shows `Config imported from <file>.` in the notice.
- `src/api.js`: `cleanNonce`, `errorDetail`, `isGlobalRateLimit`, `buildRequest` options, `classify` global flag and error detail, `channelInfo` 404; `src/core.js`: `noPings`, `silent`, `sendNonce`, `rateLine` global; `src/ui.js`: run id and nonce, quiet switches, 429 global copy, over-2000 guard, `importConfig`; `src/boot.js`: send options; `src/ui-shell.js`: switches; `src/doctor.js`: quiet flags in the safety row.
- `tests/round107.test.js` and `tools/round107-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.49.0.md`; renders `docs/renders/panel-round107-*`.
- Version 1.49.0.

## 1.48.0 - 2026-12-22

- **Start delay fixed**: a run with a Start delay (TIMING `start delay`) waited the delay and then stayed on STARTING forever. The wait ended while the panel still said STARTING, so the hold check returned and the run stopped. The loop now moves to RUNNING after the wait, and Pause/Resume during the delay still works.
- **Clear queue stays cleared**: clearing the queue (or removing the last line, or replacing all text with nothing) came back after a reload. `commitForm` kept the old messages in storage and `normalizeConfig` fell back to the demo messages on an empty list. An explicit empty list now stays empty; a missing or broken list still falls back to the demo messages, and a box with broken text keeps the last good queue in storage.
- **Save draft no longer crashes**: `save draft` called `parseMessages` without a guard, so a queue with a line over 2000 characters or more than 50 rows threw an uncaught error and showed no notice. It now shows the real error in the notice and saves nothing.
- **Channel name in `{channel}` right after Check channel**: `checkChannel` and the recent channel chips now store the channel info in `targetInfo`, so Next up and the dry-run preview show `#general` instead of `channel 123...` before the first run.
- **Preview and preflight cache**: `paintPreview` and `paintPreflight` keep their last render keyed on the inputs they read, so a running queue does not rebuild the preview list or the preflight card on every send. The `refresh preview` button forces a fresh render (new spintax picks).
- `src/core.js`: `normalizeConfig` keeps an explicit empty messages list; `src/ui.js`: `commitForm`, start delay wait, `saveDraftFromQueue`, `checkChannel`, `useRecentChannel`, `firstChannel`, `previewKey`, `refreshPreview`, preview and preflight caches, `runViaApi` set after the queue builds.
- `tests/round106.test.js` and `tools/round106-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.48.0.md`; renders `docs/renders/panel-round106-*`.
- Version 1.48.0.

## 1.47.0 - 2026-12-22

- **Find & replace in the queue**: the queue tools have a `find & replace` row with `find`, `replace with`, `Aa` (match case), `replace all` and a live hit count (`3 hits in 3 lines`). The search is plain text, ignores case by default, works on whole queue rows and keeps fenced code blocks whole. A result that breaks the queue rules (line over 2000 characters, more than 50 rows) is refused and the old text stays. Enter runs replace all, Escape closes the row. `core.countMatches` and `core.replaceMessages` hold the rules.
- **Undo for queue edits**: a new `undo` button in the queue tools puts back the text from before the last edit: remove, move, clear, dedupe, drop long, split long, import, replace all, load draft, load template, retry failed and the preview drop buttons. It keeps up to 10 steps in this tab, names the last action (`Undo clear queue`) and shows `Undid clear queue.`. Typing, pasting or inserting a token clears the list, so undo never puts old text over a newer edit.
- **Discord look preview**: a `discord look` toggle in the dry-run preview shows the lines with Discord formatting: bold, italic, underline, strikethrough, hidden spoiler (shown on hover), inline code, code blocks with a language, quotes (`>` and `>>>`), headings (`#` to `###`), subtext (`-#`), lists, masked links and plain URLs. `core.markdownBlocks` returns plain data and the panel builds the nodes with `textContent`, never HTML. The choice is saved in the config as `formatPreview`.
- `src/core.js`: `countMatches`, `replaceMessages`, `markdownBlocks`, `DEFAULTS.formatPreview`; `src/ui-shell.js`: replace row, undo button, `discord look` button and preview styles; `src/ui.js`: undo stack, replace row, `paintMarkdown`.
- `tests/round105.test.js` and `tools/round105-check.js` (offline Chromium check with mocked routes); research in `docs/research/round-1.47.0.md`; renders `docs/renders/panel-round105-*`.
- Version 1.47.0.

## 1.46.0 - 2026-12-22

- **Auto-update from GitHub releases**: the header now points `@updateURL` at `releases/latest/download/discord-spammer.meta.js` and `@downloadURL` at `releases/latest/download/discord-spammer.user.js`, so Tampermonkey updates by itself from the published release, not from raw `main`. `@connect` adds `github.com`, `release-assets.githubusercontent.com` and `objects.githubusercontent.com` for the release asset redirect. The build writes `discord-spammer.meta.js` (header only) and `SHA256SUMS.txt` (both files); `npm run check` verifies all three outputs.
- **Chunk download fixed**: `downloadRange` used the string length as the next `Range` start. The built script has 649 non-ASCII characters (385,746 bytes but 384,645 UTF-16 units), so every chunk after the first started too early and the SHA-256 never matched. It now reads raw bytes (`responseType: 'arraybuffer'` in GM, `arrayBuffer()` in fetch), decodes once at the end and caps the body at 4 MiB.
- **Install now really updates**: after the hash and version pass, **Install** opens the release `.user.js` URL in a new tab so Tampermonkey catches it and shows its update page. The old blob download only saved a file to Downloads and never opened the install page.
- **Fail closed**: `downloadUpdate` requires HTTPS, checks the API digest against `SHA256SUMS.txt` when both exist, and requires a full userscript with the release `@version`. A missing hash, a wrong hash, a digest/sums mismatch, a wrong version, a metadata-only file, a non-HTTPS URL or a file over 4 MiB stops the install and leaves the script and data alone.
- **Fallback fixed**: when the release API fails, `readUpdate` reads the release `.meta.js` (or old raw main) and derives `SHA256SUMS.txt` next to the download URL, so the fallback can verify and install too. When the API asset list is missing, the asset URL is derived from the tag.
- **Cache and rollback**: the last good check is saved in `ds.update.v1` for 5 minutes (only clean fields, never the token or script text), a failed check keeps a newer version on screen, and the panel never offers a downgrade. Rollback rule: publish a new higher version; never move a release tag.
- `core.js`: `parseUpdateCache`, `updateCacheRecord`, `UPDATE_URL` -> release meta, `UPDATE_TTL` 5 minutes; `doctor.js`: `httpsUrl`, `releaseAssetUrlFor`, `sumsUrlFor`, `scriptVersion`, `isFullUserscript`, `UPDATE_MAX_BYTES`, byte-safe `downloadRange`, stricter `downloadUpdate`; `ui.js`: update cache, `restoreUpdateCache`, `installUpdate` opens the release page; `ui-shell.js`: new default bar note.
- `tests/round104.test.js` and `tools/round104-check.js` (offline mocks: API, meta fallback, non-ASCII byte chunks, digest/sums/version/shape checks, cache, real Chromium install flow); research in `docs/research/round-1.46.0.md`.
- Version 1.46.0.

## 1.45.0 - 2026-12-22

- **Queue reorder**: each row of the queue board now has ↑ and ↓ buttons (`Move line N up` / `Move line N down`, first row has no ↑, last row has no ↓). One click swaps two adjacent rows and keeps fenced code blocks whole; the composer is rebuilt through `moveMessage(text, index, delta)` in `core.js`, the board, next up, preview and budget repaint through the same input event a paste uses, the notice reads `Line N moved up.` / `Line N moved down.`, and focus follows the moved line to its arrow (or to its × at the end) so repeated presses work from the keyboard.
- **Rage copy fixed**: the TIMING fineprint said Rage "still stops on a 429 or after 3 failures" and the README said Rage waits on a 429 and raises the cap to 500; since 1.32.0 `limitsFor('rage')` gives Rage no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap. Both now say that.
- `core.js`: `moveMessage`; `ui.js`: row arrows, `moveQueueRow`, `data-move` click branch in the queue board; `ui-shell.js`: `.queue-actions`, `.queue-move` (hover/active/focus-visible, no transition under `prefers-reduced-motion`), fixed fineprint.
- `tests/round101.test.js` and `tools/round101-check.js` (real Chromium: arrow order, keyboard move, fenced block stays whole, focus follow, renders 1920/1440/390); research in `docs/research/round-1.45.0.md`.
- **Audit fixes**: queue row badges key on the composer line id (`item.line` from `buildQueue`) so shuffle, random and repeat cycles paint the right row; channel rotation only advances when a line is sent or spent (a skipped repeat no longer drifts to the next channel, and 429/401/captcha retries stay on the same channel); a 429 retry waits only `retry_after` instead of adding a full `nextGap`; an invalid composer shows the real parse error on Start; `boot.send` honors `expectedKey` via `api.runKeyFor`/`api.runKeyAllows`.
- `tests/round102.test.js` and `tools/round102-check.js` (real Chromium: shuffle badge, repeat-guard rotation, 429 timing and retry channel, parse error notice).
- Version 1.45.0.

## 1.44.0 - 2026-12-21

- **Finish clock**: the run monitor ETA now also names the local wall-clock time the run should end (`~2m 10s left · ends 21:04`; while paused `paused · 3 left · ~12s to finish · ends 21:05`). Past midnight it reads `ends tomorrow 00:12`. `finishClock(seconds, nowMs)` in `src/core.js` builds the line from the same `estimateSeconds` value the ETA already shows; zero, negative or junk seconds print no clock and a bad `now` falls back to the real clock.
- `core.js`: `finishClock`; `ui.js`: `etaText` (running and paused).
- `tests/round100.test.js` (5 checks); version 1.44.0.

## 1.43.0 - 2026-12-21

- **Captcha guard**: Discord answers a flagged send with a captcha challenge (`captcha_key` plus `captcha_service`, HTTP 400). `api.classify()` now returns a `captcha` kind for it (`captchaChallenge(json)`), so it is never retried or counted as a failed line. The run pauses at once with the notice `Discord asked for a captcha. Solve it in Discord, then press Resume.`, logs `captcha required · run paused until you solve it in Discord`, and retries the same line on Resume. The receipt error breakdown gains the `captcha` label. Gap taken from open-source senders that auto-pause on verification (e.g. Ar7340/Discord-Auto-Messages-Vencord).
- `api.js`: `captchaChallenge`, `classify` captcha branch, export; `ui.js`: `captcha` in `ERROR_KINDS`, pause branch in the send loop.
- `tests/round99.test.js` and `tools/round99-check.js` (real Chromium: a mocked captcha reply pauses the run and shows the notice, renders 1920/1440/390).
- Version 1.43.0.

## 1.42.0 - 2026-12-21

- **Template export and import**: the composer template row now has `export templates` and `import templates` buttons under the picker. Export downloads `discord-spammer-templates.json`, a pretty versioned envelope (`{ "version": 1, "templates": [{ "name", "lines" }] }`) of the cleaned saved templates. Import reads a picked JSON file, cleans every entry with the same rules as the saved list (junk dropped, names deduplicated case-insensitively, 30 max) and merges each template under its name; the queue in the box is untouched until you pick a template.
- `core.js`: `templatesJson(templates)` and `parseTemplatesJson(text)`; `ui.js`: `exportTemplates`, `importTemplatesFromFile` and the hidden `#templateImportFile` input; `ui-shell.js`: the `.tpl-io` row next to the existing `.tpl-tools` button style.
- `tests/round98.test.js` and `tools/round98-check.js` (real Chromium: export download, file import merge, junk file, renders 1920/1440/390).
- Version 1.42.0.

## 1.41.0 - 2026-12-21

- **Verified update install**: the update bar now checks GitHub on open and every 30 minutes while the tab is visible (and again when a stale tab comes back), and stays completely hidden when the running version is the latest. When a newer release exists, the new **Install** button downloads the script in 64 KiB Range chunks with retries, checks its SHA-256 against the release asset digest (or `SHA256SUMS.txt`), retries once on a mismatch and only then hands the verified text to Tampermonkey. A missing hash or a failed download applies nothing and names the reason. Settings, queue, templates, drafts and history keep their keys.
- `doctor.js`: `digestHex`, `downloadRange`, `downloadUpdate`; `latestFromJson` and `readUpdate` now carry `sumsUrl` (the `SHA256SUMS.txt` asset). `ui.js`: `installUpdate`, `startUpdateWatch`, `UPDATE_WATCH_MS`; `ui-shell.js`: `#updateInstall` in the update bar.
- `tests/round97.test.js` and `tools/round97-check.js` (real Chromium: newer release, chunked download, SHA-256 verified, no bar when up to date, renders 1920/1440/390).
- Version 1.41.0.

## 1.40.0 - 2026-12-20

- **Export recent runs as JSON**: next to `export csv` the recent-runs card has an `export json` button that downloads `discord-spammer-runs.json`, a pretty array of the saved runs newest first (`finished_at` ISO, `outcome`, `sent`, `failed`, `mode`), for scripts and bug reports. New pure helper `core.historyJson(history)` in `src/core.js` applies the same trim and drop rules as the CSV; the token never exists in a history row. The history head now wraps at narrow widths so four controls fit at 390 px.
- `tests/round96.test.js` (2 checks) and `tools/round96-check.js` (real Chromium: seeded history, download of the JSON file, renders 1920/1440/390).
- Version 1.40.0.

## 1.39.0 - 2026-12-20

- **Rate-limit bucket meter**: every 2xx reply now carries the channel bucket read from Discord's headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset-After`; `api.rateInfo`). A line under the run monitor shows it: `bucket 4/5 · resets 0.4s`, `bucket empty · resets 5.0s` (red) or `bucket 5/5 · ready` once the window passes; a 429 marks the bucket empty until the reset. It counts down every 500 ms and hides when there is no data. Pure helper `core.rateLine(info, now)`; `classify()` attaches `rate` on 2xx only.
- `tests/round95.test.js` (3 checks) and the new `#bucket` line in the panel shell.
- Version 1.39.0.

## 1.38.0 - 2026-12-20

- **Error breakdown in the run receipt**: the send loop now counts every error by kind (`429`, `5xx`, `403`, `401`, `network`, `other`) and the receipt prints the breakdown: `Live send · pacing … · errors: 429 ×3 · 403 ×1 · the receipt never includes the token.` New pure helper `core.errorTally(map)` in `src/core.js`; `runReceipt()` adds an `Errors:` line to the copied text and an `errors` field. No errors line when the run had none.
- **Stability**:
  - `429` reads `retry_after` from the JSON body OR the `Retry-After` / `X-RateLimit-Reset-After` response header (the larger one wins).
  - `5xx` and `408` are classified as retryable server errors (`kind: '5xx'`, `serverError`, `retryable`). The run retries them up to 3 tries total: the `Retry-After` header hint when present (capped at 10 s), otherwise a 0.8 s → 1.6 s backoff.
  - Every live send now runs under an `AbortController` (default 15 s timeout) so a hung request cannot stall the run; timeouts and network failures return `kind: 'network'`, `retryable: true` and go through the same bounded retry.
  - An expired token (`401`) now pauses the run with `Token expired or invalid. Update the token in Advanced, then press Resume.` instead of failing every remaining line. Resume retries the same line.
- `tests/round94.test.js` (5 checks) and `tools/round94-check.js`: real send loop in headless Chromium (mocked Discord API) — `alpha` gets 503 with `Retry-After: 1` then 200 on retry, `beta` gets 403, `gamma` gets 200 — receipt reads `2 sent · 1 failed` and `errors: 403 ×1`; renders `docs/renders/panel-round94-{1920x1080,1440x900,390x844}.png`.
- Version 1.38.0.

## 1.37.0 - 2026-12-20

- **Run pacing summary in the receipt**: every send timestamp of the current run is kept in a bounded list (`runSendTimes`, max 20000, reset on Start) and the run receipt now carries a real pacing line: `pacing 162.5 msg/s avg · peak 175/s · 600 sent` (average over the time the sends span, busiest 1 s bucket, total sent). New pure helper `core.pacingSummary(times, now)` in `src/core.js`; `runReceipt()` adds a `Pacing:` line to the copied receipt text and a `pacing` field, and the panel receipt note shows it next to the channel tally (`Live send · pacing … · by channel: … · the receipt never includes the token.`). No pacing line when a run has no timestamps.
- `tests/round93.test.js` (3 checks) and `tools/round93-check.js`: the real send loop in headless Chromium (mocked Discord API) sends a rage burst, stops, and asserts the receipt note shows the measured pacing line whose total matches the real POST count; renders `docs/renders/panel-round93-{1920x1080,1440x900,390x844}.png`.
- Version 1.37.0.

## 1.36.0 - 2026-12-20

- **Rage endless, proven past the old cap**: `tools/round92-check.js` drives the real send loop in headless Chromium against a mocked Discord API. Rage (repeat 0, one identical line) sent 2,104 messages in 11.9 s, stayed `RUNNING`, logged no `STOPPED`, no rate-limit notice, no `skipped repeat` and no `Safety cap reached`; the 2000-send safety cap no longer applies in Rage (`sendCap` is endless in Rage, unchanged in Legit). Legit still sends the identical line once and stops with `Skipped repeats inside 60 s`.
- **Storm meter (`stormRate`)**: new line under the run monitor while a rage burst is active and for the next 5 seconds: `storm 179.9 msg/s · peak 192/s · 600 in 5s` (average over the time the sends span, busiest 1 s bucket, count in the 5 s window). Peak is kept per run and resets on Start. Pure over the send timestamps; hidden when idle.
- **Lighter on weak PCs**: cadence timestamps are now written to storage at most every 400 ms (trailing save) instead of once per send, so a rage storm does not hit localStorage 180 times a second.
- `tests/round92.test.js` (4 checks), renders `docs/renders/panel-round92-{1920x1080,1440x900,390x844}.png`, version 1.37.0. README safety rails updated: Rage has no cap, no repeat guard, no rate-limit wait and no failed-send stop.


## 1.35.0 - 2026-12-19

- **Rage proven live**: `tools/round91-check.js` drives the real send loop in headless Chromium against a mocked Discord API. Rage (repeat 0, one identical line) sends 40+ POSTs back to back and stays RUNNING with no `STOPPED`, no rate-limit notice and no `skipped repeat`; a 22-deep 429 streak retries at once (`429 · rage retries at once`) and then sends the next line. Legit still skips repeats and stops with `Skipped repeats inside 60 s` after one send.
- **By-channel tally**: the run keeps a per-channel sent count (`sentByChannel`); the receipt notes it (`Live send · by channel: #general 12 · #other 3 · the receipt never includes the token.`) and the copied receipt adds a `By channel:` line. `core.channelTally(map)` formats it (busiest first, up to 4 labels).
- `tests/round91.test.js` pins `channelTally` and the receipt line; `docs/renders/panel-round91-*` at 1920/1440/390.

## 1.34.0 - 2026-12-19

- **Pause anywhere with `Alt+Shift+P`**: the panel shortcut toggles a running, waiting or window-held run to paused and a paused run back to running, the same path as the Pause button. Other states (idle, done, stopped) are untouched. The Pause button now carries a matching tooltip and the footer shortcut badge names all three chords.
- `tests/round89.test.js` pins the keydown handler, the Pause button tooltip, the footer badge title and the version sync.

## 1.33.0 - 2026-12-19

- **Rage is unlimited (`limitsFor`)**: the `rage` pace now sends with NO limits: the 429 wait and notice, the 60 s repeat guard (which skipped identical lines inside a burst and ended the run as `STOPPED` with `Skipped repeats inside 60 s`), the auto pause, the failed-send stop and the per-run cap apply to `legit` only. `limitsFor('rage')` returns `rateLimited: false, repeatGuard: false, autoPause: false, failStop: false, unlimited: true`; `snapshotConfig` removes the per-run cap in rage; a 429 in rage retries at once (`429 · rage retries at once`) without a pause, and after a 20-deep 429 streak moves to the next line instead of spinning. Hint reads `no delay · no limits` / `rage · no cap`.
- **Channel errors**: the `STOPPED` stops on a burst of repeated lines came from the repeat guard; rage no longer uses it, so the whole burst goes out. Legit presets still use the repeat guard, auto pause, fail stop and 429 wait.
- `tests/round90.test.js` (6 checks) pins the limits table, snapshot cap removal, normalize cap and the loop gates; `tools/round90-check.js` renders the panel at 1920/1440/390 (`docs/renders/panel-round90-*`). Tests run 297 checks.

## 1.32.0 - 2026-12-19

- **Queue reading load (`queueReadTime`)**: a new line (`#queueRead`, hidden while the queue is empty) under the queue stats shows how long a reader needs for the rendered queue: `read ~1.6s · 3 words avg · longest 14 chars`. `queueReadTime()` in `core.js` counts words per line, average words, longest line and the reading time at 220 words a minute, rounded to a tenth of a second (one word is at least 0.3 s). Local text only: no token, no network, no change to sends.
- `tests/round89.test.js` (5 checks) pins the empty queue, the word/average/longest math, the minimum reading time and the shell/UI wiring. Tests run 291 checks.
- Verified 1.31.0 (DeepAI): `next send` clock line, `round88` checks, 286 tests, CI green, release `v1.31.0` with both assets.


## 1.31.0 - 2026-12-19

- **Next send clock (`nextSendClock`)**: a `next send HH:MM` line under the run monitor (`#nextSend`, hidden until painted) shows the local wall-clock time of the first send: the saved start time (rolled to tomorrow when it already passed), the window start when the send window is closed (`next send 20:00 (window opens 20:00)`), or now plus the start delay rounded up to the next minute (`next send 14:31`). Pure over config and now, no token, no network.
- **Browser check repaired**: `tools/browser-check.js` now switches to Advanced (`#uiModeToggle`) before clicking the readiness step that Simple mode hides, so the check runs end to end again (keyboard, paste, queue board, readiness, runway, tabs, mode, rate, repeat, preset search, receipt, token and setup check pass).
- `tests/round88.test.js` (7 checks) pins the delay, passed and future start times, closed and open windows including the overnight wrap and a missing now; the panel shell assertion pins `id="nextSend"`. Tests run 286 checks.

## 1.30.0 - 2026-12-18

- **Repeated lines named**: `duplicateReport(messages, limit)` in `core.js` lists the repeated queue lines with their counts (`repeats: 2× "hello world" · 3× "gg"`), sorted by count and capped at four entries plus `+N more`. The composer shows it under the queue stats (`.render-dup`, hidden when nothing repeats) with a tooltip naming how many extra lines `dedupe queue` would drop. Local text only: no token read, no network.
- `tests/round87.test.js` covers the blank/empty state, the count sort, the cap and `+N more`, and the shell/UI wiring; tests run 279 checks.

## 1.29.0 - 2026-12-18

- **Message templates**: a `TEMPLATE` picker under the messages box lists saved templates (`config.templates`, each `{ name, lines }`); picking one fills the messages box with its lines and remembers the choice in `config.template`. `save template` stores the current queue under a name, `delete` removes the active template and keeps its lines in the box. A line under the picker reads `template greet · 3 lines · fills the queue` or `template none · free text`. Editing the box by hand leaves the template. Local data only: no token, no network.
- **Scheduled start line**: with a start time set, one more line prints `starts at 21:30 (in 2h 14m)`, from `startDelay()` in `core.js` using the same clock as the Start button.
- **Update check fixed**: the check reads `https://api.github.com/repos/ezurinho/discord-spammer/releases/latest` first (GitHub release asset URLs send no CORS header, so a plain browser fetch of `releases/latest/download/...` fails); it names the matching `discord-spammer.user.js` asset download URL and the first line of the release body as the short note. The raw main script stays as the fallback and is retried up to 3 times. `sha256Hex`, `checksumFor` and `verifyChecksum` helpers read SHA256SUMS.txt text.
- Checks: `tests/round86.test.js` and `tools/round86-check.js` (headless Chromium: template save/pick/delete, start line, update bar from the API with the asset URL, Simple / Advanced toggle, layout at 1920, 1440 and 390).
- Security/ToS: local data and UI text only. No new Discord request, no new storage key, no change to sends.

## 1.28.0 - 2026-12-18

- **Send timeline**: a new line (`#timeline`) under the run mix shows how many sends land in each of the first minutes and when the run ends (`timeline 0:00 3 sends · 1:00 3 · 2:00 3 · ends 0:59:42`). `timeline()` in `core.js` runs the same schedule as the runway (start delay, gap with mean typing pause, break rule, send window), so the first minutes and the end time match the real run.
- Checks: `tests/round85.test.js` and `tools/round85-check.js` (headless Chromium: the line follows the timing and the cap, Simple / Advanced toggle, layout at 1920, 1440 and 390).
- Security/ToS: local math and UI text only. No new Discord request, no new storage key, no change to sends.

## 1.27.0 - 2026-12-18

- **Run mix**: the run monitor ends with one more line (`#runMix`) built from `runMix()` in `core.js`: it counts how many sends each message line gets in one run (`mix · 3 sends · 3 lines · 1× each`). A partial last pass names the extra send (`7× · 7× · 6×`) and any line that never goes out (`1 line never sent`). Random mode says `random pick each send`.
- Checks: `tests/round84.test.js` (default, partial pass, shuffle, single line, random, panel contract, no-token check) and `tools/round84-check.js` (headless Chromium: the line follows the repeat, the run limit and the mode; Simple / Advanced toggle; layout at 1920, 1440 and 390).
- Security/ToS: local math and UI text only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode.

## 1.26.0 - 2026-12-18

- **Dry-run send estimate**: one line (`#dryRun`) under the gap range line shows the rate the saved timing allows in one hour: `dry-run 1h · rate ~378 sends · cap 30/run · avg gap 3.9s · last at 59m 42s`. `dryRun()` in `core.js` averages the gap range (legit delay with jitter plus the typing pause), adds the break share, cuts the span to a shorter send window and notes the run cap when the rate is above it. Rage mode reads `dry-run 1h · rage sends with no gap · 429 retry_after sets the pace` because Discord publishes no fixed per-route send quota (its docs say to read the `X-RateLimit` headers and honour `retry_after`). Local math only, no token read, no new key.

## 1.25.0 - 2026-12-18

- **Simple / Advanced mode**: the header has a `simple` / `advanced` button (`[data-act="uiMode"]`, `#uiModeToggle`). Simple is the default and keeps the run monitor, the preview and the tabs; Advanced adds the cadence, pace, runway and readiness strips. The choice is saved in the config (`uiMode`), so export/import keeps it and a reload restores it. The Advanced content rises in 180 ms on opacity and transform, off under reduce-motion.
- **Gap range line**: the run monitor ends with one line (`#gapRange`) built from `gapRange()` in `core.js`: the fastest and slowest gap the saved settings can produce (`gap 3.4s–5.2s · jitter ±20% · typing 0.5s–1.3s · break 45s every 8`). Rage reads `gap none · rage sends back to back`.
- **Update bar rule**: the update bar stays hidden unless a newer release truly exists; an up-to-date or failed check shows nothing. The manual `Check update` button in CHECK still reports the result in the notice.
- Checks: `tests/round82.test.js` (mode default, toggle and save, gapRange math, panel contract, no-token check) and `tools/round82-check.js` (headless Chromium: toggle flips the strips, reload keeps the choice, gap line follows the timing, layout at 1920/1440/390 with renders in `docs/renders/panel-round82-*.png`).
- Security/ToS: local UI and string math only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read.

## 1.24.0 - 2026-12-17

- **Copy plan**: the `DRY-RUN PREVIEW` tools row has a `copy plan` button (`[data-act="copyPlan"]`) that copies the shown lines of the first pass as `01  hi ana` rows, then the stats line and the run estimate, as plain text; empty lines copy as `renders empty · skipped at send`.
- Checks: `tests/round81.test.js` (ordering and numbering, first pass only, empty rows, multi-line folding, the 50-row cap, scheduleLine object input, panel contract, no-token check) and `tools/round81-check.js` (headless Chromium: button visible, clipboard text, follows edits, layout at 1920/1440/390 with renders in `docs/renders/panel-round81-*.png`).
- Security/ToS: local text copy only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read.

## 1.23.0 - 2026-12-17

- **Run estimate line**: the `DRY-RUN PREVIEW` card shows one more line (`#queueSched`) built from `runwayPlan()` (the same plan the runway card uses): `about 4s for 2 sends · ends about 09:19`, with breaks and window holds when the saved settings plan them. It follows the composer, the repeat and the run limit; no saved settings means no invented numbers.
- Checks: `tests/round80.test.js` (sends from repeat, run-until-stop limited by the run limit, no lines, run limit cap, panel contract, no-token check) and `tools/round80-check.js` (headless Chromium: the line at 1920, 1440 and 390, no sideways scroll).
- Security/ToS: local composer estimate only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read.

## 1.22.0 - 2026-12-17

- **Queue stats**: the `DRY-RUN PREVIEW` card ends with one line (`#queueStats`) that sums up the composer: lines, unique, repeated, empty, lines with tokens, spintax or custom variables, average and longest rendered length. `queueStats()` and `statsLine()` in `core.js` read the same rendered text as the preview.
- Checks: `tests/round79.test.js` (counts, unique vs repeated, empty, token/spintax/variable lines, average and longest, no text, panel contract, no-token check) and `tools/build.js --check`.
- Security/ToS: local composer summary only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read.

## 1.21.0 - 2026-12-17

- **Dry-run preview**: COMPOSE shows a `DRY-RUN PREVIEW` card under the queue board with each line as it really renders: built-in tokens, spintax, custom variables and the first channel of the rotation fill in the same way the next-up preview and a send do. A line that renders empty (whitespace only, including after a mass mention is defused) is flagged `renders empty · skipped at send`, and a line that renders over Discord's 2000-character limit is flagged amber with its count. The tool row has `refresh preview`, and shows `drop empty · N` / `drop over 2000 · N` only while there is something to drop; one click removes those lines from MESSAGES and names how many left. The preview stops after 400 renders or 750 ms and says it is partial. `core.renderPreview`, `core.rendersEmpty` and `core.previewFixes` hold the rules. It reads only the composer and the saved channel field: no new storage key, API call, token read or change to sends, delays, caps, window, retries, rotation or slowmode.
- Checks: `tests/round78.test.js` (12 tests) and `tools/round78-check.js` (headless Chromium: tokens/spintax/variables in the preview, an empty and a long render flagged and dropped, reload keeps the composer, RGB/reduced motion and 1920/1440/390 renders in `docs/renders/panel-round78-*.png`). Docs: README, `docs/ROUND78.md` and `docs/VERIFY.md` section 32.

## 1.20.0 - 2026-12-16

- **Template variables**: COMPOSE has a `VARIABLES` box with one `name=value` per line (`#` comments, up to 20 names, values up to 200 characters, a repeated name keeps the last value). Use `{{name}}` in any message: names are case-insensitive, values can point at other variables or carry built-in tokens and spintax, and unknown names stay literal. The next-up preview and every real send resolve them; `{channel}` and `{channelid}` still resolve per rotated target and `renderMessage` strips mass mentions after variables fill in. A `variable` insert button adds `{{name}}`. Variables live inside the existing config object, so export/import keeps them and no new storage key or API call is added.
- Checks: `tests/round77.test.js` and `tools/round77-check.js` (headless Chromium: nested variables in the preview and a rotated dry run, reload persistence, mass-mention strip, RGB/reduced motion and 1920/1440/390 renders). Docs: README, `docs/ROUND77.md` and `docs/VERIFY.md` section 31.
- Security/ToS: local composer/template rendering only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read or stored.

## 1.19.0 - 2026-12-16

- **Channel tokens**: `{channel}` fills in with the channel a send really lands on (`#general` when the name was read, otherwise `channel <id>`) and `{channelid}` with the numeric channel ID. The rotation picks the channel before the template resolves, so one queue over several channels names each target as it goes; the next-up preview fills both with the first channel in the rotation and leaves them literal until a channel exists. COMPOSE has `channel` and `channel id` insert buttons. No new storage key, API call or token read.
- **Split long lines**: the queue tools show a `split over 2000` button only while a line is over Discord's 2000-character limit. One click splits each over-limit line into messages under the limit at line ends, then at the last space that fits, then at the last whole character (never inside a surrogate pair); a fenced block is closed and reopened around each piece so every piece still renders as code. `core.splitLongMessages(text, limit)` returns the new text plus the split count and result size; the notice reads `Split N long line(s) into M messages.` and the board error clears.
- Checks: `tests/round76.test.js` and `tools/round76-check.js` (headless Chromium: channel tokens across a dry run over two channels, next-up preview, split button, RGB animation and reduced motion, 1920/1366/1280/1024/360 layout and renders). Docs: README, `docs/ROUND76.md` and `docs/VERIFY.md` section 30.
- Security/ToS: local composer/template rendering only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read or stored.

## 1.18.0 - 2026-12-16

- **Preflight quick fixes**: the PREFLIGHT card now paints flat buttons for the notes it already shows: `drop duplicates · N` when the queue repeats a line, `drop long · N` when a line is over 1800 characters, and `match slowmode · Ns` when the checked channel slowmode is above the Legit delay (never in Rage, never when already matching). Each click runs the existing local edit or raises the Legit delay, then repaints the board, preflight and budget; the row hides when nothing is left to fix. `core.preflightFixes` decides the list.
- **Paused ETA**: pausing a run shows `paused · N left · ~X to finish` in the ETA chip, computed from the saved queue and config with the same schedule estimate as the runway.
- Checks: `tests/round75.test.js` and `tools/round75-check.js` (headless Chromium: both queue fixes, paused ETA, 1920/1366/390 layout and renders). Docs: README, `docs/ROUND75.md` and `docs/VERIFY.md` section 29.
- Security/ToS: local composer/config edits and a read-only ETA string only. No new Discord request, no new storage key, no change to sends, delays, caps, window, retries, rotation or slowmode, no token read or stored.

## 1.17.0 - 2026-12-16

- **Queue filter**: a `filter lines` box under the queue board header narrows the painted rows by every word typed (any case), keeps the original line numbers and row remove buttons, shows `· N shown` in the board meta and an honest `No lines match "..."` line when nothing matches. Escape or the native search clear empties it. The composer text, queue count, prev/next sends and stored config stay unchanged; the filter is never saved and adds no storage key or API call.
- **Long-line cleanup**: a `drop over 1800` button appears beside the filter only while the board flags at least one line over 1800 characters. One click removes those lines (fenced blocks stay whole), repaints through the normal queue input event and reports `Removed N long line(s).` in the notice.
- Checks: `tests/round74.test.js` and `tools/round74-check.js` (headless Chromium: filter matches, no-match state, Escape clear, drop long button, 1920/1366/360 layout and renders). Docs: README, `docs/ROUND74.md` and `docs/VERIFY.md` section 28.
- Security/ToS: local composer edits only. No new Discord request, no change to sends, delays, caps, window, retries or slowmode, no token read or stored.

## 1.16.0 - 2026-12-16

- **Channel rotation**: COMPOSE has an `EXTRA CHANNELS` field under CHANNEL ID (optional, comma, space or newline separated IDs). Every send moves to the next channel in the list and wraps back to the first, so one queue covers several channels with the same pacing, breaks, 429 waits, retries and exits. `core.parseChannelList`, `core.targetList`, `core.targetAt` and `core.rotationText` decide the list: valid IDs only, duplicates collapse, the primary channel is always first and the list caps at 10. Extra channels are saved with the channel ID in `ds.api.v1` (`extraChannels`, never in an export and no token added). In a live run every extra channel is read once before the first send, so a channel the token cannot post to stops the run up front with its name; a direct message extra is blocked like the primary. Each log line, retry, 429 wait and failure names the channel it happened on; the repeat guard is keyed per channel, the receipt reads `#general + 2 more`, the preflight adds `sends rotate over N channels`, the doctor reads `N channels` and the checked line says `rotates over N channels`. A single channel behaves exactly as before.
- Checks: `tools/round69-check.js` derives the offered version from `package.json` (next minor, then the local version) instead of pinning `1.14.1` / `1.15.0`, so the check passes again on this release.
- Docs: README, `docs/ROUND73.md` and `docs/VERIFY.md` section 27. Tests: `tests/round73.test.js` and `tools/round73-check.js` (headless Chromium: a dry run over three channels, saved `extraChannels`, preflight note, 1920/1366/360 layout).
- Security/ToS: rotation changes no pacing, cap, window, retry or limit. A live run with extra channels adds one `GET /channels/{id}` per extra channel before the first send (the same read `Check channel` already does); dry run makes no API call. No new storage key and no token in the field.

## 1.15.0 - 2026-12-16

- **Saved drafts**: COMPOSE keeps up to 20 named queue drafts in this browser (`ds.drafts.v1`). Type a name in `draft name`, press `save draft` (up to 50 lines) and the DRAFTS list shows each name with line and character count plus `load` (puts the text back in MESSAGES and updates the board) and `delete`. Names trim to 40 characters and duplicate names replace the old text; no token is stored and nothing is sent.
- **Recent runs breakdown**: RECENT RUNS paints a summary line over the saved rows: `N runs · sent · failed · done · stopped · error · dry · live` (only non-zero done/stopped/error buckets are named). It reads the same stored receipts as the list and CSV, never the token.
- Docs: README, `docs/ROUND72.md` and `docs/VERIFY.md` section 26. Tests: `tests/round72.test.js` and `tools/round72-check.js` (headless Chromium: save/load/reload/delete, history summary, 1920/1366/360 layout).
- Security/ToS: no new Discord request, no change to sends, delays, limits or retries; drafts live only in localStorage.

## 1.14.0 - 2026-12-16

- **Window-aware runway and ETA**: `core.sendSchedule(config, count, now, options)` is now the single plan behind the runway, the status ETA and the preflight. It pins the exact per-message spacing (start delay, legit delay plus the mean typing pause, planned breaks) and applies the daily send window: a send that would land outside the window holds until the next opening, so the duration, the label (`hold 13h 00m`) and the projected finish clock (`Ends ~tomorrow 09:00.`) are honest. The ETA subtracts the window and the gap already ticking toward the next send, and the runway, ETA and preflight re-plan when the minute moves. Fixed: a gap that crossed the window close let one send go out outside the window; the window is checked again right before every send.
- **Legit jitter**: TIMING has `LEGIT JITTER` (±% of the Legit delay, 0 to 50, default 0 = fixed). `core.nextGap` moves each gap inside ±jitter% of the delay, never below the 1 s floor; the mode hint reads `10s delay ±20%`, the runway detail names the spread, and the plan/ETA keep the base delay (the mean). Saved with the config; no new storage key, no API call, no token.
- Docs: README, `docs/ROUND71.md` and `docs/VERIFY.md` section 25. Tests: `tests/round71.test.js` and `tools/round71-check.js` (headless Chromium, fake clock and 1920/1366/360 layout).

## 1.13.0 - 2026-12-16

- **Preflight**: COMPOSE shows a flat plan card under the readiness rail before Start. It reads the saved form and names the mode (dry run / live), planned sends (capped by the run limit), estimated duration, send-window state and the notes that matter: lines over 1800 chars, repeated lines, mass mentions that will be neutralised, slowmode above the Legit delay, a window hold with its opening time, and a run capped at the send limit. The left edge and label go green (`all clear`), amber (`N notes`) or neutral (`no queue`); no new storage key, no API call and no token.
- **Export recent runs**: the RECENT RUNS card has an `export csv` button that downloads `discord-spammer-runs.csv` with `finished_at,outcome,sent,failed,mode` from the saved rows (newest first, ISO timestamps, dry run / live). Empty history shows a notice instead of an empty file; no token is included.
- Docs: README, `docs/ROUND70.md` and `docs/VERIFY.md` section 24. Tests: `tests/round70.test.js` and `tools/round70-check.js` (headless Chromium, download check and 1920/1366/360 layout).


## 1.12.0 - 2026-12-16

- **Send window**: TIMING has `send from` and `send until` (HH:MM local, both needed), with a note under them. `core.windowRange`, `core.inSendWindow`, `core.nextWindowOpen` and `core.windowText` decide it: an overnight window (22:00 to 06:00) wraps midnight, and a half-filled or equal pair is off. Outside the window a run shows `WAITING`, keeps the opening time in NEXT IN, writes one log line and the notice, and resumes by itself when the window opens. Pause and Stop still work and the held time is added back to the run time cap. Saved as `windowFrom` / `windowTo`; no new storage key, no extra API call, no token.
- **Spintax**: `renderTemplate` expands nested `{a|b|c}` choices before the token step (`{hi|hello} {there|friend}`, `{a|{b|c}}`), depth 8; `{pick:...}`, `{n}` and json braces are unchanged. `core.countVariants(text)` counts the different texts a line can produce (nested groups add, separate groups multiply, cap 100000) and `queueBoard().variations` totals the queue; the queue line reads `3 in queue · 12 variations` when there is more than one. A `spintax` insert button drops `{a|b}` at the caret.
- **Themes panel**: TIMING shows a themes panel with three swatches (night, rgb, paper). The pressed swatch carries the accent border, the rgb swatch runs its own rainbow strip with a `transform: translateX` keyframe so the preview really cycles, transitions stay on transform/background at 160 ms and `prefers-reduced-motion` stops the strip and the lift. The head `themeToggle` cycle and the saved pick stay as they were.
- **Check update**: CHECK has a `Check update` button that runs the update pass on demand: the update bar with the short changelog line of the offered version, or `You are on the latest version (vX.Y.Z).` Fixes a real bug behind it: `DOCTOR.updateText` was never exported, so the update bar threw when it went to read the changelog note and always fell back to the plain install line.
- **Build check**: `tools/build.js` normalises CRLF in the sources and in the built file before comparing, so a fresh Windows checkout with `core.autocrlf` no longer fails `npm run check` as stale.
- Docs: README, `docs/ROUND69.md` and `docs/VERIFY.md` section 23. Tests: `tests/round69.test.js` and `tools/round69-check.js` (headless Chromium, fake page clock).

## 1.11.0 - 2026-12-16

- **Match slowmode**: `core.slowmodeMatch(slowmode, config)` returns the slowmode capped at `LIMITS.maxLegitDelay` (3600) when Legit is shorter, else 0 (Rage, no slowmode, already slow enough or at the cap). After **Check channel**, TIMING shows a strip with the warning and `match slowmode`; one click sets and saves the delay, hides the strip and clears the warning. Above the cap the notice says 429 waits still apply.
- UI: a flat bordered strip in the panel's card colour, lowercase label, 28 px button with a 160 ms transform/background transition and a reduce-motion rule. No new API calls, no new storage and no token in it.
- Docs: README, `docs/ROUND68.md` and `docs/VERIFY.md` section 22. Tests: `tests/round68.test.js` and `tools/round68-check.js` (headless Chromium, stubbed channel route).

## 1.10.0 - 2026-12-15

- **Slowmode check**: `Check channel` reads `rate_limit_per_user` from the channel object. The checked line under the fields names it (`#general · slowmode 5 s · channel ready`), and the notice says `Slowmode 5 s.` or, in Legit when the delay is shorter, `Slowmode is 5 s; legit delay is 3 s.` A live run that starts with too short a delay also writes that warning to the log. **Check my setup** shows the slowmode on the Send channel row and warns when the Legit delay is below it; Rage waits on `retry_after`, so it never warns. The slowmode value is clamped to Discord's 6-hour cap.
- **Dedupe queue**: a `dedupe queue` button in the queue tools drops repeated lines from MESSAGES in one click, keeping the first copy and the original order. Fenced blocks stay whole and count as one row, the same rule the duplicate warning uses. With no repeats the notice says `Every line is different.`; otherwise it says `Removed N duplicate line(s).` and the board, next up, repeats and budget repaint.
- Docs: README updated with both features; `docs/ROUND67.md` and `docs/VERIFY.md` section 21 added.
- Tests: `tests/round67.test.js` covers the helpers, the API slowmode read, the doctor row and the panel contract; `tools/round67-check.js` proves both features in headless Chromium.

## 1.9.0 - 2026-12-15

- **Run time cap**: TIMING has `run time cap` in minutes (0 = off, 1 to 1440), saved with the config. The deadline counts from the real run start, so a scheduled start or a start delay does not eat it. A run that reaches the cap stops as `STOPPED` with `Stopped after N min.` in the log and a Stopped receipt; a gap longer than the time left is cut to the deadline. `repeat 0` runs now have a hard stop that does not depend on the 2000-send safety cap.
- **Recent channels**: the last five channel IDs that were checked or started stay in this browser, newest first, as chips under CHANNEL ID with the name Discord returned (`#general`). One click fills the channel ID, moves that channel to the top and marks the chip current; the list survives a reload, never holds the token, and is locked while a run or a scheduled start is active. It lives in `ds.channels.v1`.
- Docs: README updated with both features; `docs/ROUND66.md` and `docs/VERIFY.md` section 20 added.
- Tests: `tests/round66.test.js` covers the helpers and the panel contract; `tools/round66-check.js` proves both features in headless Chromium with a fake page clock.

## 1.8.0 - 2026-12-15

- **Queue row remove**: each row of the queue board has a `×` button. It removes that line from MESSAGES and repaints the board, next up, repeats and budget. Multi-line fenced blocks stay whole; focus moves to the next remove button or the textarea. The button has a 140 ms hover/press with reduce-motion off.
- **Import/export queue**: `import queue` reads `.txt` (one message per line, fences whole) and `.csv` (first column, RFC-4180 quoting, optional header, BOM/CRLF). `export queue` downloads `discord-spammer-queue.txt`. Bad files show a clear error and leave the composer untouched.
- **Scheduled start**: `start at` (HH:MM local, empty = now) in TIMING. A valid time enters `SCHEDULED` with a live countdown in the run monitor and `Cancel start`; a passed time rolls to tomorrow. The worker clock starts the run at the target time, and dry run stays dry.
- **Skip repeats for 60 s**: on by default for live sends. The same line to the same channel inside 60 seconds is skipped with a `skipped repeat` row state and log line. Dry run never records or skips; turning the switch off restores the old behaviour. The record lives in `ds.repeats.v1` and never holds the token.
- Docs: README fixes the theme list (`night, rgb, light`) and the retry failed bullet; `docs/ROUND65.md` and `docs/VERIFY.md` section 19 added; renders refreshed.
- Tests: `tests/round65.test.js` covers the helpers and panel contract; `tools/round65-check.js` proves all four features in headless Chromium with a fake page clock.
## 1.7.0 - 2026-12-15

- **Log filter**: the Log tab has `show` chips (`all`, `sent`, `failed`, `info`) with a live `shown of total` count; the choice is saved across reloads and a filter with no rows says so. `failed` groups real errors and retry warnings.
- **Queue line status**: each row of the queue board now shows its state for the current run: `sending`, `sent`, `dry` or `failed`, with a 140 ms fade and reduce-motion off. The map clears when a new run starts.
- Tests: `tests/round64.test.js` covers `filterLog` and the markup/CSS contract; `tools/round64-check.js` proves both features and clear log in headless Chromium with a live run (one 403, two sent).

## 1.6.0 - 2026-12-15

- **Pause after N sends** in TIMING: 0 is off, 1 to 500 pauses the run at every Nth successful send while more lines are left. The state shows PAUSED, the notice says `Paused after N sends. Press Resume.`, Resume continues with the next line and Stop ends the run without sending more.
- Fix: clicking Start no longer leaves the old DONE state on screen during the channel check, and Stop pressed while the channel check is running cancels the start instead of launching the run.
- Tests: `tests/core.test.js` covers the new limit and its bounds; `tools/round63-check.js` proves pause/resume/stop in headless Chromium with three live lines; `tools/discord-check.js` (retry after a 500) is green again.

## 1.5.9 — 2026-12-15

- **Stop after failed sends** is now a setting in TIMING: 1 to 10, default 3 (it was a fixed 3). A run with a live token or channel problem stops after exactly that many failed sends and says so in the log.
- **Next up fills the template**: the preview shows the next line as it will leave, with `{n}`, `{i}`, `{total}`, `{cycle}`, `{time}`, `{date}`, `{random}` and `{pick:...}` already filled for the next send, and mass mentions stripped like a real send. Character count follows the filled text.
- Tests: `tests/core.test.js` covers the new limit and its bounds; `tools/round62-check.js` checks both features end to end in headless Chromium (tokens filled, limit saved across reload, 4 queued lines stop after 2 failed POSTs).

## 1.5.8 — 2026-12-15

- **RGB skin**: the theme button now cycles dark → rgb → light. The rgb skin keeps the dark palette and drives its accent, 1 px frame, logo and title from one registered `--ds-hue` that animates 0–360 in 12 s. Under reduce-motion the hue holds still at 160. The picked skin is saved.
- **Export log**: the Log tab has an `Export log` button that downloads `discord-spammer-log-YYYY-MM-DD-HHMM.txt` with the same time, kind and text lines as Copy log. No config, no token. An empty log shows a clear notice instead of an empty file.
- Tests: `tests/round61.test.js` covers the cycle, the hue contract and `formatLog`; `tests/theme.test.js` now expects the three skins.

## 1.5.7 — 2026-12-15

- **Retry failed**: a send that fails keeps its line, the receipt offers `retry failed · N`, and one click puts only those lines back in the composer. The token stays out of the receipt and the log.
- A failed line is spent: the run moves to the next message instead of retrying the same one until the three-failure stop.

## 1.5.6 — 2026-12-15

- The panel opens dark on every machine, light OS or not; the light theme stays one click away and a picked theme is kept.
- Add **Run again** to the run receipt: the same queue starts again without retyping it.
- Fix a stuck run: a pause during a retry or a rate-limit wait ended the loop and left the panel on a dead state. Resume now finishes the same run.
- Redesign the panel: 10 px lowercase labels, 14 px body, tabular numbers, 38 px controls, one lighter card surface and 160 ms hover and press with reduce-motion.
- Full-page renders at 1920x1080 and 1366x768 in docs/renders.

## 1.5.5 — 2026-12-15

- Add **Recent runs**: the panel keeps the last five runs (sent, failed, dry run or live, finish time) across reloads, with a **Clear** button. The list never stores or shows the token, and the core trims bad rows and caps the length.
- Make the recent-runs rows tabular and monospaced; an error run reads in the warning colour. The button has a short hover lift and a press, and it stops moving with reduce-motion.
- Add core tests for the history cap, bad rows and the one-line row text; 107 tests pass.
- The update note now reads the changelog entry of the version on offer, not the newest heading; a release without an entry still falls back to the top one. 108 tests pass.

## 1.5.4 — 2026-12-14

- Add **Queue repeats**. The board counts extra copies of a line and names the first pair, for example `1 repeat · Line 3 repeats line 1`. A repeated line sends the same message twice, so it is a warning.
- Add **Queue repeats** to **Check my setup**, with the same rule.
- Split the panel frame out of `src/ui.js`: `src/ui-shell.js` owns the flat stylesheet and the markup, `src/ui.js` keeps state, paint and the run loop. The build order and the 360 px layout stay the same.
- Make queue rows easier to scan and the readiness words bolder.
- Add core, doctor and Chromium checks for repeats. The panel header, the bundle and `package.json` all say 1.5.4.

## 1.5.3 — 2026-12-14

- Fix the panel version. The 1.5.2 build still said `1.5.1`, so the header showed the wrong version and the update notice never cleared. The header now says `1.5.3`.
- Add a test that ties the panel version to `package.json`, so a release cannot ship a stale label again.

## 1.5.2 — 2026-12-14

- Add a **Next up** preview under the queue budget. It shows the next line, its character count, the line number and the repeat pass. An empty queue or a spent run limit shows a word state, not a made-up line.
- Add **Next up** to **Check my setup**, with the same rule. It never includes the token.
- Make the sent count and the budget numbers larger, so the count reads first at 360 px.
- Add core, doctor and Chromium checks for the preview. Update README, VERIFY and ROUND57.

## 1.5.1 — 2026-12-14

- Add a **queue budget** band to the run monitor. It compares the queue size, the run limit and the busiest planned minute, with the named states `no queue`, `fits`, `hot pace` and `over limit`. It adds no request and never includes the token.
- Add **Queue budget** to **Check my setup**, with the same rule as the band.
- Make the narrow layout real: at 360 px the panel fits with no sideways scroll and no overlap. Add a 360x800 Chromium capture and a layout check that fails on scroll or overlap.
- Fix the preview fixture label that pushed the page to 391 px at 360.
- Add core, doctor and browser tests; 81 tests pass. Update README, VERIFY and ROUND56.

## 1.5.0 — 2026-12-14

- Add a **run receipt** after every run. It shows sent, failed, average rate, elapsed time, the channel, the mode and the reason. **Copy receipt** copies a short text with no token; **Dismiss** hides the card.
- Add a `RUN MONITOR` head, a safe/live band, a 404 px flat card and text-only header and transport controls. At 360 px the receipt uses two columns and the buttons stay at least 26 px tall.
- Add **Last run** to **Check my setup**. The doctor row shows the receipt counts and result and never includes the token.
- Add the run receipt, its copy and the Last run row to the Chromium check. Add core and doctor tests; 79 tests pass. Update README, VERIFY and ROUND55.
- Keep the 1.4.1 light-DOM mount, boot guard, retry, auto token, presets, worker clock and dry-run default.

## 1.4.2 — 2026-12-13

- Parse the message box once per edit. The form, the queue board, the readiness rail and the run count share one parse, cached by the textarea value.
- Cache the queue count by text, order, repeat, run limit and pace. A repaint no longer rebuilds the queue.
- **Start** ignores a second click while the live channel check is still waiting on the API.
- A run that throws cleans up the worker clock, the keep-awake audio, the next-send time and the API flag before it paints the error.
- `planPeak` uses a two-pointer sliding window, O(n) instead of O(n²) on a 500 send plan.
- The end sound reuses the keep-awake `AudioContext` and closes the one it owns.
- An unclosed fenced block drops its trailing blank lines before it becomes one message.
- The minimized idle panel only updates the clock; the pace meter refreshes on the run tick.

## 1.4.1 — 2026-12-14

- Fix the panel that did not appear on Discord. The main mount is a normal container in `body` with prefixed CSS and its own id. Shadow DOM is only an option.
- Add a boot guard. A mount error paints a small panel with the error text and **Copy error**, and writes the error to the console with the `[Discord Spammer]` prefix.
- Wait for a channel path and the Discord app root with a MutationObserver and a 15 second top. A history hook starts the panel when a channel opens after the page load. No boot interval is left running.
- Add `https://*.discord.com/channels/*` to `@match`.
- Retry a network or 5xx send twice with a short wait. The run does not freeze and still stops after 3 failed sends.
- Add a Chromium test on a fake `discord.com/channels/111/222` page with `#app-mount`, global CSS, light DOM, typing, Backspace, paste, dry run, retry and no unexpected console error. Add a late-channel `pushState` check and a clean-load test that fails on `SyntaxError`.
- Add `npm run check:release` for unit checks plus both Chromium checks.
- Keep the worker clock, silent AudioContext, `nextAt` catch-up, fetch fallback, keyboard guard, presets, repeat 0, dry run, DM block, 429 wait and **Use open channel**.

## 1.4.0 — 2026-12-14

- Keep the queue running when the tab is hidden. A Web Worker owns a 250 ms clock and posts each tick to the page. The page no longer pauses on `visibilitychange`.
- Keep the page active with a silent AudioContext at gain 0. It starts on Start and closes on Stop.
- Store `nextAt` in the scheduler. A late tick sends one message and sets the next time from now, so a late tab catches up without a burst above the rate cap. No `requestAnimationFrame` is used.
- Fall back to a one second fetch when the worker cannot start. The same tick runs from the fetch path.
- Add a flat queue board, a readiness rail and a light DOM fallback. Keep keyboard input, paste cleaning and **Use open channel**.
- Test the hidden state in Chromium: the run stays out of PAUSED, the worker reports ticks and the queue finishes.

## 1.3.3 — 2026-12-13

- Guard the fields on window capture for `keydown`, `keypress`, `keyup`, `paste`, `cut` and `input`. A Discord document capture handler can no longer cancel a key before it reaches the field. The 1.3.2 shadow shell guard stays as the second line.
- Add real Ctrl+V, Ctrl+C and Ctrl+X checks with the system clipboard, and a document capture handler, to the Chromium suite.
- Keep the 1.3.2 paste cleaning and **Use open channel**.

## 1.3.2 — 2026-12-13

- Fix keyboard input in every panel field. The panel stops key, paste, cut and input events at the shadow shell before Discord sees them. It does not call `preventDefault`, so typing, Backspace, Ctrl+A, Ctrl+C, Tab, cut and paste work again.
- Read pasted text in the panel. The channel field keeps digits only, the message box keeps line breaks, and the token field loses whitespace.
- Add **Use open channel**. It reads the open channel ID with `channelFromPath` and fills the channel field. A direct message is refused.
- Add a Chromium check with a hostile document key handler: type, Backspace, Ctrl+A, Ctrl+C, Tab, multiline paste and channel ID paste. 71 unit tests pass.

## 1.3.1 — 2026-12-13

- Show a real messages-per-minute value from a 60 second sliding window. Old marks drop off, and a `429` wait is not a send and does not raise the value.
- Put the presets in one full-width column with a search field. The art stays whole at 360 px and at 1400 px, with no clipped letters and no horizontal scroll.
- Add **Browser storage**, **Preset data** and **Update source** to **Check my setup**. The storage test writes one key and removes it.
- Add 5 tests for the rate window, the preset search and the new setup rows. 70 tests pass.
- Show **made by ezur** in the panel header.

## 1.3.0 — 2026-12-13

- Add **auto token**. A document-start hook saves the first `authorization` header from `fetch` and `XMLHttpRequest`, and a same-origin iframe reads `localStorage.token` and `.tokens` as the backup.
- Show **Token detected** with the time, add **Detect again**, and make **Clear saved** remove the detected token too. A token must have three dot-separated parts.
- Add **Legit** and **Rage** modes. Legit uses a delay of 1 second or more, default 3. Rage has no delay, waits on a `429` without counting a failure, and shows real messages per minute.
- Keep dry run on load, block DMs, stop after 3 failures and keep a cap. The cap is 200 in Legit and 500 in Rage.
- Make **repeat 0** run until Stop, with a 2000-send safety cap. The field label says `0 = until Stop`.
- Add a **PRESETS** tab with 36 short pieces from messletters categories: dividers, frames, stars, arrows, spacers and block text. Multi-line pieces use a code block, every line is 40 columns or fewer, and EZUR is a block. Add **Send random order**.
- Add an **Update** bar that reads `@updateURL`, compares the remote version and shows a download link only when it is newer.
- Add 18 tests: repeat 0, modes, live rate, fenced messages, token hooks, iframe quoting, JSON map, invalid token, redaction, presets and update check. 65 tests pass.
- Update README, VERIFY, the Chromium check and the panel screenshot.

## 1.2.0 — 2026-12-13

- Send by Discord API v9 with a **Channel ID** and a **token**. The target channel does not need to be open.
- Save both in this browser under `ds.api.v1`, with **Show** and **Clear saved**.
- Keep the token in the `Authorization` header only. It is never in the URL, the log, the panel text or the repo.
- Add **Check channel**: `GET /channels/{id}` shows the name and blocks direct messages.
- Add a red start gate for a missing token or a bad Channel ID. A live run checks an unchecked channel type before the first send, so a DM channel ID cannot receive a message.
- Wait for `retry_after` on a `429` without counting it as a failure. Name `401` as token expired and `403` as no permission.
- Log each try with channel, time, result and message. A 401 or 403 is also shown in the panel notice.
- Add 8 API tests: header request, 429 wait, dry-run no call, start gate, live channel check, 401/403, channel name and bad ID. 47 tests pass.
- Update README, VERIFY, the Chromium check and the CHECK report.

## 1.1.3 — 2026-12-13

- Add **PACE**: real sends in the last 60 seconds as twelve bars, next to the planned peak minute. A local soft cap of 20 per minute turns the bars red; the panel says it is not a Discord limit.
- Add a pace row to CHECK, with the plan peak and the same local cap.
- Cut the built userscript from 88,531 to 78,289 bytes. The build minifies the CSS and drops indentation and blank lines; the source stays readable.
- Add tests for the pace window, the empty state, the soft cap and the planned peak. 38 tests pass.
- Update README, VERIFY, RESEARCH-R52 and the Chromium check.

## 1.1.2 — 2026-12-13

- Add **RUNWAY**: a real plan of the current queue with sends, breaks and total time.
- Add **HOLD**: pause at the next safe point when the tab is hidden. The switch is on by default and never auto-resumes.
- Make the CADENCE chart accessible and useful: low, last, peak, bar titles and a full text summary.
- Add keyboard control to the tabs: Left/Right Arrow, Home and End with a roving tab index.
- Add the safety mode to CHECK and a next-step line for the first problem.
- Update the browser checks, tests and VERIFY guide. 32 tests pass.

## 1.1.1 — 2026-12-13

- Test the GitHub release check through fetch and Tampermonkey paths.
- Correct the banner: one on-demand release check, no chat data.

## 1.1.0 — 2026-12-13

- Add **CHECK**: a read-only setup report for installed version, newer release, browser, channel, queue and last error with a cause.
- Add **CADENCE**: a flat chart of the last 12 real gaps between sends, with the average.
- Ask GitHub for the latest release from Tampermonkey, with a 4 second timeout and a clear failure cause.
- Cover the saved-data doctor, version comparison, error causes and cadence with 10 new tests.

## 1.0.1 — 2026-12-13

- Keep live mode off after reload and pin a run to the channel path.
- Hold the remaining gap while paused.

## 1.0.0 — 2026-12-13

- First release: queue, templates, dry run, themes, log, import and export.
