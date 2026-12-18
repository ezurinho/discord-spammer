# Round 86 - message templates, scheduled start line, update check via the API

## What changed

- `src/core.js`: `normalizeTemplate`, `normalizeTemplates`, `templateFind`, `saveTemplate`, `removeTemplate`, `templateLine`, `startDelay`; `normalizeConfig` carries `templates` and the active `template` and fills `messages` from it.
- `src/doctor.js`: `readUpdate` asks `api.github.com/repos/ezurinho/discord-spammer/releases/latest` first, returns the matching asset URL (`discord-spammer.user.js`), the first release body line as `notes` and the asset `digest`; `updateText` retries up to 3 times; `latestFromJson` reads `version`, `assetUrl`, `digest`, `notes`; `sha256Hex`, `checksumFor`, `verifyChecksum` added.
- `src/ui.js`: template picker wiring (`paintTemplates`, `applyTemplate`, `saveTemplateFromQueue`, `deleteTemplateFromQueue`), `#startLine` painted in `summary()`, update note uses the API note when present.
- `src/ui-shell.js`: `tpl-row` picker markup and CSS, `start-line` style.
- `tests/round86.test.js`, `tools/round86-check.js`, renders `docs/renders/panel-round86-{1920x1080,1440x900,390x844}.png`.

## Why the update check changed

GitHub release asset URLs (`github.com/<owner>/<repo>/releases/latest/download/<file>`) answer without
`Access-Control-Allow-Origin`, so a userscript `fetch` from discord.com fails and no update bar shows.
`api.github.com/repos/<owner>/<repo>/releases/latest` answers with `Access-Control-Allow-Origin: *`, so it is
the primary source now. `raw.githubusercontent.com/.../main/discord-spammer.user.js` also sends `*` and stays
as the fallback.

## Sources

- GitHub Docs, "REST API endpoints for releases" (`GET /repos/{owner}/{repo}/releases/latest`, asset fields `browser_download_url`, `digest`).
- MDN, "Cross-Origin Resource Sharing (CORS)" and Fetch API `Request.cache`.
- Discord API docs, "Rate Limits" (existing pace and retry rules unchanged).
