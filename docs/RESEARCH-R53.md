# Round 53 sources

Date: 13 December 2026.

## Sources

1. MDN, [Mobile accessibility](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility/Mobile). A multi-column layout does not work on a narrow screen. Text must stay legible. A responsive layout with media queries and flexbox is the fix.
2. web.dev, [Responsive web design basics](https://web.dev/articles/responsive-web-design-basics). Media queries change the layout at a set width. The page must not scroll sideways at a small width.
3. W3C WAI, [ARIA22: Using role=status to present status messages](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22.html). A status row tells a screen reader that a value changed. It must not take focus.
4. Discord, [Rate Limits](https://discord.com/developers/docs/topics/rate-limits). A `429` response carries `retry_after`. The client must wait, then try the same request.

## Ideas for this repo

1. **One full-width preset column.** The old grid tried to fit small cards side by side. At 360 px the art clipped. One column uses the panel width, and a search field replaces the lost density.
2. **A trailing 60 second rate.** The old rate divided total sends by total run time, so a long break pulled it down and a `429` wait looked like a slow send. The new window keeps only real send times and drops marks older than 60 seconds. A short burst uses a 3 second floor, so two fast sends do not show an absurd number.
3. **A setup check with real side effects contained.** A read-only doctor cannot prove that storage works. The new row writes one key, reads it back and removes it. Two more rows count the built-in pieces and read the update source, so a broken install shows a clear cause.
