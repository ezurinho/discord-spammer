# Round 1.45.0 - Discord message tools: what the niche offers and what we took

Date: 2026-12-22. Scope: compare the free and paid tools people use to plan,
schedule and bulk-send Discord messages, decide what a Discord Web userscript
queue sender should add next, and record the sources behind this round's
changes.

## Sources checked

| Tool / source | Type and price | What it does | What we took from it |
| --- | --- | --- | --- |
| MsgPlanner - https://www.discordmessageplannerbot.com/ and /pricing | Hosted bot; free (3 schedules, 200 chars) / Elite $2.99 per month per server | One-time, recurring and calendar schedules, templates, template rotation "in order or shuffled", export/import, suspend and resume | Rotation in order or shuffled only works when the order is easy to change; our queue already had shuffle/random send modes, so the missing piece was reordering the queue itself |
| BotGhost Scheduled Messages - http://botghost.com/docs/messages/scheduled-messages | Bot builder; free, 20 posts per server, 5 versions per post | Eight schedule kinds, versions that take turns, stop after N posts | Version/line order is part of the plan, not an afterthought |
| Guardy Bot messages - https://guardybot.com/modules/messages | Bot; free 2 scheduled messages / Premium unlimited | Once / daily / weekly / interval, timezone-aware | Time windows and finish clocks are covered in our TIMING tab; nothing to add there this round |
| Discord native scheduled messages (beta, Nov 9 2026) as compared in Reduck - https://reduck.ai/use-cases/schedule-discord-messages-without-a-bot | Free, limited rollout, posts as your account | One-off scheduled posts | Native scheduling is one-off; bulk queues still need a tool like this one |
| Reduck - same page | Browser agent, free tier, Chrome must stay open | Schedules posts from your own account with /loop or cron, DMs, any channel you can write in | Confirms the browser-side model (no bot invited, no server admin) is what people want from a userscript |
| AutoSender - http://autosender.digital/ | Paid SaaS, Starter $4.99/mo, Pro $9.99/mo | Campaigns, send windows, intervals/cron, accounts, channel finder | Send windows and caps already match; it is server-side and paid, so no reason to copy its model |
| Schedule-Send Vencord plugin - https://github.com/CaiCheng-Li/Schedule-Send | Free, open source (Vencord) | `/schedule`, `/scheduled`, `/unschedule`, list across channels, Edit / Send now / Cancel, survives restart | Editing the plan is a first-class action in the better tools; ours only had remove (`×`) |
| AutoMessageSender Vencord plugin - https://github.com/Ar7340/Discord-Auto-Messages-Vencord | Free, open source (GPL-3.0) | Up to 10 messages in sequence, rotation across channels, verification detection, pause/resume | Sequence order is the core of a queue; we already have channels rotation, captcha pause and repeat guard |
| discord-bulk-sender - https://github.com/shadabsnk/discord-bulk-sender | Free, open source CLI | One line per message (`channel_id message`), multi-account tokens, custom delay | Terminal-only, no visual queue at all; our panel is stronger for editing |
| Message Planner / message.style - https://message.style/features/scheduled-messages | Bot; free 5 schedules per server | Once, date list, repeat, cron, preview of next sends | Free tiers all cap the number of plans; our local queue has no server-side cost |

## Decision for 1.45.0

The queue board let users remove a line (`×`) and filter lines, but there was
no way to change the order of two lines without editing the textarea by hand.
Every planner above that rotates messages treats order as part of the plan
(MsgPlanner "in order or shuffled", BotGhost versions, AutoMessageSender
sequence, Schedule-Send Edit). So this round adds **queue reorder**:

- `core.moveMessage(text, index, delta)`: swaps one parsed queue row with its
  neighbour up (`-1`) or down (`+1`). Fenced code blocks count as one row, same
  as `removeMessage`, `dedupeMessages` and the board. An edge move, another
  step or an out-of-range index returns the raw text unchanged.
- `ui.paintBoard`: each row renders ↑ and ↓ buttons only where a move is
  possible (no ↑ on the first row, no ↓ on the last), plus the existing `×`,
  inside `.queue-actions`.
- `ui.moveQueueRow`: rebuilds the composer, repaints through the same `input`
  event a paste uses (board, next up, preview, budget), logs
  `Line N moved up.` / `Line N moved down.` and moves focus to the moved
  row's arrow so several presses work from the keyboard.
- `ui-shell`: `.queue-actions` / `.queue-move` styles with 140 ms hover and
  press transitions, visible focus ring, and no transition under
  `prefers-reduced-motion`.

## Bug fixed from the same review

While checking the copy against `core.limitsFor`, the TIMING fineprint still
read "Rage sends back to back and still stops on a 429 or after 3 failures"
and the README said Rage "still waits on a 429" and "raises the run cap from
200 to 500 sends". Since 1.32.0 `limitsFor('rage')` sets `rateLimited`,
`repeatGuard`, `autoPause`, `failStop` and `unlimited` so Rage has no limits
(confirmed by `tests/round90.test.js` and the README safety section). Both
texts now match the code.

## Not verified

- No live Discord API call was made; checks use unit tests and the mock Discord
  page in `preview.html` with headless Chromium.
- Order arrows use the same `messageBlocks` parser as the rest of the queue,
  which normalises blank lines and trailing spaces when rebuilding the
  composer (same as remove/dedupe/drop).
