<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img alt="" src="docs/images/logo.svg" width="88">
  </picture>
  <br>
  Figure
</h1>

Figure draws technical illustrations in SVG from coordinates and state, keeping scales, arrows, callouts, and measurements aligned as values change.

https://github.com/user-attachments/assets/2257e5fb-3085-4468-81f1-d9b794e9e3a9

## Draw a measurement

```sh
pnpm add @understudy-build/figure
```

`@understudy-build/figure/react` requires React 18 or newer as a peer dependency.

![A ruler with two samples marked 48 milliseconds apart](docs/images/delay.svg)

```tsx
import * as Fig from "@understudy-build/figure/react"
import { useState } from "react"

export default function App() {
  const [ms, setMs] = useState(48)
  const start: Fig.Point = [40, 90]
  const end: Fig.Point = [40 + ms * 5, 90]

  return (
    <>
      <Fig.Figure viewBox={[0, 0, 560, 130]} label={`Delay of ${ms} ms`}>
        <Fig.Scale kind="linear" from={start} length={480} steps={96} major={8} />
        <Fig.Point at={start} />
        <Fig.Point at={end} tone="accent" />
        <Fig.Dimension from={start} to={end} offset={-50} label={`${ms} ms`} />
      </Fig.Figure>
      <label>
        Delay
        <input
          type="range"
          min="16"
          max="96"
          value={ms}
          onChange={(event) => setMs(event.currentTarget.valueAsNumber)}
        />
      </label>
    </>
  )
}
```

Positive `offset` (default `24`) places the dimension 90° clockwise from the direction of the span. For a span running right, that means below. For a span running up, it means to the right. Negate the offset to switch sides. Vertical labels follow the span. Other labels read left to right. [Full waveform example](examples/React.tsx).

A dimension leaves two units on each side of the label when space permits. On short spans the arrows keep a head’s length of shaft at each end, so the lines can cross the text. [Show the label when it fits](docs/animation.md#grow-a-dimension).

Set `attrs={{ "font-size": 26 }}` directly on `Fig.Dimension` or `Fig.Angle` to size the gap for larger text. Figure computes the gap before it sees the surrounding group or theme, so inherited sizes leave the default gap for 13-unit text.

![At size 26 the line shows between words when the group sets the size. Setting it on the dimension clears the label.](docs/images/clearance.svg)

## Magnify a detail

![A graduated dial and a fourfold close-up of the pointer at zero degrees](docs/images/dial.svg)

```tsx
import * as Fig from "@understudy-build/figure/react"
import { useId } from "react"

export function Dial({ degrees }: { degrees: number }) {
  const id = "rim-" + useId().replace(/[^\w-]/g, "")
  const center: Fig.Point = [140, 136]
  const tip = Fig.polar(center, { angle: (degrees * Fig.turn) / 360, radius: 102 })
  const dial = (
    <g>
      <Fig.Point at={center} radius={116} open />
      <Fig.Scale kind="radial" center={center} radius={96} steps={120} />
      <Fig.Arrow from={center} to={tip} tone="accent" strokeWidth={2} />
      <Fig.Point at={center} />
    </g>
  )

  return (
    <Fig.Figure viewBox={[0, 0, 560, 272]} label={`Dial at ${degrees}°`}>
      {dial}
      <Fig.Detail id={id} at={[242, 136]} center={[424, 136]} radius={88} zoom={4}>
        {dial}
      </Fig.Detail>
      <Fig.Text at={[424, 246]}>4×</Fig.Text>
    </Fig.Figure>
  )
}
```

`Fig.Detail` clips and scales its children inside a circular inset, so the same JSX renders both the source and the close-up. Every lens needs a page-unique SVG `id` matching `/^[a-zA-Z_][\w-]*$/`; prefixing and stripping colons from `useId()` keeps the ID valid and stable.

## Draw solids

[![Nine animated studies: a turbofan, a radial engine, a ball valve in section, a gear train, a Hopf fibration, a camera stage, an escapement, a transfer orbit and a phased array](docs/images/studies.png)](stories/Studies.stories.tsx)

`@understudy-build/figure/space` turns, cuts and lights 3D parts, and draws them as vector line work with hidden lines removed or dashed.

```tsx
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

const block = space.extrude(
  [
    [-40, -30],
    [40, -30],
    [40, 30],
    [-40, 30],
  ],
  { depth: 24 },
)
const pin = space.lathe([
  [0, 0],
  [12, 0],
  [12, 60],
  [0, 60],
])

export function Assembly({ azimuth }: { azimuth: number }) {
  const { mark } = space.view(space.camera({ origin: [140, 130], azimuth }), [
    { solid: block, shade: true },
    { solid: pin, tone: "accent", hidden: true },
  ])
  return (
    <Fig.Figure viewBox={[0, 0, 280, 200]} label="Pin through a block">
      <Fig.Mark of={mark} />
    </Fig.Figure>
  )
}
```

The pin passes through the block, so its buried part is dashed. Nothing is painted over: covered lines are computed, and the drawing works on any background. The [guide to solids](docs/space.md) covers sections, drilled and joined parts, perspective, shading styles, marks drawn on a part and callouts.

## Draw curves

```tsx
import { curve, offset } from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"

const plate = curve(
  [
    [-60, -40],
    [60, -40],
    [60, 40],
    [-60, 40],
  ],
  { fillet: 12 },
)

export const Plate = () => (
  <Fig.Figure viewBox={[-80, -60, 160, 120]} label="Plate">
    <Fig.Path d={plate} />
    <Fig.Path d={offset(plate, -6)} tone="muted" />
  </Fig.Figure>
)
```

A curve is lines and circular arcs: rounded corners, arcs through a point or about a center, offsets and copies repeated around a center. `Fig.Path` draws it with exact SVG arcs, and `space.extrude` and `space.lathe` take it as an outline or profile. The [guide to curves](docs/curves.md) covers fillets, corners that shrink with their sides, smooth corners, arrows along a curve, offsets and errors.

## Theme drawings

```tsx
import * as Fig from "@understudy-build/figure/react"
import { blueprint } from "@understudy-build/figure/themes"

import { Dial } from "./Dial"

export function Bearings() {
  return (
    <Fig.ThemeProvider theme={blueprint}>
      <Dial degrees={0} />
      <Fig.ThemeProvider theme={{ accent: "#67e8f9" }}>
        <Dial degrees={30} />
      </Fig.ThemeProvider>
    </Fig.ThemeProvider>
  )
}
```

`Fig.ThemeProvider` adds no wrapper DOM element, and nested providers merge with their parent. Pass `theme` directly to `Fig.Figure` to override a single drawing, or set `--fig-*` CSS custom properties on an ancestor.

Inside a figure, `tone` (`"ink"`, `"muted"`, or `"accent"`) selects a palette color via `currentColor`; an explicit `stroke` or `fill` takes precedence. See [themes and SVG export](docs/themes.md) for the six built-in presets, CSS tokens, and precedence rules.

## Animate a drawing

```tsx
import { animate } from "motion"
import { useEffect, useState } from "react"

import { Dial } from "./Dial"

export function Sweep() {
  const [degrees, setDegrees] = useState(0)
  useEffect(() => {
    const playback = animate(0, 270, { duration: 2, ease: "easeInOut", onUpdate: setDegrees })
    return () => playback.stop()
  }, [])
  return <Dial degrees={Math.round(degrees)} />
}
```

Figure ships no animation primitives, on purpose: a drawing is a function of its inputs, so animate an input and the needle, its close-up and the label move together. Timing and easing are a library of their own, and we recommend [Motion](https://www.npmjs.com/package/motion) for them. The [animation guide](docs/animation.md) covers timelines, line traces, turning cameras and reduced motion.

## Export an SVG file

```ts
import { dimension, drawing, scale, toSvg } from "@understudy-build/figure"
import { paper } from "@understudy-build/figure/themes"

const ruler = drawing({ viewBox: [0, 0, 560, 130], label: "Delay of 48 ms" }, [
  scale({ kind: "linear", from: [40, 90], length: 480, steps: 96, major: 8 }),
  dimension([40, 90], { to: [280, 90], offset: -50, label: "48 ms" }),
])

const svg = toSvg(ruler, { theme: paper })
// <svg fill="none" color="#191918" … viewBox="0 0 560 130" role="img" aria-label="Delay of 48 ms">…</svg>
```

The core entry point has no dependencies and touches no DOM, so it runs in Node, a worker or an edge function. It exports every primitive as a lower-case function with the component's props as its options (`Fig.Dimension` is `dimension`) and `drawing` in place of `Fig.Figure`. A standalone file cannot read page CSS: pass a full preset and `toSvg` writes its colors, weights and fonts as plain values, which rasterizers such as resvg and `sharp` draw as a browser does.

`drawing` returns a `Mark`, and the same mark goes to `draw` from `@understudy-build/figure/dom` to show and update it in a page, or to `<Fig.Figure drawing={ruler} />` to render it in an app. See the [framework and core guide](docs/frameworks.md).

## Frame a drawing

```ts
import { dimension, drawing, frame, scale } from "@understudy-build/figure"

const marks = [
  scale({ kind: "linear", from: [40, 90], length: 480, steps: 96, major: 8 }),
  dimension([40, 90], { to: [280, 90], offset: -50, label: "48 ms" }),
]

const ruler = drawing({ viewBox: frame(marks), label: "Delay of 48 ms" }, marks)
// frame(marks) is [23, 15, 514, 106]
```

`frame` measures the marks and returns the `viewBox` that holds them, on whole units, with a `margin` of 16 around them: `frame(marks, { margin: 40 })` leaves more. Nothing is cut off and no extent is guessed.

- A line counts with its stroke width, and a clipped group such as `detail` counts as its lens.
- A label counts as a box 0.6 of its font size wide per character. That is exact for a monospace font and a little wide for most others. `width("48 ms")` returns that number at the default size of 13, and `width("48 ms", 20)` at 20: use it to size a box around a label, and `check` agrees with the box. The framework entries export it too, as `Fig.width`.
- A [3D view](docs/space.md#set-up-the-camera) is a mark too, so its camera can keep the default `origin`.
- An animated drawing needs one frame for all its moments: [pass the marks of several together](docs/animation.md#hold-the-frame-still).

## Check the labels

```ts
import { check, dimension, leader, path, text } from "@understudy-build/figure"

const marks = [
  path("M40 120H360"),
  dimension([40, 120], { to: [70, 120], label: "30 mm", offset: -30 }),
  text("pivot", { at: [200, 120] }),
  leader([360, 120], { to: [400, 150], label: "free end" }),
]

check(marks, { viewBox: [0, 0, 420, 200] })
// [
//   { kind: "crossed", label: "30 mm", at: [55, 90] },
//   { kind: "crossed", label: "pivot", at: [200, 120] },
//   { kind: "outside", label: "free end", at: [437.2, 150] },
// ]
```

`check` lists the labels a reader cannot read whole, with the middle of each. An empty list is a pass, so `expect(check(marks, { viewBox })).toEqual([])` holds a figure to it in a test, and a script can print the list before anyone looks at a rendering.

| Kind      | The label                                                                    |
| --------- | ---------------------------------------------------------------------------- |
| `outside` | Reaches past the `viewBox`. Skipped when no `viewBox` is passed              |
| `crossed` | Has a stroked line running through it, such as a span tighter than its label |
| `overlap` | Shares space with a later label, named in `other`                            |

A label is the same box [`frame`](#frame-a-drawing) measures, less one unit on each side so a line may touch it. `check` tests stroke centerlines, including guides and hatching, even at zero opacity. It skips marks under a clip path or with `display="none"`. Omit a hidden mark from the list if it should take no space.

A pass can still look crowded. Inspect thick strokes, arrowheads and the actual font at the intended display size. Figure leaves label placement to you so labels stay put during animation.

## Primitives and geometry

| To draw                                  | Use                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| A point, construction line, or direction | `Fig.Point`, `Fig.Guide`, `Fig.Arrow`                                                |
| A measurement, callout, or label         | `Fig.Dimension`, `Fig.Angle`, `Fig.Leader`, `Fig.Text`                               |
| A linear ruler or radial dial            | `Fig.Scale`                                                                          |
| A circular magnified inset               | `Fig.Detail`                                                                         |
| A 3D part or any core `Mark`             | `Fig.Mark`                                                                           |
| A custom shape or transform              | `Fig.Path`, native `<circle>`, `<g>`, or other SVG elements                          |
| A torque, a flow or a routed edge        | `Fig.Arrow along={curve}` with a [curve](docs/curves.md#put-an-arrowhead-on-a-curve) |
| A shape of lines and arcs                | [`curve`](docs/curves.md), `circle`, then `Fig.Path`                                 |
| A region lined like a section            | `Fig.Hatch`                                                                          |

- `Fig.Arrow` takes `from` and `to`, or `along` with an open curve, never both. The core mark is `arrow(from, { to })` or `arrow(curve)`.
- A linear `Fig.Scale` starts at `from` and runs `length` units to the right, with `steps + 1` ticks pointing down. To run down from `[40, 20]` with ticks pointing left, pass `from={[40, 20]}` and `attrs={{ transform: "rotate(90 40 20)" }}`. SVG rotations use degrees.
- A radial `Fig.Scale` draws `steps` ticks, closing at tick 0. Both scales default to `major` 5, `majorLength` 14 and `minorLength` 5.
- `Fig.polar(center, { angle, radius, aspect })` measures `angle` clockwise in radians from the positive x-axis (`Fig.turn / 4` is a quarter turn); `aspect` scales the vertical radius (default `1`).
- `Fig.Hatch` draws parallel strokes inside path data or a [curve](docs/curves.md). Set `pitch` for spacing (default 5) and `angle` for direction in clockwise radians (default −π/4). Nested outlines leave holes. Adjacent regions with the same pitch and angle share their rows. The core mark is `hatch(outline, { pitch, angle })`.
- `Fig.projection({ origin, x, y, z })` returns a 3D-to-2D parallel projection defaulting to an isometric view at `[0, 0]`. See [projection stories](stories/Primitives.stories.ts) and [examples](stories/Examples.stories.ts).

## Styling, validation, and safety

Pass `tone`, `stroke`, `strokeWidth`, `fill`, and `opacity` directly on primitives, as props on a component and as options on a core mark: `<Fig.Arrow from={a} to={b} tone="accent" strokeWidth={2} />` is `arrow(a, { to: b, tone: "accent", strokeWidth: 2 })`. For other SVG attributes, pass their SVG names in `attrs`, such as `attrs={{ "stroke-dasharray": "4 5" }}`.

`attrs` on `Fig.Figure` or `drawing` goes on the root `<svg>`. The `label` is always written as its `aria-label`. Its `role` is `img`, which hides the parts of a drawing from assistive tech; pass `attrs={{ role: "group" }}` when a part can be focused or pressed.

Figure validates inputs at render time:

- `RangeError`: non-finite coordinates or numbers, non-positive lengths, radii, zooms, or viewBox dimensions, or non-integer/non-positive scale `steps` and `major`.
- `RangeError` from `hatch` for a nonpositive or nonfinite pitch, a nonfinite angle, or an outline spanning over a million rows or exceeding safe integer row indices.
- `RangeError` from `frame`: marks that draw no shape or label, or a negative `margin`.
- `TypeError`: an option a core mark does not take, such as `"stroke-width"` outside `attrs`, invalid SVG tag or attribute names, an attribute value that is neither a string nor a number (such as an [event handler](docs/interaction.md) or a style object; an attribute set to `undefined` is left out), malformed `Detail` IDs, or passing `drawing` alongside `viewBox`, `label`, `attrs`, or children on `Figure`.

Pass untrusted user input only as labels or text content. `toSvg` escapes text and quoted attribute values, not arbitrary SVG semantics; keep tag names, attribute names, and path data under application control and cap user-supplied `steps`.

## Other frameworks

[Solid](docs/frameworks.md#solid), [Svelte](docs/frameworks.md#svelte), and [Vue](docs/frameworks.md#vue) expose the same components as React, each as an optional peer dependency.

To target another renderer, invoke any `Mark` with a [`Renderer`](src/svg.ts) function; [src/dom.ts](src/dom.ts) builds and updates DOM nodes with one.

To drag, press or focus parts of a drawing, in a framework or without one, see the [interaction guide](docs/interaction.md).

## Run the studies

Requires Node 24.11 or newer and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm storybook
```

Open **Studies → Index Sheet** for every animated study and four interactive ones. Drag across a drawing or use the slider with the arrow keys. In Possible paths, click a knot or focus it and press Space.

- [Two silhouettes](stories/studies/Silhouettes.tsx) uses `projection` to show how 193 cubes can cast the same triangle and disk as 1,327 cubes.
- [Moiré dial](stories/studies/Moire.tsx) stacks two spiral gratings on a radial `Scale`. Lift the top sheet to see where the 25× motion comes from.
- [Ordinal ruler](stories/studies/Ruler.tsx) stretches one interval of a linear scale. The group means tie at 3× and switch order beyond it.
- [Possible paths](stories/studies/Paths.tsx) draws 924 routes with `Path`. Cycle a knot through required, excluded and open, or try two conflicting rules.

Storybook also includes interactive framework comparisons, theme sheets, and Motion-driven animation scenes (Motion is a dev dependency only).

## Draw data

[![Nine drawings of global temperature, pulsar signals, tides, terrain, the periodic table, discoveries, carbon dioxide, regression and Minard’s march](docs/images/data.png)](stories/data/README.md)

Open **Data → Index Sheet** in Storybook. In [Global temperature, turned](stories/data/Turned.tsx), watch a lathe cut a temperature chart, then rotate it to read the years. In [Find the tidal day](stories/data/Drum.tsx), change the length of one turn until high waters line up.

See the [nine films and their sources](stories/data/README.md) or [export a film](CONTRIBUTING.md#draw-a-film) to MP4, GIF or PNG.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) lists the checks to run before a pull request and explains the drawing-time comparison CI posts on each one.

## License

MIT
