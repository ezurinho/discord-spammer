# Round 133 - audit log, bulk ban, prune and scheduled events (1.75.0)

Date: 2026-12-23.

This round adds an AUDIT LOG fold, bulk ban and prune blocks in
MODERATION, and an EVENTS fold for server scheduled events.

## Audit log

- The API box has an `AUDIT LOG` fold in token mode with `ACTION`,
  `USER ID` and `load audit log`.
- It sends `GET /guilds/{guild.id}/audit-logs?limit=25` with
  `action_type` and `user_id` when set.
- Rows show the action name, who did it, the target ID, the time from
  the entry snowflake, the reason and the change count, with a `copy`
  button for the target ID or the entry ID.
- `api.guildAuditLogUrl`, `api.listAuditLog`, `api.auditActionName`,
  `api.AUDIT_ACTIONS` and `api.snowflakeTime` hold the request and
  decode side. The action table has 70 entries from the Discord docs.

## Bulk ban

- The MODERATION fold has a `bulk ban` block with `USER IDS` (up to
  200) and `DELETE MESSAGES (S)`.
- `bulk ban` needs a second press inside 4 seconds and sends `POST
  /guilds/{guild.id}/bulk-ban` with `user_ids` and
  `delete_message_seconds` when set.
- The note and notice say `Banned N users.` and add `Failed: M.` when
  some users failed.
- `api.guildBulkBanUrl` and `api.bulkBanMembers` hold the request side.

## Prune inactive members

- The MODERATION fold has a `prune inactive members` block with
  `DAYS` (1 to 30), `INCLUDE ROLE IDS`, `count prune` and `run prune`.
- `count prune` sends `GET /guilds/{guild.id}/prune?days=N` and says
  `N members would be removed.`
- `run prune` needs a second press inside 4 seconds and sends `POST
  /guilds/{guild.id}/prune` with `days`, `compute_prune_count` and
  `include_roles` when set.
- `api.guildPruneUrl`, `api.countGuildPrune` and
  `api.beginGuildPrune` hold the request side.

## Scheduled events

- The API box has an `EVENTS` fold in token mode. `load events` reads
  `GET /guilds/{guild.id}/scheduled-events?with_user_count=true`.
- Rows show the name, ID, type, status, start and end time, interested
  count, location or channel, with `copy`, `users`, `start`, `end`,
  `cancel` and `delete`.
- `create event` takes `EVENT NAME`, `DESCRIPTION`, `START TIME`,
  `END TIME`, `TYPE` (voice, stage, external), `CHANNEL ID` and
  `LOCATION` and sends `POST /guilds/{guild.id}/scheduled-events`.
- `start`, `end` and `cancel` send `PATCH` with status 2, 3 or 4.
  `end`, `cancel` and `delete` need a second press.
- `users` reads `GET
  /guilds/{guild.id}/scheduled-events/{event.id}/users?limit=100&with_member=true`.
- `api.guildScheduledEventsUrl`, `api.guildScheduledEventUrl`,
  `api.guildScheduledEventUsersUrl`, `api.scheduledEventFromJson`,
  `api.listGuildScheduledEvents`, `api.createGuildScheduledEvent`,
  `api.modifyGuildScheduledEventStatus`,
  `api.deleteGuildScheduledEvent` and
  `api.listGuildScheduledEventUsers` hold the request side.

## Tests and renders

- `tests/round133.test.js`: unit and source checks for every item above.
- `tools/round133-check.js`: offline Chromium check with mocked routes
  (audit log filters, rows, copy and errors; bulk ban two-step and
  failed users; prune count and run; events list, create voice and
  external, start, end, cancel, delete, users; reload and clear saved)
  and 5 renders.
- Renders: `docs/renders/panel-round133-1920x1080.png`,
  `panel-round133-1440x900.png`, `panel-round133-390x844.png`,
  `panel-round133-audit-1440x900.png`,
  `panel-round133-events-1440x900.png`.
