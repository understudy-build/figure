---
"@understudy-build/figure": minor
---

Drag, press and focus parts of a drawing without a framework. `draw(mark, svg)` from `@understudy-build/figure/dom` draws into an `<svg>` of the page, and the same call updates it: a tag drawn again in the same place keeps its DOM node, so listeners, focus and pointer capture survive every frame. `toPoint(event, svg)` turns a pointer event into `viewBox` units, under letterboxing, CSS sizes and transforms. The new interaction guide covers both, along with handlers in each framework and wider hit areas.

`attrs.role` now replaces the `img` role of a drawing's root, which hid focusable parts from assistive tech. The label is still written as `aria-label`.

An attribute value that is neither a string nor a number throws a `TypeError`. A handler or a style object in `attrs` used to be written out as text. An attribute set to `undefined` is left out, where `toSvg` used to write `undefined`.
