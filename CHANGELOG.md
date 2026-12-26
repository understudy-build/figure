# @understudy-build/figure

## 0.8.1

### Patch Changes

- [#35](https://github.com/understudy-build/figure/pull/35) [`75da22c`](https://github.com/understudy-build/figure/commit/75da22c837bb61d73c61cff424aced56a042b801) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - `dimension` and `angle` now leave room for the font size set directly on the mark through `attrs["font-size"]`. Previously, the line or arc could cross a larger label even when the span had enough room.

## 0.8.0

### Minor Changes

- [#33](https://github.com/understudy-build/figure/pull/33) [`7c1629d`](https://github.com/understudy-build/figure/commit/7c1629d8fea9fa6cc864af0d5c6254f45de27253) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Drag, press and focus parts of a drawing without a framework. `draw(mark, svg)` from `@understudy-build/figure/dom` draws into an `<svg>` of the page, and the same call updates it: a tag drawn again in the same place keeps its DOM node, so listeners, focus and pointer capture survive every frame. `toPoint(event, svg)` turns a pointer event into `viewBox` units, under letterboxing, CSS sizes and transforms. The new interaction guide covers both, along with handlers in each framework and wider hit areas.

  `attrs.role` now replaces the `img` role of a drawing's root, which hid focusable parts from assistive tech. The label is still written as `aria-label`.

  An attribute value that is neither a string nor a number throws a `TypeError`. A handler or a style object in `attrs` used to be written out as text. An attribute set to `undefined` is left out, where `toSvg` used to write `undefined`.

- [#33](https://github.com/understudy-build/figure/pull/33) [`7c1629d`](https://github.com/understudy-build/figure/commit/7c1629d8fea9fa6cc864af0d5c6254f45de27253) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Shrink fillets with their sides. `curve(steps, { fillet: 12, fit: true })` brings a fillet that needs more of a side than the side has down to what fits, where it throws a `RangeError` without `fit`. Radii follow the sides without a jump, so a routed edge or an animated box keeps drawing while its sides shrink to nothing. A curve whose fillets all fit is unchanged.

  Put an arrowhead on a curve. `<Fig.Arrow along={curve} />` in React, Solid, Svelte and Vue, and `arrow(curve, style)` in the core, draw an open curve with a head at its end that leans into an arc as the heads of `angle` do.

  Size a box around a label. `width(label, size)` returns the width `frame` and `check` give a label: 0.6 of its font size per character.

## 0.7.1

### Patch Changes

- [#31](https://github.com/understudy-build/figure/pull/31) [`37b9260`](https://github.com/understudy-build/figure/commit/37b926014a1e3a6703220edc36bc448553a4e2ee) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - `space.view` draws a frame in a little over half the time. Measured in Node on an Apple M1 Max, the turbofan study drops from about 23 ms to about 14 ms and the ball valve from about 19 ms to about 11 ms. `hatch: "dot"` now shades every face in view; it used to leave faces seen at a steep angle blank.

## 0.7.0

### Minor Changes

- [#29](https://github.com/understudy-build/figure/pull/29) [`11ae18f`](https://github.com/understudy-build/figure/commit/11ae18fb95a99be65ce8edbfcd557a2a3dbb9c32) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Use `hatch` or the React, Solid, Svelte and Vue `Hatch` components to line a path or curve with evenly spaced strokes. Nested outlines leave holes.

  Set `fill` on a solid in `space.view` to tint its visible faces. Nearer parts hide the paint, and lines stay above it.

## 0.6.0

### Minor Changes

- [#27](https://github.com/understudy-build/figure/pull/27) [`c45e65b`](https://github.com/understudy-build/figure/commit/c45e65bd39803eb728a08221fbcbac9f17665c64) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Style a core mark with the options a component takes as props. `point`, `guide`, `arrow`, `path`, `text`, `scale`, `dimension`, `angle`, `leader` and `detail` now take `tone`, `stroke`, `strokeWidth`, `fill` and `opacity` directly: `arrow(from, { to, tone: "accent", strokeWidth: 2 })`, as `<Fig.Arrow tone="accent" strokeWidth={2} />` already did. `attrs` still takes any other SVG attribute under its SVG name, and still wins over an option.

  Two things change for existing calls:

  - `path(d, attrs)` is now `path(d, style)`. `tone`, `stroke`, `fill` and `opacity` keep working as before; any other SVG attribute moves into `attrs`: `path(d, { "stroke-width": 2 })` becomes `path(d, { strokeWidth: 2 })`, and `path(d, { transform })` becomes `path(d, { attrs: { transform } })`.
  - An option a mark does not take now throws a `TypeError` that names it. A misplaced key, such as `tone` next to `attrs` before this release, used to be dropped without a word in an untyped script.

  `group` and `element` keep taking plain SVG attributes, and the framework components are unchanged.

## 0.5.0

### Minor Changes

- [#24](https://github.com/understudy-build/figure/pull/24) [`efb02c1`](https://github.com/understudy-build/figure/commit/efb02c1a7c76c4464fcceccb1bc6b757882e08b1) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - List the labels a reader cannot read whole. `check(marks, { viewBox })` returns one entry for each label that reaches past the `viewBox` (`outside`), has a stroked line running through it (`crossed`), or shares space with another label (`overlap`), with the label's text and the middle of its box. An empty list is a pass, so it works as a test assertion and as a first look before rendering.

  `check` only reports. Figure still never moves a label on its own: a label that dodged its neighbors would jump from frame to frame in an animation.

- [#23](https://github.com/understudy-build/figure/pull/23) [`e2b4740`](https://github.com/understudy-build/figure/commit/e2b47409bc6e5754adeee1eac9f2e011f6c09f45) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Measure a drawing instead of guessing its `viewBox`. `frame(marks, { margin })` returns the `viewBox` that holds a list of marks with a margin around them, 16 units by default, on whole units: `drawing({ viewBox: frame(marks), label }, marks)`.

  A line counts with its stroke width, a clipped group such as `detail` counts as its lens, and a label counts as a box 0.6 of its font size wide per character, which is exact for a monospace font. A 3D view is a mark too, so a camera can keep its default `origin` and the frame follows the part. Pass the marks of several moments together to hold one frame through an animation.

- [#22](https://github.com/understudy-build/figure/pull/22) [`08eef75`](https://github.com/understudy-build/figure/commit/08eef7582b522ecf57f7c48e59ff1520f724c75e) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Export files that draw the same outside a browser. resvg, librsvg (`sharp`, `rsvg-convert`) and similar readers ignore CSS custom properties, `calc()` and a CSS background, so an exported figure lost its paper, its label halos, its tones and its 3D line weights there.

  `toSvg` now writes every theme value it knows in place of its `var(--fig-*)`, works out the 3D line weights, and paints the paper as a `<rect>` behind the drawing. Pass a full preset and the file holds no custom property reference. A value no theme sets stays `var(--fig-*, fallback)`, so markup rendered without a theme still follows the page's CSS. `toSvg` also repeats `stroke="currentColor"` on a toned line, which resvg needs to color it.

  The presets name system monospace fonts (`SFMono-Regular`, `Menlo`, `Consolas`, `DejaVu Sans Mono`) between `ui-monospace` and `monospace`, since resvg resolves neither generic name on most machines. Rendering in a page through `toElement` or an adapter is unchanged apart from that font list.

## 0.4.0

### Minor Changes

- [#20](https://github.com/understudy-build/figure/pull/20) [`94ba447`](https://github.com/understudy-build/figure/commit/94ba447d8fcdf1b6599334bfa83c0b00f902818b) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Style a core arrow, and keep measurement lines out of their labels.

  `arrow` now takes its end and attributes in an options object, like `guide` and `dimension`: `arrow(from, { to, attrs })`. This replaces `arrow(from, to)`, which could not take a tone or a stroke width without a wrapping group. `Fig.Arrow` is unchanged.

  The line of a `dimension` and the arc of an `angle` now stop short of the label instead of running under it. The label's halo covers letters but not the space between words, so a line used to show through a label such as "0.5 m". Arrowheads keep their size, and a span tighter than its label keeps a head's length of line at each end.

### Patch Changes

- [#19](https://github.com/understudy-build/figure/pull/19) [`6e933fd`](https://github.com/understudy-build/figure/commit/6e933fd57bb5491c17be830d52d8c5dcce674784) Thanks [@nicolastoulemont](https://github.com/nicolastoulemont)! - Ship the guides inside the package, under `docs/`, so they can be read offline next to the types, and add a guide to animating drawings with Motion.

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
