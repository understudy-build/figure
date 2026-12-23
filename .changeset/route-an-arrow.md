---
"@understudy-build/figure": minor
---

Shrink fillets with their sides. `curve(steps, { fillet: 12, fit: true })` brings a fillet that needs more of a side than the side has down to what fits, where it throws a `RangeError` without `fit`. Radii follow the sides without a jump, so a routed edge or an animated box keeps drawing while its sides shrink to nothing. A curve whose fillets all fit is unchanged.

Put an arrowhead on a curve. `<Fig.Arrow along={curve} />` in React, Solid, Svelte and Vue, and `arrowAlong(curve, style)` in the core, draw an open curve with a head at its end that leans into an arc as the heads of `angle` do.

Size a box around a label. `width(label, size)` returns the width `frame` and `check` give a label: 0.6 of its font size per character.
