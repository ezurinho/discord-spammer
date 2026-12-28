# Round 143 research - 1.85.0

Date: 2026-12-28.

This round adds a small queue tool: reverse the order of the composer lines.

## Sources

- Discord message resource: https://docs.discord.com/developers/resources/message
  (the 2000-character limit and the message content rules the queue tools
  already follow).
- The repo queue tools: `dedupe queue`, `split over 2000`, `drop over 1800`,
  `find & replace` and `undo` all work on the same whole rows from
  `messageBlocks`, so a fenced block stays one row.

## Notes

- `reverseMessages(text)` in `src/core.js` reverses the blocks and returns
  `{ text, count, reversed }`. A queue with fewer than two blocks, or one
  that reads the same after the flip, returns `reversed: false`.
- The `reverse queue` button sits after `dedupe queue` in the queue tools.
  The handler pushes the queue undo entry, writes the text through
  `writeQueueText` and says `Reversed N lines.`
- No token, no network and no API call: local text only.
