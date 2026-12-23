# Round 1.68.0 research

Date: 2026-12-23. Sources read before the design.

## Bulk delete messages

Source: Discord Developer Docs, Message Resource, Bulk Delete Messages
(https://docs.discord.com/developers/resources/message#bulk-delete-messages).

- Route: `POST /channels/{channel.id}/messages/bulk-delete`.
- Body: `{ "messages": ["id1", "id2", ...] }`.
- It works only on guild channels and needs `MANAGE_MESSAGES`.
- The array takes 2 to 100 message IDs. Invalid or missing IDs still count
  toward the minimum and maximum.
- Discord will not delete messages older than 2 weeks. The call fails with
  400 if any message is older or if the same ID appears twice.
- Success is 204 with no body.
- The panel turns the recent message list into a pick list. Each row has a
  checkbox. The button takes 2 to 100 picks, asks for a second press inside
  4 seconds, and only then sends the bulk delete. The API helper drops
  duplicate IDs before the request, so a pick list never trips the
  duplicate error.

## Channel invites

Source: Discord Developer Docs, Invite Resource and Channel Resource
(https://docs.discord.com/developers/resources/invite#invite-object,
https://docs.discord.com/developers/resources/channel#create-channel-invite).

- Create Channel Invite: `POST /channels/{channel.id}/invites`. The body
  is a JSON object. All fields are optional, but the body must exist.
  - `max_age` is seconds before expiry, 0 for never, 0 to 604800. The
    default is 86400 (1 day).
  - `max_uses` is 0 to 100. 0 means no limit.
  - `temporary` only grants temporary membership.
  - `unique` always makes a new code instead of reusing one.
  - It needs `CREATE_INSTANT_INVITE` and works in guild channels.
- Get Channel Invites: `GET /channels/{channel.id}/invites`. It returns an
  array of invite objects with invite metadata (`uses`, `max_uses`,
  `max_age`, `temporary`, `created_at`). It needs `MANAGE_CHANNELS`.
- Delete Invite: `DELETE /invites/{invite.code}`. It needs
  `MANAGE_CHANNELS` or `MANAGE_GUILD`. Success returns the invite object.
  Error code 10006 means the invite is unknown, and the panel treats that
  as already gone.
- An invite object has `code`, an optional `channel`, `expires_at` and
  metadata fields. The panel builds the link `https://discord.gg/<code>`
  and checks the code with `^[A-Za-z0-9_-]{2,64}$` before any request.
- Revoke asks for a second press inside 4 seconds, the same safe pattern
  as message delete.
