# Round 1.63.0 research

Date: 2026-12-23. Sources read before the design.

## Edit message

Source: Discord Developer Docs, Message Resource, Edit Message
(https://docs.discord.com/developers/resources/message#edit-message).

- Route: `PATCH /channels/{channel.id}/messages/{message.id}`.
- `content` is optional but has a max of 2000 characters. A request
  with empty text is not useful for this tool, so the panel asks for
  the new text first.
- `allowed_mentions` is optional and uses the same object as Create
  Message. To keep a message quiet, the panel sends
  `{ parse: [] }` when `no pings` is on.
- The route returns the edited message object. A 404 with code 10008
  means the message is gone; the panel maps it to
  `Message not found. It may be deleted.`
- Only the message author can edit a message. A user cannot edit a
  message from another user. A bot can edit its own messages.

Source: Discord Developer Docs, Message Resource, Attachment Object
(https://docs.discord.com/developers/resources/message#attachment-object).

- `is_spoiler` is a boolean field on an attachment object. The old
  `SPOILER_` filename prefix still works, but the flag is the current
  documented way to mark a file as a spoiler.
- `description` is the alt text and has a max of 1024 characters.

## Pin message

Source: Discord Developer Docs, Message Resource, Pin Message
(https://docs.discord.com/developers/resources/message#pin-message).

- Route: `PUT /channels/{channel.id}/messages/pins/{message.id}`.
- The old `PUT /channels/{channel.id}/pins/{message.id}` route is
  deprecated. The panel uses the new route.
- The request needs the `PIN_MESSAGES` permission. This permission
  was split from `MANAGE_MESSAGES`; `MANAGE_MESSAGES` alone is not
  enough any more.
- Success is 204 with no body.
- Error 30003 says the channel already has 50 pins. A channel can hold
  at most 50 pins.
- Error 50021 says a system message cannot be pinned.
- Pins have their own rate limit, so the panel treats a pin failure as
  a warning. The send still counts and the run keeps going.

Source: Discord Developer Docs, Message Resource, Pin Message and
Unpin Message
(https://docs.discord.com/developers/resources/message#unpin-message).

- The permission split and the new route are both listed in the current
  docs. The panel keeps the friendly error text for 50013 as
  `Missing permission in that channel.`

## Why these three

- Pin after send is a common need for announcement and guide posts.
  It fits the existing after-send steps (reaction, delete after) and
  uses the same token mode guard style as reactions.
- Edit message is the natural next step after forward. Users can fix a
  typo in a sent message without finding it in the Discord window.
- `is_spoiler` closes the gap from round 119: the upload already used
  the legacy prefix, and now the JSON metadata carries the current flag
  too.
