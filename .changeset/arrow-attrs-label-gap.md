---
"@understudy-build/figure": minor
---

Style a core arrow, and keep measurement lines out of their labels.

`arrow` now takes its end and attributes in an options object, like `guide` and `dimension`: `arrow(from, { to, attrs })`. This replaces `arrow(from, to)`, which could not take a tone or a stroke width without a wrapping group. `Fig.Arrow` is unchanged.

The line of a `dimension` and the arc of an `angle` now stop short of the label instead of running under it. The label's halo covers letters but not the space between words, so a line used to show through a label such as "0.5 m". Arrowheads keep their size, and a span tighter than its label keeps a head's length of line at each end.
