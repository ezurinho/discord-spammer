# Research for 1.1.2

Checked 13 December 2026. The three ideas below are used in this release.

## 1. Keyboard tabs

Source: W3C WAI, ARIA Authoring Practices Guide, Tabs Pattern.
https://www.w3.org/WAI/ARIA/apg/patterns/tabpanel

The pattern asks for one tab in the tab sequence. Left and Right Arrow move
between tabs. Home and End jump to the first and last tab. Focus and selection
can move together when the panels are already in the page.

Fit: the panel has four tabs, but they only worked with a mouse or a normal Tab
key. This release adds a roving tab index, Arrow keys, Home and End. The panel
stays open, so automatic activation is simple and fast.

## 2. A chart with a text equivalent

Source: W3C WAI, Images Tutorial, Complex Images.
https://www.w3.org/WAI/tutorials/images/complex

A chart needs a short name and a long text description. The description must
carry the important data, not just say "chart". The WAI guide also asks the
page text to point out the useful result.

Fit: the CADENCE bars had an `aria-label`, but the panel did not show the peak,
the last gap or the spread in text. The new chart shows a short label, a peak
marker and a plain-text summary. The new RUNWAY strip also gets one text
sentence with the send count, the time and the breaks.

## 3. Hold a run when the tab is hidden

Source: MDN, Page Visibility API.
https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API

The `visibilitychange` event tells a page when the tab is hidden. A page can
pause work at that point. Timers in a hidden tab are also slowed by the browser,
so a send can land later than planned.

Fit: a queue must not keep sending while the user is in another tab. The panel
now pauses at the next safe point when the tab is hidden. It does not resume by
itself. A Timing switch can turn this hold off. The default is on.
