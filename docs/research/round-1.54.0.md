# Round 1.54.0 research

Date: 2026-12-23. Sources read before the design.

## Uploading files

Source: Discord Developer Docs, Reference, Uploading Files
(https://docs.discord.com/developers/reference#uploading-files).

- Endpoints that support file uploads use a `multipart/form-data` request body.
- Non-file parameters can be sent as individual form fields or together as JSON
  in the `payload_json` form field.
- Some endpoints use `files[n]` to upload files as attachments. Each file
  parameter must be uniquely named in the format `files[0]`, `files[1]`, and
  so on, with a filename in the Content-Disposition header.
- The default file upload size limit is 20 MiB per file for all users. It can
  be higher with Nitro or a server Boost Tier.
- The examples show `payload_json` with `content`, `embeds`,
  `message_reference` and `attachments`, and `files[0]` / `files[1]` parts
  with their own filename and content type.

Source: Discord Developer Docs, Message Resource, Create Message
(https://docs.discord.com/developers/resources/message#create-message).

- `files[n]` is a file content field. `payload_json` is the JSON-encoded body
  of non-file params, only for `multipart/form-data` requests.
- The maximum request size when sending a message is 25 MiB.
- At least one of `content`, `embeds`, `sticker_ids`, `components`,
  `files[n]`, `poll` or `shared_client_theme` is required.

Source: Discord Developer Docs, Channel Resource, Start Thread in Forum or
Media Channel
(https://docs.discord.com/developers/resources/channel#start-thread-in-forum-or-media-channel).

- The `message` field is a forum thread message params object. It needs at
  least one of `content`, `embeds`, `sticker_ids`, `components` or
  `files[n]`.

Decision: add a file picker under MESSAGES. The panel keeps up to 10 files in
memory, checks 20 MiB per file and 25 MiB in total, and sends them with every
message. A plain send keeps the JSON body. A send with files uses
`multipart/form-data`: `payload_json` carries the same fields as a plain send
(`content`, `nonce`, `enforce_nonce`, `message_reference`, `tts`,
`allowed_mentions`, `flags`), and `files[n]` carries each file with its own
name. The browser sets the boundary, so the request has no `Content-Type`
header. The forum thread starter uses the same multipart shape when files are
selected.

## Limits and safety

- The file list is held in memory only. It is not saved in the config, not in
  localStorage and not in the token store. A reload clears it.
- The run freezes the file list at Start, so adding or removing files during a
  run cannot change what later sends carry.
- A bad file list stops Start with a short notice before any request.
- The token stays in the Authorization header and never enters the form body,
  the log, the notice or the receipt.

## Why this feature

- The panel could send text, replies, TTS, crossposts and forum threads, but
  it could not send an image or a file. Discord messages often carry a
  screenshot or a small file with the text.
- The official docs give a clear multipart shape with `payload_json` and
  `files[n]`, so the feature fits the existing send path without a new
  endpoint.
