---
"@understudy-build/figure": minor
---

Shrink fillets with their sides. `curve(steps, { fillet: 12, fit: true })` brings a fillet that needs more of a side than the side has down to what fits, where it throws a `RangeError` without `fit`. Radii follow the sides without a jump, so a routed edge or an animated box keeps drawing while its sides shrink to nothing. A curve whose fillets all fit is unchanged.
