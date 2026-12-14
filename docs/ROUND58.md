# Round 58 research: a queue that shows its repeats

Date: 2026-12-14

## Sources

1. Microsoft Learn, **Azure Service Bus duplicate message detection**. A
   duplicate is a real risk: a retry or a paste can send the same message
   twice. <https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection>
2. LangChain, **Message queues**. A queue panel shows each pending message,
   so the reader can check the list before the run.
   <https://docs.langchain.com/oss/javascript/langchain/frontend/message-queues>
3. Figr, **Bulk actions UX**. Show the items and their state before submit;
   a warning belongs before the action, not after it.
   <https://figr.design/blog/bulk-actions-ux>
4. W3C WAI, **ARIA22: role=status**. A short status message tells assistive
   technology what changed without moving focus.
   <https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22.html>

## Three ideas

1. **Queue repeats.** Count extra copies of a line and name the first pair.
   The board shows `N repeats · Line X repeats line Y`, and Check my setup
   has the same row. A repeated line sends the same message twice, so it is a
   warning. **Shipped in 1.5.4.**
2. **Per-line remove.** A small remove button on each queue row. It needs an
   edit model for the textarea, so it stays for a later round.
3. **Duplicate-safe resend.** Keep a short send history and skip a line that
   already left in the last minute. It needs a persisted history and a new
   failure state. **Not built.**

## Module split

`src/ui.js` was 2,820 lines with CSS, markup, state and the run loop in one
closure. The frame is now separate:

- `src/ui-shell.js`: the flat stylesheet and the markup for both mounts. It
  renders the shell and takes the version as one argument.
- `src/ui.js`: state, paint, queue parsing, events and the run loop. It calls
  `DS_UI_SHELL.render(VERSION)`.
- `src/core.js`: pure rules, including `duplicateLines` and `nextUp`.
- `src/doctor.js`: read-only checks; `Queue repeats` joins the list.
- `tools/build.js`: concatenates `ui-shell.js` before `ui.js` and minifies the
  shell stylesheet.

The behaviour is unchanged. The bundle keeps the same markup, and 88 unit
tests plus both Chromium checks pass. The 360x800 capture comes from the real
browser check.

## Polish

- Queue rows use a 12 px line, so a paste is easier to scan.
- The readiness state words are bolder, so each step reads before its label.
