# Round 79 — Queue stats (1.22.0)

COMPOSE already paints a `DRY-RUN PREVIEW` card under the queue board. The card
had a line count in its head and a note under the list; nothing summed the
queue up.

This round adds `queueStats(messages, context)` and `statsLine(stats)` in
`src/core.js`: one pure pass over the composer lines that counts

- lines, unique and repeated (normalised with `normalizeText`),
- empty lines (whitespace only),
- lines with `{{` built-in tokens, `{a|b}` spintax and `#{n}` / `{name}` custom
  variables,
- the average and longest rendered length (same `renderTemplate` path as the
  preview).

`paintPreview()` in `src/ui.js` writes the summary into `#queueStats` under the
note, so the line follows the same engine as the preview and the flagged rows.
No new storage key, API call, token read or send path: purely local text.

Checks: `tests/round79.test.js`; `node tools/build.js --check`; `npm run check`.
