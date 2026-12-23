# Round 1.69.0 research

Date: 2026-12-23. Sources read before the design.

## Reactions

Source: Discord Developer Docs, Message Resource
(https://docs.discord.com/developers/resources/message#reactions).

- Create Reaction: `PUT /channels/{channel.id}/messages/{message.id}/reactions/{emoji}/@me`.
  Needs `READ_MESSAGE_HISTORY`; when nobody else used that emoji it also
  needs `ADD_REACTIONS`. Success is 204 with no body.
- The emoji must be URL encoded or Discord answers 400 with code 10014
  (`Unknown Emoji`). A custom emoji uses the form `name:id`.
- Delete Own Reaction: `DELETE` on the same `@me` route. Success is 204.
- Delete User Reaction:
  `DELETE /channels/{channel.id}/messages/{message.id}/reactions/{emoji}/{user.id}`.
  Needs `MANAGE_MESSAGES`. Success is 204.
- Get Reactions:
  `GET /channels/{channel.id}/messages/{message.id}/reactions/{emoji}`.
  Returns an array of user objects. Query params: `type` (0 normal, 1
  burst, default 0), `after` (user ID) and `limit` (1 to 100, default
  25). The panel asks for `limit=25`.
- Delete All Reactions for Emoji:
  `DELETE /channels/{channel.id}/messages/{message.id}/reactions/{emoji}`.
  Needs `MANAGE_MESSAGES`. Success is 204.
- Delete All Reactions:
  `DELETE /channels/{channel.id}/messages/{message.id}/reactions`.
  Needs `MANAGE_MESSAGES`. Success is 204.

The panel already had `api.reactionUrl` and `api.addReaction` from round
113, used by the react-after-send switch. This round adds the rest of the
reaction routes and one fold to use them by hand:

- `api.reactionsUrl`, `api.reactionEmojiUrl`, `api.reactionUsersUrl` and
  `api.userReactionUrl` build and check the routes. Bad channel, message
  or user IDs stop before any request, and an empty emoji says
  `Add an emoji.`
- `api.removeReaction`, `api.clearReactionEmoji`, `api.clearReactions`
  and `api.removeUserReaction` send the DELETE calls with the token in
  the header. A 204 is ok. Errors keep the real reason: 401 token, 403
  permission, 10008 gone message, 10014 unknown emoji and 429 wait.
- `api.listReactionUsers` sends the GET call and returns short rows with
  id, name, username and bot flag.
- Clear emoji and clear all remove reactions made by other people, so the
  buttons ask for a second press inside 4 seconds. Removing one user from
  the list uses the same two-step arm.

## Channel message pages

Source: Discord Developer Docs, Message Resource, Get Channel Messages
(https://docs.discord.com/developers/resources/message#get-channel-messages).

- Route: `GET /channels/{channel.id}/messages`.
- Query params: `around`, `before` and `after` are snowflake message IDs
  and are mutually exclusive. Only one may be sent at a time.
- `limit` is 1 to 100 and defaults to 50. Discord returns messages newest
  first. With `before` the list starts before that message ID, so the
  oldest row in the panel is the right cursor for the next older page.
- The panel already had `api.listMessages` with `before`, `after` and
  `around` support. This round adds a `load older` button that sends
  `limit=10&before=<oldest id>`, drops rows already in the list and
  appends the rest. An empty page says `No older messages.`

## Pick all for bulk delete

- Bulk delete takes 2 to 100 message IDs. After one or more older pages
  the list can have more rows than one call allows.
- `pick all` ticks every row up to 100 and turns into `unpick all`.
  `delete picked` keeps its second press guard and its 100 message cap.
