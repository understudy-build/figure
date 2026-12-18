---
"@understudy-build/figure": minor
---

List the labels a reader cannot read whole. `check(marks, { viewBox })` returns one entry for each label that reaches past the `viewBox` (`outside`), has a stroked line running through it (`crossed`), or shares space with another label (`overlap`), with the label's text and the middle of its box. An empty list is a pass, so it works as a test assertion and as a first look before rendering.

`check` only reports. Figure still never moves a label on its own: a label that dodged its neighbors would jump from frame to frame in an animation.
