---
"@understudy-build/figure": minor
---

Style a core mark with the options a component takes as props. `point`, `guide`, `arrow`, `path`, `text`, `scale`, `dimension`, `angle`, `leader` and `detail` now take `tone`, `stroke`, `strokeWidth`, `fill` and `opacity` directly: `arrow(from, { to, tone: "accent", strokeWidth: 2 })`, as `<Fig.Arrow tone="accent" strokeWidth={2} />` already did. `attrs` still takes any other SVG attribute under its SVG name, and still wins over an option.

Two things change for existing calls:

- `path(d, attrs)` is now `path(d, style)`. `tone`, `stroke`, `fill` and `opacity` keep working as before; any other SVG attribute moves into `attrs`: `path(d, { "stroke-width": 2 })` becomes `path(d, { strokeWidth: 2 })`, and `path(d, { transform })` becomes `path(d, { attrs: { transform } })`.
- An option a mark does not take now throws a `TypeError` that names it. A misplaced key, such as `tone` next to `attrs` before this release, used to be dropped without a word in an untyped script.

`group` and `element` keep taking plain SVG attributes, and the framework components are unchanged.
