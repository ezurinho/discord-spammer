# Round 113 - polls, reactions and attachment UX (1.55.0)

Date: 2026-12-23.

This round adds polls, a reaction after each live send and a better attachment
box.

## Polls

- COMPOSE has a `POLL` fold under `ATTACHMENTS`. It has a question (max 300
  chars), answers (one per line, 2 to 10, max 55 chars each), an open time in
  hours (1 to 768, default 24) and a `multi pick` switch.
- Empty fields mean no poll. A filled poll must be valid before Start:
  `Add a poll question.`, `Add at least 2 answers.`, `Use up to 10 answers.`,
  `An answer is over 55 characters.` or `The poll question is over 300
  characters.`
- `core.pollFromConfig` builds the request object:
  `question: { text }`, `answers: [{ poll_media: { text } }]`, `duration`,
  `allow_multiselect` and `layout_type: 1`.
- `api.cleanPoll` checks the same limits in the API layer. `api.buildBody`
  adds `poll` to the JSON body and to `payload_json` in a multipart upload.
- `boot.send` passes the frozen poll. The run freezes the poll at Start.
- The preflight adds `sends a poll with N answers` or `poll: <error>`.
- The receipt text adds `Poll: N answers` and the receipt note adds
  `· poll N answers`.
- A forum thread starter cannot carry a poll. `createThread` blocks while a
  poll is on and says `Polls are not supported in forum starters.`

## Reactions

- Advanced TIMING has a `REACT WITH` field in the `reply, tts & react`
  group. It takes a unicode emoji or a custom `name:id` emoji. Empty is off.
- `api.reactionUrl` builds
  `/channels/{channel.id}/messages/{message.id}/reactions/{emoji}/@me` with
  the emoji URL encoded. `api.addReaction` sends a PUT with the token in the
  header and returns ok on 204.
- After a live send, the panel adds the reaction to the sent message. A
  success logs `#general · reacted 🔥 · text`. A failure logs a warning and
  the send still counts.
- Code `10014` now shows `Unknown emoji. Check the emoji name.`
- The preflight adds `adds reaction 🔥` when the field is set.

## Attachment UX

- Drop files anywhere on the panel: the attachment box highlights and the
  files join the list.
- Paste an image from the clipboard while the panel has focus: it joins the
  list. Text paste still works as before.
- Image files show a small thumbnail. Other files show a short kind badge
  (`TXT`, `PDF`, `ZIP`, `FILE`).
- Object URLs are revoked when the list repaints and on page hide.

## Tests and renders

- `tests/round113.test.js`: unit and source checks for every item above.
- `tools/round113-check.js`: offline Chromium check with mocked routes
  (poll validation, poll send, poll with files, reaction success and failure,
  drag and drop, paste image, thumbnails) and renders at 1920, 1440 and
  390 px plus the poll box, reaction field and attachment thumbnails.
- Renders: `docs/renders/panel-round113-1920x1080.png`,
  `panel-round113-1440x900.png`, `panel-round113-390x844.png`,
  `panel-round113-poll-1440x900.png`, `panel-round113-react-1440x900.png`,
  `panel-round113-attach-1440x900.png`.
- Research: `docs/research/round-1.55.0.md`.
- Manual checks: `docs/VERIFY.md` section 67.
