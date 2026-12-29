# Round 145 - card collapsibles, overflow menus, thumbnails, group DM recipients and shuffle queue (1.87.0)

Date: 2026-12-29.

This round adds three components v2 card extras from the December 2026
Discord changelog, group DM recipient tools and a shuffle queue button.

## Card collapsible items

- COMPOSE has the CARD fold with a `COLLAPSIBLE ITEMS` list: up to 10
  items. Each row has a label (1 to 100 chars), text (max 4000 chars), an
  optional description (max 100 chars) and an `open at start` switch.
- Each item becomes a child text display (type 10) inside one Collapsible
  (type 24). Collapsible items themselves do not count toward the 40
  component limit; the Collapsible and its child components do.
- `src/api.js`: `cleanCardCollapsible` checks the request side;
  `src/core.js`: `normalizeCardCollapsible` and `cardFromConfig` check the
  form side.
- `src/ui.js`: the list rows, add and remove handlers, preview tags and
  hint.

## Card overflow menu links

- The CARD fold has an `OVERFLOW MENU LINKS` list: up to 8 link items.
  Each row has a label (max 80 chars), an `http(s)` URL (max 512 chars), an
  optional description (max 100 chars) and an optional group label (max 80
  chars). Items with the same group label share a group.
- The items become one Overflow Menu (type 25) in its own action row. Each
  item is a link Menu Action Item (type 26, style 3) with no `custom_id`,
  so no interaction is sent. Up to 8 groups.
- `src/api.js`: `cleanCardOverflow` and `cardComponents`;
  `src/core.js`: `normalizeCardOverflow` and `cardFromConfig`.

## Card thumbnail

- The CARD fold has `THUMBNAIL` (`http(s)` or `attachment://name`),
  `THUMBNAIL SIZE` (large responsive, large, medium responsive, medium,
  small) and a `spoiler thumbnail` switch.
- When the thumbnail is set, the main text becomes a Section (type 9) with
  the text display as its child and a Thumbnail (type 11) accessory with
  `size` 0 to 4 and an optional `spoiler` flag.
- The preview shows a small square thumbnail next to the text and the meta
  line adds `thumbnail <size>` or `file thumbnail`.
- `src/api.js`: `cleanCardThumb` checks the request side;
  `src/core.js`: `cardFromConfig` checks the form side and the attachment
  link.
- Cards count every component toward Discord's 40 component limit and stop
  with `Cards allow up to 40 components.`

## Group DM recipients

- The USER fold has a `group DM` block with CHANNEL ID (empty = target
  channel), USER ID, ACCESS TOKEN (for add, never saved), NICK (optional,
  max 100 chars), `add recipient` and `remove recipient`.
- `add recipient` sends `PUT /channels/{channel.id}/recipients/{user.id}`
  with `access_token` and an optional `nick`. `remove recipient` sends
  `DELETE /channels/{channel.id}/recipients/{user.id}` with no body.
- `api.groupDmRecipientUrl`, `api.addGroupDmRecipient` and
  `api.removeGroupDmRecipient` hold the request side.

## Shuffle queue

- The queue tools add a `shuffle queue` button next to `reverse queue`.
- One click puts the composer lines in a random order. Fenced blocks stay
  whole and move as one row. `undo` puts the old order back.
- A queue with fewer than two lines says `Need at least two lines to
  shuffle.` A queue where every line is the same says `Need at least two
  different lines to shuffle.`
- `src/core.js`: `shuffleMessages(text, random)` returns
  `{ text, count, shuffled }`. The optional random function makes tests
  deterministic.

## Docs

- README adds the missing recent test, round and research lines for
  1.85.0 and the 1.87.0 entries.

## Tests

- `tests/round145.test.js` (15 checks): card clean and build, form checks,
  config, preflight, shuffle, group DM routes and requests, panel wiring
  and the docs.
- `tools/round145-check.js`: offline Chromium check with mocked routes and
  renders at 1920, 1440 and 390 px.
- 1102 unit tests pass (`npm test` and `npm run check`), 0 fail.
