<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img alt="" src="docs/images/logo.svg" width="88">
  </picture>
  <br>
  Figure
</h1>

Figure draws technical illustrations in SVG from coordinates and state, keeping scales, arrows, callouts, and measurements aligned as values change.

https://github.com/user-attachments/assets/6bfbf6aa-6864-49c0-82c8-ea954f5839e4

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

For a left-to-right span, a negative `offset` places the dimension above the line and a positive `offset` places it below (default `24`). Labels stay upright if `from` and `to` are reversed. [Full waveform example](examples/React.tsx).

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

The pin passes through the block, so its buried part is dashed. Nothing is painted over: covered lines are computed, and the drawing works on any background. The [guide to solids](docs/space.md) covers sections, perspective, shadows and callouts.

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

A curve is lines and circular arcs: rounded corners, arcs through a point or about a center, offsets and copies repeated around a center. `Fig.Path` draws it with exact SVG arcs, and `space.extrude` and `space.lathe` take it as an outline or profile. The [guide to curves](docs/curves.md) covers fillets, smooth corners, offsets and errors.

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

## Primitives and geometry

| To draw                                  | Use                                                         |
| ---------------------------------------- | ----------------------------------------------------------- |
| A point, construction line, or direction | `Fig.Point`, `Fig.Guide`, `Fig.Arrow`                       |
| A measurement, callout, or label         | `Fig.Dimension`, `Fig.Angle`, `Fig.Leader`, `Fig.Text`      |
| A linear ruler or radial dial            | `Fig.Scale`                                                 |
| A circular magnified inset               | `Fig.Detail`                                                |
| A 3D part or any core `Mark`             | `Fig.Mark`                                                  |
| A custom shape or transform              | `Fig.Path`, native `<circle>`, `<g>`, or other SVG elements |
| A shape of lines and arcs                | [`curve`](docs/curves.md), `circle`, then `Fig.Path`        |

- `Fig.Scale` draws `steps + 1` ticks for `kind="linear"` (including both endpoints) and `steps` ticks for `kind="radial"` (closing at tick 0). Defaults: `major` `5`, `majorLength` `14`, `minorLength` `5`.
- `Fig.polar(center, { angle, radius, aspect })` measures `angle` clockwise in radians from the positive x-axis (`Fig.turn / 4` is a quarter turn); `aspect` scales the vertical radius (default `1`).
- `Fig.projection({ origin, x, y, z })` returns a 3D-to-2D parallel projection defaulting to an isometric view at `[0, 0]`. See [projection stories](stories/Primitives.stories.ts) and [examples](stories/Examples.stories.ts).

## Styling, validation, and safety

Pass `tone`, `stroke`, `strokeWidth`, `fill`, and `opacity` directly on primitives. For other SVG attributes, pass their SVG names in `attrs`, such as `attrs={{ "stroke-dasharray": "4 5" }}`.

Figure validates inputs at render time:

- `RangeError`: non-finite coordinates or numbers, non-positive lengths, radii, zooms, or viewBox dimensions, or non-integer/non-positive scale `steps` and `major`.
- `TypeError`: invalid SVG tag or attribute names, malformed `Detail` IDs, or passing `drawing` alongside `viewBox`, `label`, `attrs`, or children on `Figure`.

Pass untrusted user input only as labels or text content. `toSvg` escapes text and quoted attribute values, not arbitrary SVG semantics; keep tag names, attribute names, and path data under application control and cap user-supplied `steps`.

## Other frameworks, core SVG, and DOM

[Solid](docs/frameworks.md#solid), [Svelte](docs/frameworks.md#svelte), and [Vue](docs/frameworks.md#vue) expose the same components as optional peer dependencies.

For server-rendered SVG strings or framework-free apps, build a `Mark` with the dependency-free core (`@understudy-build/figure`) and render it with `toSvg`, mount it with `toElement` from `@understudy-build/figure/dom`, or pass it to `<Fig.Figure drawing={drawing} />`. See the [framework and core guide](docs/frameworks.md).

To target another renderer, invoke any `Mark` with a [`Renderer`](src/svg.ts) function; [src/dom.ts](src/dom.ts) is a minimal reference implementation.

## Local development

Requires Node 24.11 or newer and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm storybook
```

Open **Studies → Index Sheet** for twenty animated studies and four interactive ones. Drag across a drawing or use the slider with the arrow keys. In Possible paths, click a knot or focus it and press Space.

- [Two silhouettes](stories/studies/Silhouettes.tsx) uses `projection` to show how 193 cubes can cast the same triangle and disk as 1,327 cubes.
- [Moiré dial](stories/studies/Moire.tsx) stacks two spiral gratings on a radial `Scale`. Lift the top sheet to see where the 25× motion comes from.
- [Ordinal ruler](stories/studies/Ruler.tsx) stretches one interval of a linear scale. The group means tie at 3× and switch order beyond it.
- [Possible paths](stories/studies/Paths.tsx) draws 924 routes with `Path`. Cycle a knot through required, excluded and open, or try two conflicting rules.

Storybook also includes interactive framework comparisons, theme sheets, and Motion-driven animation scenes (Motion is a dev dependency only).

- `pnpm check`: format, lint, typecheck, unit/SSR tests, build, bundle size, and packed consumer test.
- `pnpm build-storybook`: build the static gallery into `storybook-static/`.
- `pnpm test-storybook`: build Storybook and run Playwright tests (run `pnpm exec playwright install chromium` once first).
- `pnpm exec changeset`: record a changeset for release.

### Compare drawing time

Run `pnpm frames origin/main HEAD` after installing dependencies. Replace the two refs with any local commits. Each build uses its commit’s `src` and the same scenes and dependencies from your checkout. Uncommitted library changes do not count.

CI compares the pull request’s merge result with its first parent, the tip of the target branch. Both builds include changes already on that branch. Scenes run in four parallel groups. Append a number from 1 to 4 to the local command to repeat one group.

Each scene runs separately in Node at 0%, 37% and 71% of its timeline, including SVG serialization. The suite covers every orbit study and two grid sizes for boxes and turned pins, each with edges, shading or dots. **New (not compared)** means the candidate rendered all three frames but the base could not build, load or draw that scene. The log shows the base error. A candidate error fails the job. Other scenes still run.

Each trial runs twice with fresh workers so each build starts first once. After four warmup pairs, the builds take turns going first. Each run keeps the frame times from the middle of nine pairs ranked by candidate/base ratio. The trial combines the two runs with a geometric mean to balance the cost of starting first.

The job summary shows the median of three trials per scene. A group fails if any scene takes over 20% longer or if the geometric mean of its scene ratios exceeds 1.07. The mean gives each scene equal weight and requires at least three comparisons.

On pull requests from this repository, CI updates one comment after each push. It shows the mean change and scene count for each group, then the frame times from each scene’s median trial. Slower and new scenes come first. Milliseconds depend on the runner, so compare the percentages. The overall mean covers all compared scenes and does not affect the verdict.

If a group has no results, the comment names it and reports the other groups. Fork and Dependabot pull requests keep the job summaries and skip the comment.

## License

MIT
