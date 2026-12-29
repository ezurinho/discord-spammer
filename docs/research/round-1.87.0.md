# Round 145 research - 1.87.0

Date: 2026-12-29.

This round adds the Collapsible, Overflow Menu and Thumbnail size
components from the December 17, 2026 Discord changelog to card messages,
group DM recipient routes and a shuffle queue button.

## Sources

- Discord change log: https://docs.discord.com/developers/change-log
  - December 17, 2026: "Overflow Menus, Collapsibles, Color Pickers, and
    Thumbnail Sizes".
  - Overflow Menu (type 25): a button that opens a menu of up to 8 grouped
    Menu Action Items. It can sit in an Action Row with buttons or as a
    Section accessory.
  - Collapsible (type 24): a layout component with 1 to 10 items that
    users can expand or collapse. Each item has a label (1 to 100 chars),
    an optional description (1 to 100 chars), an optional `expanded` flag
    (default false) and 1 or more child components.
  - Thumbnail (type 11) has a new `size` field: 0 large responsive,
    1 large, 2 medium responsive, 3 medium, 4 small. The default is 0.
  - Overflow Menus and Collapsibles need the `IS_COMPONENTS_V2` message
    flag (1 << 15 = 32768).
- Component reference: https://docs.discord.com/developers/components/reference
  - Collapsible: top level or inside a Container; child components are
    action row (1), section (9), text display (10), media gallery (12),
    file (13) and separator (14). A Collapsible cannot sit inside another
    Collapsible. The Collapsible and the components inside its items count
    toward the 40 total component limit; the items themselves do not.
  - Overflow Menu: groups 1 to 8, each with an optional label (1 to 80
    chars) and 1 to 8 Menu Action Items, max 8 items across all groups.
    Menu Action Item (type 26): label (1 to 80 chars), style 1 default,
    2 danger or 3 link, optional description (1 to 100 chars) and `url`
    for link items (max 512 chars). Link items have no `custom_id` and do
    not send an interaction.
  - Section (type 9): 1 to 3 text display children and one accessory:
    button, thumbnail or overflow menu.
  - Thumbnail: media (unfurled media item), optional description (max 1024
    chars), optional spoiler and size 0 to 4.
  - Messages allow up to 40 total components.
- Channel resource: https://docs.discord.com/developers/resources/channel
  - Group DM Add Recipient: `PUT /channels/{channel.id}/recipients/{user.id}`
    with `access_token` (a user token that granted the `gdm.join` scope)
    and `nick`.
  - Group DM Remove Recipient:
    `DELETE /channels/{channel.id}/recipients/{user.id}` with no body.

## Notes

- Only link-style Menu Action Items are built. The panel sends with a user
  token or a webhook, so a non-link item would have no app to receive the
  interaction and would show a dead button.
- The overflow menu gets its own action row after the link buttons. That
  keeps the 5 buttons-and-menus-per-row limit simple.
- A thumbnail turns the main text into a Section with the text display as
  the child and the Thumbnail as the accessory. Without a thumbnail the
  card keeps the plain text display from 1.84.0.
- The 40 component limit counts the container, every child, the
  collapsible, the child components inside each collapsible item, the
  overflow menu and every menu action item. Collapsible items and overflow
  groups do not count.
- `core.cardFromConfig` only adds `collapsible`, `overflow` and `thumb` to
  the card object when they are set, so old configs and old tests keep the
  same shape.
- The group DM access token is read at click time only. It is not saved in
  storage, not logged and not shown in the notice.
- `shuffleMessages` uses Fisher-Yates with an optional random function for
  tests. It retries up to 6 times when the result equals the input and the
  rows are not all the same.
- Not in this round: Color Picker (modals only), modal components,
  application commands, entitlements, SKU subscriptions and Delete Guild.
