# Round 1.46.0 - Auto-update: what the docs and tools say

Date: 2026-12-22. Scope: check the existing update flow, fix what is broken,
and make the userscript update from GitHub releases without manual steps.
Sources checked before the design:

| Source | What it says | What we took |
| --- | --- | --- |
| Tampermonkey docs, `@updateURL` and `@downloadURL` - https://www.tampermonkey.net/documentation.php | `@updateURL` is the file the manager reads to check `@version`; `@downloadURL` is the file it installs when the version is newer. A `@version` tag is required. | Point `@updateURL` at the release `.meta.js` asset and `@downloadURL` at the release `.user.js` asset. Both are stable `releases/latest/download/...` links. |
| Tampermonkey docs, `@connect` - https://www.tampermonkey.net/documentation.php?q=connect | Both the first URL and the final URL of a GM request are checked. A domain entry also covers its subdomains. | Add `@connect github.com`, `@connect release-assets.githubusercontent.com` and `@connect objects.githubusercontent.com` so the release asset and its redirect work through GM. |
| Tampermonkey issue #2298 - https://github.com/Tampermonkey/tampermonkey/issues/2298 | A new `@connect`, an update URL change or a downgrade asks for one confirmation. Simple updates can install without a prompt when "Don't ask me for simple script updates" is on. | Keep the update source stable. Note in the README that the first update after 1.46.0 may ask once because the update URL and connect list change. Never offer a downgrade. |
| Tampermonkey issue #914 - https://github.com/Tampermonkey/tampermonkey/issues/914 | "Don't ask me for simple script updates" skips the prompt for small updates; major changes still show the dialog. | The manager's own auto-update is the zero-click path. The panel bar is the visible copy with a verified install button. |
| Tampermonkey changelog 5.6.6242 - https://www.tampermonkey.net/changelog.php | New "inline" install mode; update checks are decoupled from the update step. | Do not rely on a blob download to trigger an install. Open the real `.user.js` release URL so the manager catches it. |
| GolyBidoof/dokuha-userscript RELEASING.md - https://github.com/GolyBidoof/dokuha-userscript/blob/main/RELEASING.md | Use `releases/latest/download/...` assets, not a raw branch: unpublished work must not become an update. A manager only re-reads a script when `@version` changes. | Ship updates as releases with a version bump. Keep raw main only as a last fallback for old installed copies. |
| warthurton/userscripts CONTRIBUTING.md - https://github.com/warthurton/userscripts/blob/main/CONTRIBUTING.md | Standard layout: `@updateURL` -> `<name>.meta.js`, `@downloadURL` -> `<name>.user.js`, both under `releases/latest/download/`. | Build and upload `discord-spammer.meta.js` next to `discord-spammer.user.js`. |
| Stack Overflow, "Why is usage of the downloadURL & updateURL keys called unusual" - https://stackoverflow.com/questions/38023717/ | The manager downloads the update URL first for `@version`, then the download URL for the script. | Keep the meta file small (header only) and the full script in the `.user.js` asset. |
| GitHub REST API, "Get the latest release" - https://docs.github.com/en/rest/releases/releases | `GET /repos/{owner}/{repo}/releases/latest` returns the tag, body and assets. Each asset has `browser_download_url` and a `digest` (`sha256:...`). | Keep the API as the primary check. Use the asset digest first and `SHA256SUMS.txt` as the fallback. |
| Jumpstile/teknoparrot-manager PR #56 - https://github.com/Jumpstile/teknoparrot-manager/pull/56 | GitHub's native asset digest avoids a sidecar file that can go stale. It proves the bytes match what GitHub stored, not that the repo is trusted. | Prefer the API digest. When both the digest and `SHA256SUMS.txt` exist, they must agree or the install stops. |
| INK-Q/agy-fast PR #192 - https://github.com/INK-Q/agy-fast/pull/192 | A checksum asset error must fail closed, not fall through to an unverified install. | No hash, no install. A failed checksum download with no API digest stops the install. |
| Violentmonkey issue #1673 - https://github.com/violentmonkey/violentmonkey/issues/1673 | GitHub release asset links redirect (302) to `objects.githubusercontent.com` / `release-assets.githubusercontent.com`. | Allow the redirect hosts in `@connect` and follow the redirect in GM. |
| The Update Framework, Security - https://theupdateframework.io/docs/security/ | Rollback attacks, mix-and-match attacks and endless data attacks are the classic update failures. Clients must enforce version state and fail closed. | Only offer a newer version, never downgrade, cap the download size, check the file version and full userscript shape, and keep the last good answer on a failed check. |
| CMU SEI, "Secure Software Updates" - https://www.sei.cmu.edu/blog/secure-software-updates/ | Use SHA-2 or SHA-3, not MD5/SHA-1. Verify before use. Fail closed and leave the old install in place. | SHA-256 only. A bad hash, wrong version or bad file leaves the installed script and all settings untouched. |
| MDN, CORS - https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS | `api.github.com` sends `Access-Control-Allow-Origin: *`; GitHub release asset links do not. | Keep the API first for plain fetch. Use GM for the release asset fallback. |

## What was broken before

1. **Chunk offsets used string length, not bytes.** The built script has 649
   non-ASCII characters (385,746 bytes but 384,645 UTF-16 units). `downloadRange`
   used `text.length` as the next `Range` start, so every chunk after the first
   started too early, duplicated bytes and broke the SHA-256. The Install button
   could never verify the real release.
2. **Install saved a file instead of updating.** `installUpdate` made a blob URL
   and clicked `<a download>`. That saves `discord-spammer.user.js` to Downloads;
   Tampermonkey does not catch a blob download as an install. The notice said
   "Confirm the install in Tampermonkey", but no install page opened.
3. **The header updated from raw `main`, not from a release.** `@updateURL` and
   `@downloadURL` pointed at raw main. Unreleased commits could become an
   update, and the release tag was not the source of truth.
4. **The fallback could not install.** When the API failed, `readUpdate` returned
   a raw script with no digest and no `SHA256SUMS.txt` URL, so Install always
   failed with "no published SHA-256".
5. **No version or shape check.** A release asset with the right hash but the
   wrong `@version`, or a metadata-only `.meta.js` file, would pass the hash
   check.
6. **No cache.** Every reload called GitHub again; a failed check had no last
   good answer to keep.

## Decision for 1.46.0

- Build `discord-spammer.meta.js` and `SHA256SUMS.txt` (both files) from
  `tools/build.js`; `--check` verifies all three outputs.
- Header: `@updateURL` -> release `.meta.js`, `@downloadURL` -> release
  `.user.js`, plus the redirect hosts in `@connect`.
- `doctor.js`: byte-safe Range download (raw bytes, decode once), 4 MiB cap,
  HTTPS only, digest vs `SHA256SUMS.txt` cross-check, `@version` and full
  userscript check, fail closed on every missing or wrong piece.
- `ui.js`: cache the last good answer for 5 minutes, keep the bar on a failed
  check, and after a verified download open the release `.user.js` URL in a new
  tab so Tampermonkey shows its update page.
- Rollback rule: never move or delete a release tag. If a release is bad,
  publish a new higher version. Clients never downgrade.

## Not verified

- No live GitHub or Discord request was made. Tests use mocked release JSON,
  mocked byte-range responses and a mocked `window.open`.
- Tampermonkey's own update prompt was not clicked in a real browser profile;
  the browser check only proves the panel opens the release URL after the hash
  and version pass.
