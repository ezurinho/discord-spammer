# Round 1.75.0 research

Date: 2026-12-23. Sources read before the design.

## Audit log

Source: Discord Developer Docs, Audit Logs Resource, Get Guild Audit Log
(https://docs.discord.com/developers/resources/audit-log).

- `GET /guilds/{guild.id}/audit-logs` returns an audit log object with
  `audit_log_entries` and `users`. It needs `VIEW_AUDIT_LOG`.
- Query params: `user_id`, `action_type`, `before`, `after` and
  `limit` (1 to 100, default 50). The panel asks for 25.
- Each entry has `id`, `action_type`, `user_id`, `target_id`,
  `changes` and `reason`. Entries have no time field, so the panel
  reads the time from the entry snowflake: `(id >> 22) + 1420070400000`.
- The action table comes from the Audit Log Events table in the same
  page. The panel maps 70 action types to short names such as `Member
  banned` and `Role created`.

## Bulk ban

Source: Discord Developer Docs, Guild Resource, Bulk Guild Ban
(https://docs.discord.com/developers/resources/guild#bulk-guild-ban).

- `POST /guilds/{guild.id}/bulk-ban` bans up to 200 users. It needs
  `BAN_MEMBERS` and `MANAGE_GUILD`.
- Body: `user_ids` (max 200) and `delete_message_seconds` (0 to
  604800). The reply has `banned_users` and `failed_users`.
- If no user can be banned, Discord returns error 500000. The panel
  shows the Discord message and keeps the list.

## Prune

Source: Discord Developer Docs, Guild Resource, Get Guild Prune Count
and Begin Guild Prune
(https://docs.discord.com/developers/resources/guild#get-guild-prune-count).

- `GET /guilds/{guild.id}/prune` takes `days` (1 to 30) and
  `include_roles` (comma-delimited role IDs) and returns `{ "pruned":
  N }`.
- `POST /guilds/{guild.id}/prune` takes `days`, `compute_prune_count`
  and `include_roles` and returns `{ "pruned": N }` (or `null` for
  large servers). It supports `X-Audit-Log-Reason`.
- Both need `MANAGE_GUILD` and `KICK_MEMBERS`, or `ADMINISTRATOR`
  when the guild has `PRUNE_REQUIRES_ADMIN`.

## Scheduled events

Source: Discord Developer Docs, Guild Scheduled Event Resource
(https://docs.discord.com/developers/resources/guild-scheduled-event).

- `GET /guilds/{guild.id}/scheduled-events?with_user_count=true` lists
  events. `POST /guilds/{guild.id}/scheduled-events` creates one.
- Entity types: `STAGE_INSTANCE` (1), `VOICE` (2), `EXTERNAL` (3).
  Privacy level is `GUILD_ONLY` (2).
- Voice and stage events need `channel_id`. External events need
  `channel_id: null`, `entity_metadata.location` (1 to 100 chars) and
  `scheduled_end_time`.
- Status values: `SCHEDULED` (1), `ACTIVE` (2), `COMPLETED` (3),
  `CANCELED` (4). Valid moves are scheduled to active, active to
  completed, and scheduled to canceled. `PATCH` changes the status.
- `DELETE /guilds/{guild.id}/scheduled-events/{event.id}` removes one.
- `GET /guilds/{guild.id}/scheduled-events/{event.id}/users` lists
  interested users with `limit` (max 100) and `with_member`.
