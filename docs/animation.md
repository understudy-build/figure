# Animate a drawing

Figure ships no animation primitives, on purpose. A drawing is a function of its inputs, so animating one means changing a number over time and drawing again. Timing, easing, springs, scroll and gestures are a library of their own, and we would rather keep Figure small than ship a second-rate copy of one.

We recommend [Motion](https://www.npmjs.com/package/motion). Every animation in this repository's [Storybook](../stories/Animation.stories.tsx) runs on it.

```sh
pnpm add motion
```

## Animate an input

```tsx
import * as Fig from "@understudy-build/figure/react"
import { animate } from "motion"
import { useEffect, useState } from "react"

export function Sweep() {
  const [degrees, setDegrees] = useState(0)
  useEffect(() => {
    const playback = animate(0, 270, { duration: 2, ease: "easeInOut", onUpdate: setDegrees })
    return () => playback.stop()
  }, [])

  const center: Fig.Point = [140, 136]
  const angle = (degrees * Fig.turn) / 360
  return (
    <Fig.Figure viewBox={[0, 0, 280, 272]} label="Dial sweeping to 270°">
      <Fig.Scale kind="radial" center={center} radius={96} steps={120} />
      <Fig.Arrow from={center} to={Fig.polar(center, { angle, radius: 102 })} tone="accent" />
      <Fig.Angle at={center} from={0} to={angle} radius={40} label={`${Math.round(degrees)}°`} />
    </Fig.Figure>
  )
}
```

Animate the number the drawing is computed from, not the SVG elements it produces. The needle, the arc and the label all come from `degrees`, so they cannot disagree halfway through. A CSS transition on the needle's `transform` would turn the needle and leave the arc and the label behind.

Any frame is then reproducible from its number: a slider can scrub it, a test can assert on it, and `toSvg` can render it on a server.

## Run several steps on one timeline

```ts
import { cubicBezier, transform } from "motion"

const ease = cubicBezier(0.55, 0.02, 0.22, 1)

/** How far a step that runs between two points of the timeline has come, from 0 to 1. */
export function phase(progress: number, bounds: [number, number]) {
  return transform(progress, bounds, [0, 1], { ease })
}

export function exploded(progress: number) {
  return {
    lift: 40 * phase(progress, [0.1, 0.45]),
    spin: (Math.PI / 2) * phase(progress, [0.5, 0.9]),
  }
}
```

Animate one `progress` from 0 to 1 and derive every moving value from it. `transform` stays at 0 before a step starts and at 1 after it ends, so steps can follow each other or overlap without a timeline object, and seeking to any `progress` gives the right frame.

## Grow a dimension

Skip the dimension at zero length. While the span grows, pass an empty label to draw the guides and arrows alone. Reserve 20 units beyond the estimated label width for two eight-unit arrowheads and two units of clearance on each side.

```ts
import { dimension, width } from "@understudy-build/figure"

const minimum = width("50 mm") + 20

export function travel(progress: number) {
  const span = 200 * progress
  if (span === 0) return []

  const label = Math.round(span / 4) + " mm"
  return [dimension([0, 0], { to: [span, 0], label: span >= minimum ? label : "" })]
}
```

Use the widest expected label for the threshold so the text appears once, even when the number gains a digit. For a different font size, pass the same size to `width(label, size)` and the dimension’s `attrs["font-size"]`.

## Draw a line on

```tsx
import * as Fig from "@understudy-build/figure/react"

export function Trace({ d, progress }: { d: string; progress: number }) {
  return (
    <Fig.Path
      d={d}
      attrs={{ pathLength: 1, "stroke-dasharray": "1 1", "stroke-dashoffset": 1 - progress }}
    />
  )
}
```

`pathLength: 1` makes the dash pattern count in fractions of the path, whatever its real length.

## Turn a camera

```tsx
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"
import { animate } from "motion"
import { useEffect, useState } from "react"

const part = space.lathe(
  [
    [14, 0],
    [44, 0],
    [44, 12],
    [26, 12],
    [26, 60],
    [14, 60],
  ],
  { ring: true },
)

export function Turntable() {
  const [azimuth, setAzimuth] = useState(0)
  useEffect(() => {
    const playback = animate(0, Fig.turn, {
      duration: 12,
      ease: "linear",
      repeat: Infinity,
      onUpdate: setAzimuth,
    })
    return () => playback.stop()
  }, [])

  const camera = space.camera({ origin: [140, 130], azimuth, zoom: 1.6 })
  return (
    <Fig.Figure viewBox={[0, 0, 280, 200]} label="Bushing on a turntable">
      <Fig.Mark of={space.view(camera, [{ solid: part, shade: true }]).mark} />
    </Fig.Figure>
  )
}
```

Covered lines depend on the view, so a 3D drawing has to be drawn again for each frame; rotating the finished SVG cannot reveal what was hidden. Build solids once, outside the component, and see [Keep it fast](space.md#keep-it-fast) for what a frame costs.

## Hold the frame still

A `viewBox` measured on every tick follows the drawing, so the picture shakes. Measure a few moments once, outside the component, and use that frame for every tick.

```ts
import { frame, turn } from "@understudy-build/figure"
import * as space from "@understudy-build/figure/space"

const part = space.box([120, 40, 20])
const at = (azimuth: number) =>
  space.view(space.camera({ azimuth, zoom: 1.6 }), [{ solid: part, shade: true }]).mark

const viewBox = frame([0, 1, 2, 3, 4, 5, 6, 7].map((step) => at((step / 8) * turn)))
// [-113, -99, 226, 172]: 226 wide for the bar seen side on, 172 tall for the bar seen end on
```

## Without a framework

With `<svg id="dial"></svg>` in the page:

```ts
import { arrow, drawing, polar, scale, turn, type Point } from "@understudy-build/figure"
import { draw } from "@understudy-build/figure/dom"
import { animate } from "motion"

const center: Point = [140, 136]
const dial = (degrees: number) =>
  drawing({ viewBox: [0, 0, 280, 272], label: "Dial sweeping to 270°" }, [
    scale({ kind: "radial", center, radius: 96, steps: 120 }),
    arrow(center, { to: polar(center, { angle: (degrees * turn) / 360, radius: 102 }) }),
  ])

const svg = document.querySelector<SVGSVGElement>("#dial")
if (svg) animate(0, 270, { duration: 2, onUpdate: (degrees) => draw(dial(degrees), svg) })
```

`draw` changes only what differs from the frame before, so a [part being dragged or holding focus](interaction.md) keeps its node while the drawing moves.

## Respect reduced motion

```ts
import { animate } from "motion"

export function play(draw: (progress: number) => void) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) draw(1)
  else animate(0, 1, { duration: 2, onUpdate: draw })
}
```

Draw the last frame and skip the playback, so the reader still gets the finished drawing.
