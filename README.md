<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img alt="" src="docs/images/logo.svg" width="88">
  </picture>
  <br>
  Figure
</h1>

Figure draws technical illustrations in SVG. In React, a single state value can move a point, resize a measurement and update its label.

## Draw a measurement

These examples use React 18 or newer.

```sh
pnpm add @understudy-build/figure
```

Before the first release, run `pnpm install && pnpm build && pnpm pack` in this repository. In your app, use `pnpm add` with the printed tarball path.

Paste this into `App.tsx` and drag the slider. The first sample stays put while the second moves along the ruler. Figure keeps the arrows and label aligned with both samples.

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

Each millisecond spans five drawing units. The label uses the original time so changing the scale leaves the measurement intact. For a left-to-right span, a negative offset puts the arrows above the points.

[See the React example with two waveforms](examples/React.tsx) · [Try it in Storybook](#run-the-examples)

## Magnify a detail

Pass `<Dial degrees={0} />` an angle from a sensor, a slider or a parent component. The lens stays fixed on the right edge. As the pointer passes through zero, its tip moves through the close-up too.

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

The same JSX describes the original and the close-up. Each lens needs a unique SVG clip ID across the page. React’s `useId` keeps the ID stable, and the prefix and replacement keep it valid for Figure.

## Theme a group of drawings

Save the dial above as `Dial.tsx`. A provider can wrap a whole article without adding a DOM element. The two dials below share a background, typeface and line weight. The second provider changes only the accent.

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

For a single drawing, pass `theme` to `Fig.Figure`. Use `tone="accent"` for the active geometry and `tone="muted"` for secondary labels. A direct `stroke` or `fill` takes precedence over the tone.

[Customize the six themes](docs/themes.md) · [Compare palettes in Storybook](http://127.0.0.1:6007/?path=/story/themes--comparison-sheet)

## Other rendering targets

[Solid](docs/frameworks.md#solid), [Svelte](docs/frameworks.md#svelte) and [Vue](docs/frameworks.md#vue) expose the same components. Each framework is an optional peer. The [framework guide](docs/frameworks.md) shows the same interaction in all four.

For a drawing shared with a server, build a mark with the dependency-free core and pass it to `<Fig.Figure drawing={drawing} />`. Choose either a complete drawing or a `viewBox`, `label` and children. [Export a standalone SVG](docs/themes.md#export-an-svg) with `fig.toSvg`, or use `toElement` from `@understudy-build/figure/dom` in a browser.

## Choose a primitive

| To draw                                 | Use                                                         |
| --------------------------------------- | ----------------------------------------------------------- |
| A point, construction line or direction | `Fig.Point`, `Fig.Guide`, `Fig.Arrow`                       |
| A measurement or callout                | `Fig.Dimension`, `Fig.Leader`, `Fig.Text`                   |
| A ruler or graduated dial               | `Fig.Scale`                                                 |
| A close-up of existing components       | `Fig.Detail`                                                |
| A custom shape or transform             | `Fig.Path`, native `<circle>`, `<g>` and other SVG elements |

A linear scale with 60 intervals has 61 ticks. A radial scale closes at its first tick and draws 60. By default every fifth tick is long, starting at zero. Long ticks measure 14 units and short ticks measure 5.

Use `Fig.polar(center, { angle, radius })` to position marks around a dial. Angles start on the positive x-axis and increase clockwise in radians. A quarter turn is `Fig.turn / 4`. Set `aspect` to scale the vertical radius. For 3D models, `Fig.projection()` returns an isometric projection. Override the origin and axis vectors for a different view.

[See the projection example](stories/Primitives.stories.ts) · [Explore the mip pyramid](stories/Examples.stories.ts)

## Style and validate drawings

Use `strokeWidth`, `stroke`, `fill` and `opacity` directly on primitives. For other SVG attributes, use their SVG names in `attrs`, as in `attrs={{ "stroke-dasharray": "4 5" }}`.

Choose the label positions and leave enough space for the longest value. Figure throws `RangeError` for invalid dimensions such as identical measurement endpoints, a nonpositive lens radius or fractional tick counts. It throws `TypeError` for malformed SVG names or lens IDs.

Pass user text as labels. `toSvg` escapes text and quoted attributes, but arbitrary SVG can contain scripts and external references. Keep tag names, attributes and paths under application control. Bound user-supplied tick counts before constructing a scale.

For another rendering target, call a mark with a [renderer](src/svg.ts). It receives each tag, its SVG attributes and either text or already rendered children. The [DOM adapter](src/dom.ts) shows how to use this interface.

## Run the examples

Use Node 24.11 or newer and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm storybook
```

Open [the React signal delay](http://127.0.0.1:6007/?path=/story/frameworks--react) and drag the slider to move the second waveform. In [the rotary encoder](http://127.0.0.1:6007/?path=/story/examples--rotary-encoder), turn the pointer past 62°. Expand **SVG source** to inspect the result. In **Frameworks**, compare the same signal delay in four apps. The toolbar switches between Paper and Ink.

In **Animation**, scrub through [the optical assembly](http://127.0.0.1:6007/?path=/story/animation--exploded-view) or follow the violet band around [the trefoil](http://127.0.0.1:6007/?path=/story/animation--projection). Select a chapter to pause at that step. With reduced motion enabled, these stories start on their final frame.

Drag the [orientation cube](http://127.0.0.1:6007/?path=/story/animation--orbit) to rotate it. Select **Move** or hold Shift to slide it across the canvas. Choose **X**, **Y** or **Z** to constrain either action to a local axis. **Spin** turns the cube around the selected axis, or Y in free mode.

The [Storybook player](stories/animation/player.tsx) uses Motion to animate one number from 0 to 1. Each [timed scene](stories/animation) computes its geometry from that value. Motion is a development dependency. Apps can supply progress from a slider, a scroll position or their own animation library.

- `pnpm check` checks formatting, lint, types, unit and server rendering tests, the ESM build, bundle size and the packed package in an isolated project.
- `pnpm build-storybook` writes the gallery to `storybook-static/`.
- `pnpm exec playwright install chromium` installs the browser for `pnpm test-storybook`, which builds the gallery and tests the interactions.
- `pnpm exec changeset` records a package change for release.

## License

MIT
