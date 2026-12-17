---
"@understudy-build/figure": minor
---

Model richer parts in `@understudy-build/figure/space`. `join`, `carve` and `overlap` combine two closed solids, so a part can be drilled, counterbored or built from a boss on a plate, and it still draws with clean outlines and hatched sections. `sweep` carries a flat profile or a `curve` along a path and miters its corners, `loft` blends through 3D sections into a solid or, with `open: true`, a thin surface such as a blade, and `extrude` takes `rim: { round }` or `rim: { bevel }` to finish its top and bottom edges.

Outlines are truer too. A flat side next to a narrow fillet no longer bulges several pixels past the part, a `sphere` with few `steps` keeps its whole outline, and `cut` keeps the creases of the solid it is given.
