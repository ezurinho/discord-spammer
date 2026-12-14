# Round 57 research: a queue you can read before you send

Date: 2026-12-14

## Sources

1. LangChain, **Message queues**. A queue panel shows each pending message,
   so the reader can see what waits and remove what is no longer needed.
   <https://docs.langchain.com/oss/javascript/langchain/frontend/message-queues>
2. Figr, **Bulk actions UX: patterns that prevent costly mistakes**. Show the
   items and their state before submit; while the job runs, show progress and
   the last check. <https://figr.design/blog/bulk-actions-ux>
3. W3C WAI, **ARIA22: Using role=status to present status messages**. A short
   status message tells assistive technology what changed without moving
   focus. <https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22.html>
4. Microsoft Learn, **Azure Service Bus duplicate message detection**.
   Duplicate detection removes doubt after a retried send.
   <https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection>

## Three ideas

1. **Next up preview.** Show the exact line that will send next, its length
   and the repeat pass. The reader checks the paste before Start and does not
   read the whole queue again. It uses the queue text the panel already
   parses. **Shipped in 1.5.2.**
2. **Duplicate line check.** Count repeated lines and name the first one. A
   repeated send is hard to undo. It stays for a later round because the
   queue board needs a second warning style.
3. **Per-line time.** Put the planned clock time beside each queue row. The
   RUNWAY band already answers the end time, so a second time model would
   repeat the same data. **Not built.**

## What shipped

- `nextUp` returns the next line, its character count, its line number and
  the repeat pass. An empty queue and a spent run limit return a word state,
  not a made-up line.
- The run monitor shows a flat **NEXT UP** line with one truncated preview.
  The title holds the full text. The line is a polite status region and never
  includes the token.
- **Check my setup** has a **Next up** row with the same rule.
- The sent count is larger and the queue budget numbers are one step larger,
  so the eye reads the count first.
- Tests cover the empty queue, the wrap to the next pass, the spent limit and
  the doctor row. The Chromium check covers the 360 px layout.
