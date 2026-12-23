# Round 112 - file attachments (1.54.0)

Date: 2026-12-23.

This round adds file attachments. A message can now carry up to 10 files with
its text, and a forum thread starter can carry files too.

## What was missing

- The panel could send text, replies, TTS, crossposts and forum threads, but
  it could not send an image or a file.
- Discord messages often carry a screenshot or a small file with the text.
- The send path always used a JSON body, so there was no multipart upload.

## File picker

- COMPOSE has an `ATTACHMENTS` box under the message box. The file input
  takes multiple files. The hint reads
  `optional · up to 10 files · 20 MiB each · 25 MiB total`.
- Each selected file shows its name, its size and a `×` remove button. A
  `clear files` button empties the list.
- The list is held in memory only. It is not saved in the config, not in
  localStorage and not in the token store. A reload clears it.
- `api.checkFiles` checks the list: up to 10 files, 20 MiB per file and 25 MiB
  in total. A bad list shows a short notice and is not added.
- `core.formatBytes` prints short sizes (`5 B`, `1.5 KB`, `2 MB`).

## Multipart send

- `api.buildBody` builds the JSON body shared by a plain send and an upload:
  `content`, `nonce`, `enforce_nonce`, `message_reference`, `tts`,
  `allowed_mentions` and `flags`.
- `api.buildUploadRequest` builds a `FormData` body with `payload_json` and
  `files[0]`, `files[1]`, and so on. Each file keeps its own name. The
  request has the token in the Authorization header and no `Content-Type`
  header, so the browser sets the multipart boundary.
- `api.send` uses the upload request when `files` is a non-empty list and
  keeps the JSON request when it is empty. A dry run still makes no request.
- `api.createForumThread` uses the same multipart shape when files are
  selected, so the first queue line can start a thread with a file.
- `boot.send` passes the frozen file list to `api.send`.
- The run freezes the file list at Start, so adding or removing files during a
  run cannot change what later sends carry.

## Preflight and receipt

- The preflight adds `sends N attachment(s)` when files are selected.
- The receipt text adds `Attachments: N file(s)` when files are selected.
- The receipt note adds `N file(s)` when files are selected.

## Tests and renders

- `tests/round112.test.js`: unit and source checks for every item above.
- `tools/round112-check.js`: offline Chromium check with mocked routes
  (file picker, size text, remove, clear, bad file guard, multipart send,
  forum thread with a file) and renders at 1920, 1440 and 390 px plus the
  attachment list and the attachment preflight.
- Renders: `docs/renders/panel-round112-1920x1080.png`,
  `panel-round112-1440x900.png`, `panel-round112-390x844.png`,
  `panel-round112-attach-1440x900.png`,
  `panel-round112-preflight-1440x900.png`.
- Research: `docs/research/round-1.54.0.md`.
- Manual checks: `docs/VERIFY.md` section 66.
