# Round 104 - Auto-update from GitHub releases

Date: 2026-12-22. Scope: fix the existing update flow and make the userscript
update from GitHub releases. No new Discord request, no token read, no change
to sends, timing or the queue.

## What changed

- `tools/build.js`:
  - Header: `@updateURL` -> `releases/latest/download/discord-spammer.meta.js`,
    `@downloadURL` -> `releases/latest/download/discord-spammer.user.js`.
  - `@connect github.com`, `@connect release-assets.githubusercontent.com`,
    `@connect objects.githubusercontent.com` for the release asset redirect.
  - Build writes `discord-spammer.user.js`, `discord-spammer.meta.js` and
    `SHA256SUMS.txt` (hashes for both files). `--check` verifies all three.
- `src/doctor.js`:
  - `downloadRange` reads raw bytes (`responseType: 'arraybuffer'` in GM,
    `arrayBuffer()` in fetch) and decodes once at the end. Byte offsets are
    real byte counts, so the 649 non-ASCII characters in the script no longer
    corrupt chunked downloads. Cap: 4 MiB.
  - `downloadUpdate` requires HTTPS, checks the API digest against
    `SHA256SUMS.txt` when both exist, and requires the file to be a full
    userscript with the `@version` the release names. No hash, no install.
  - `readUpdate` uses the release API first, derives the asset and sums URL
    from the tag when the asset list is missing, and on fallback reads the
    release `.meta.js` (or old raw main) and derives `SHA256SUMS.txt` next to
    the download URL.
  - New helpers: `httpsUrl`, `releaseAssetUrlFor`, `sumsUrlFor`,
    `scriptVersion`, `isFullUserscript`, `UPDATE_MAX_BYTES`.
- `src/core.js`:
  - `UPDATE_URL` points at the release `.meta.js`; `UPDATE_TTL` is 5 minutes.
  - `parseUpdateCache` / `updateCacheRecord` keep only the fields the bar
    needs (no token, no script text) and reject junk or a bad version.
- `src/ui.js`:
  - The last good check is cached in `ds.update.v1`; a reload inside 5 minutes
    reuses it, and a failed check keeps the last known newer version.
  - After a verified download, **Install** opens the release `.user.js` URL in
    a new tab so Tampermonkey catches it and shows its update page. The old
    blob download only saved a file and never updated the script.
  - The bar note and notice say what happened: hash verified, update page
    opened, or the exact reason the install stopped.
- `src/ui-shell.js`: default bar note is `Press Install to verify the SHA-256
  and update.`
- `tests/round104.test.js`: offline mocks for the API, the `.meta.js` fallback,
  byte-range chunks with non-ASCII text, digest/sums/version/shape checks,
  cache rules and the panel wiring.
- `tools/round104-check.js`: real Chromium check on `preview.html` with mocked
  GitHub routes and a stubbed `window.open` (newer release, verified install,
  wrong hash, version mismatch, cache paint, renders 1920/1440/390).
- Research: `docs/research/round-1.46.0.md`.

## Rollback and fail-closed rules

- Never move or delete a release tag. If a release is bad, publish a new
  higher version. The panel only offers a version newer than the running one,
  so a downgrade never happens by itself.
- A missing hash, a wrong hash, a digest that disagrees with `SHA256SUMS.txt`,
  a wrong `@version`, a metadata-only file, a non-HTTPS URL or a file over
  4 MiB stops the install and leaves the installed script and all data alone.
- A failed check never hides a newer version already seen.

## Verification

- `npm test` (all unit tests, including `tests/round104.test.js`).
- `npm run check` (build check for user.js, meta.js and SHA256SUMS.txt, syntax
  check, all unit tests).
- `node tools/round104-check.js` and `node tools/round97-check.js` in headless
  Chromium with mocked routes (no real network).

## Not verified

- No live GitHub or Discord request was made.
- The real Tampermonkey update dialog was not clicked; the browser check proves
  the panel opens the release `.user.js` URL after the hash and version pass.
