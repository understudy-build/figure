# @understudy-build/figure

## 0.3.0

### Minor Changes

- [#6](https://github.com/understudy-build/figure/pull/6) [`2383555`](https://github.com/understudy-build/figure/commit/2383555c80bc37ef476c535c258760b80cd8bffc) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Draw outlines with lines and circular arcs instead of hand-computed point lists. `curve` lays out points, arcs through a point or about a center, and fillets, including smooth squircle corners. `offset`, `move`, `mirror` and `repeat` derive new outlines, `circle` makes a circle, and `points` samples any curve. `Fig.Path` in every adapter and the core `path` draw a curve with exact SVG arcs, and `space.extrude` and `space.lathe` accept a curve as outline, hole or profile.

- [#9](https://github.com/understudy-build/figure/pull/9) [`8daa865`](https://github.com/understudy-build/figure/commit/8daa865e8ab8759a1cfda08a3dbe107b88f11096) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Model richer parts in `@understudy-build/figure/space`. `join`, `carve` and `overlap` combine two closed solids, so a part can be drilled, counterbored or built from a boss on a plate, and it still draws with clean outlines and hatched sections. `sweep` carries a flat profile or a `curve` along a path and miters its corners, `loft` blends through 3D sections into a solid or, with `open: true`, a thin surface such as a blade, and `extrude` takes `rim: { round }` or `rim: { bevel }` to finish its top and bottom edges.

  Outlines are truer too. A flat side next to a narrow fillet no longer bulges several pixels past the part, a `sphere` with few `steps` keeps its whole outline, and `cut` keeps the creases of the solid it is given.

- [#10](https://github.com/understudy-build/figure/pull/10) [`a6bbb30`](https://github.com/understudy-build/figure/commit/a6bbb3034bc0e8372b2cf4f673c60ddb1b7d20c2) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Shade 3D parts in four hands, and let lines fade with depth, in `@understudy-build/figure/space`. A shaded solid takes `hatch: "line" | "cross" | "dot" | "contour"`: slanted lines as before, lines crossed in the darkest tone, dots that thicken away from the light, or rings and lines that follow a turned part's form. Solids and wires take `weight` to bring one part forward or set it back, and `view(camera, parts, { fade })` thins and lightens lines from the nearest part of the scene to the farthest. Drawings that use none of these render exactly as before.

- [#8](https://github.com/understudy-build/figure/pull/8) [`25d214c`](https://github.com/understudy-build/figure/commit/25d214c2d07e8f6a68b73597f15e2cef49440b17) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Draw any flat mark on a plane in 3D. Pass `space.surface(marks, { at, rotate })` to `space.view` to engrave a dial on a part, label a lid or attach a dimension that turns with it. Lines and curves are projected exactly, strokes keep their page weight, solids hide marks as they hide wires, fills are clipped to what shows, and text stays real `<text>`.

### Patch Changes

- [#11](https://github.com/understudy-build/figure/pull/11) [`e7d6fe0`](https://github.com/understudy-build/figure/commit/e7d6fe00d6979b89676119486d669e649688b1c1) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - `space.view` finds covered lines faster and draws the same SVG, byte for byte. Measured in Node on an Apple M1 Max, a frame of the turbofan study drops from about 44 ms to about 28 ms and the chip package from about 21 ms to about 12 ms. Across the 16 studies that draw solids, frames take between 6% and 46% less time.

## 0.2.0

### Minor Changes

- [#3](https://github.com/understudy-build/figure/pull/3) [`be98d6b`](https://github.com/understudy-build/figure/commit/be98d6b09f489fd8d11041e306c5adcfdb16071c) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Draw 3D parts as vector line work with the new `@understudy-build/figure/space` entry point: solids from outlines, profiles and paths, section cuts, perspective, hidden lines, hatched shade and cast shadows. `Fig.Mark` places any core mark inside a composed figure, and `Fig.Angle` (`angle` in the core) measures between two directions.

## 0.1.0

### Minor Changes

- [`0196086`](https://github.com/understudy-build/figure/commit/0196086fdbba40dc952b11a7657823684a4df811) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Initial release of `@understudy-build/figure`. Compose SVG illustrations with scales, dimensions, leaders, magnified details, and projections. Use the dependency-free core to render SVG markup or DOM elements, or compose components in React, Solid, Svelte, and Vue. Share a palette with `ThemeProvider`, override individual figures, and export drawings with any of six presets.
