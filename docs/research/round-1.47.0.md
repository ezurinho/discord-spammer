# Round 1.47.0 - Queue edit tools and Discord look: what the docs say

Date: 2026-12-22. Scope: find and replace in the queue, undo for queue edits,
and a Discord look for the dry-run preview. No new API call, no new storage
key, no token read, no change to sends or timing.

Sources checked before the design:

| Source | What it says | What we took |
| --- | --- | --- |
| Discord Support, "Markdown Text 101" - https://support.discord.com/hc/en-us/articles/210298617-Markdown-Text-101-Chat-Formatting-Bold-Italic-Underline | Bold is `**text**`, italic is `*text*` or `_text_`, underline is `__text__`, strike is `~~text~~`, spoiler is `||text||`. Headers use `#`, `##`, `###` with a space. Subtext uses `-#` with a space. Lists, masked links, code blocks and block quotes have their own rules. | The preview parser reads the same markers and block shapes. It does not invent new syntax. |
| Discord blog, "Make Your Discord Messages Bold, Italic, Underlined and More" - https://discord.com/blog/make-your-discord-messages-bold-italic-underlined-and-more | Shows the same markers in chat examples, including `||spoiler||` and `~~strike~~`. | Same markers, and the spoiler stays hidden until hover in the preview. |
| almeidx gist, "A guide to Markdown on Discord" - https://gist.github.com/almeidx/41a664d8d5f3a8855591c2f1e0e07b19 | `>` makes a one-line quote, `>>>` quotes to the end of the message. A fence can name a language after the three backticks. A backslash escapes a marker. | Single and multi-line quotes, fence language kept as a title, backslash escapes kept literal. |
| Discohook preview `Markdown.tsx` - https://github.com/discohook/discohook/blob/9e5d45ea/packages/site/app/components/preview/Markdown.tsx | A Discord message preview parses markdown into nodes and renders text nodes, not raw HTML. Rules cover underline, spoiler, code, quotes, headings and lists. | The core returns plain data blocks and runs. The panel builds span nodes with `textContent`, never `innerHTML`. |
| discord/simple-markdown - https://github.com/discord/simple-markdown | Discord's own markdown parser is rule based and small. Emphasis markers pair up; an unclosed marker stays text. | A small rule list, no regex engine, unclosed markers stay literal, `_` inside a word (`snake_case`) stays literal. |
| vocab.design, "Undo" - https://vocab.design/undo | Undo names the action that ran, carries one control, and an editor undo stack keeps many steps. Undo must restore the previous state, not re-run an inverse command. | The undo button names the last action (`Undo clear queue`), keeps up to 10 steps, and puts the exact old text back. |
| Marigold, "Destructive Actions" - https://www.marigold-ui.io/patterns/feedback/destructive-actions | Recoverable, specific, honest, singular. A bulk action that can be taken back should offer undo instead of a confirm dialog. | `clear queue`, `dedupe queue` and the other queue edits stay one click. The undo button and the notice name what came back. |
| Stack Overflow, "How to make undo work in an HTML textarea after setting the value?" - https://stackoverflow.com/questions/44471699/ | Setting `textarea.value` from script does not join the browser's native undo history. | The panel keeps its own undo stack for its own queue edits. |
| Mozilla bug 1523270 - https://bugzilla.mozilla.org/show_bug.cgi?id=1523270 | Browsers drop the textarea undo history after a script sets `value`. | Typing in the box clears the panel undo list, so undo never puts old text over a newer edit. |
| Stack Overflow, "Seeking good examples of Find and Replace user interfaces" - https://stackoverflow.com/questions/834855/ | Good find and replace shows what will change before the click and allows undo after it. | The row counts hits as you type (`3 hits in 3 lines`), disables `replace all` with no hits, has a match case toggle, and the replace is undoable. |

## Rules we kept

- Find and replace works on whole queue rows, the same rows the board shows.
  A fenced code block stays one block. The search is plain text, not a pattern.
- A replace that would break the queue rules (a line over 2000 characters or
  more than 50 rows) is refused and the old text stays.
- The undo stack lives in this tab only. It holds 10 steps. Typing in the
  messages box, pasting, or inserting a token clears it.
- The Discord look is a preview only. It is saved in the existing config
  (`formatPreview`), off by default, and never touches the send path.
- No new storage key, no new API call, no token read.
