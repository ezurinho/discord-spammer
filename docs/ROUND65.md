# Round 65 — Row remove, queue files, scheduled start, skip repeats

## Decision

The queue board was read-only, queues could only be pasted by hand, a run could not be timed for later, and the same line could leave twice inside a minute. Four changes close those gaps. All rules live in `src/core.js`; the panel in `src/ui.js` and `src/ui-shell.js` only wires them.

- **Queue row remove**: `core.removeMessage(text, index)` rebuilds the composer from message blocks, so a fenced multi-line block stays one row. Each queue row carries a `×` button (`data-remove`); focus moves to the next remove button or the textarea. 140 ms hover/press, off with reduce-motion.
- **Queue files**: `core.parseQueueFile(name, content)` and `core.formatQueueFile(messages, format)`. `.txt` is one message per line with the same fence rule as the composer. `.csv` reads the first column with RFC-4180 quoting (commas, doubled quotes, line breaks in a cell), skips a `message`/`messages`/`content`/`text` header and tolerates BOM and CRLF. Export writes `discord-spammer-queue.txt`; a CSV cell with a line break is wrap
