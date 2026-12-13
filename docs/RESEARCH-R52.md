# Research for 1.1.3

Checked 13 December 2026. This is one short pass. Ideas 2 and 3 reuse sources
from Round 51; idea 1 is the new one.

## 1. Show the real send pace

Source: Discord, Rate Limits.
https://docs.discord.com/developers/topics/rate-limits

Discord says its limits depend on several factors and change over time. The
page asks apps not to hard-code a limit and to react to the response. A
userscript that drives the web client cannot read those headers for a normal
message. The honest design is a local guard, not a fake Discord limit.

Fit: PACE counts the real sends in the last 60 seconds in twelve 5-second
buckets. It also shows the planned peak minute from the queue and timing. At 20
sends in a minute the chart turns red. The panel and CHECK both say "local soft
cap; it is not a Discord limit". The default gap of 10 to 18 seconds stays far
below it.

## 2. Minify the artifact in the build

Source: web.dev, Optimize the encoding and transfer size of text-based assets.
https://web.dev/articles/optimizing-content-efficiency-optimize-encoding-and-transfer

The article defines minification as the removal of characters that people need
but the browser does not: comments, indentation and repeated spaces. It asks for
this step in the build, so the readable source and the shipped file stay apart.

Fit: `tools/build.js` now removes the CSS comments and spacing and drops the
indentation and blank lines from the joined userscript. The source files stay
readable. The built file went from 88,531 to 78,289 bytes.

## 3. Give the chart a text equivalent

Source: W3C WAI, Images Tutorial, Complex Images.
https://www.w3.org/WAI/tutorials/images/complex

A complex image needs a short name and a longer description that carries the
data. The description must not say only "chart".

Fit: the PACE bars have an `aria-label` with the count, the soft cap, the plan
peak and a plain sentence. The same numbers sit in visible text. CHECK repeats
the pace in its own row, with a cause and a next step.
