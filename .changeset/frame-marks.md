---
"@understudy-build/figure": minor
---

Measure a drawing instead of guessing its `viewBox`. `frame(marks, { margin })` returns the `viewBox` that holds a list of marks with a margin around them, 16 units by default, on whole units: `drawing({ viewBox: frame(marks), label }, marks)`.

A line counts with its stroke width, a clipped group such as `detail` counts as its lens, and a label counts as a box 0.6 of its font size wide per character, which is exact for a monospace font. A 3D view is a mark too, so a camera can keep its default `origin` and the frame follows the part. Pass the marks of several moments together to hold one frame through an animation.
