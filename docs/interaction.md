# Make a drawing interactive

Wrap the part that reacts in a native `<g>` and give the `<g>` its handlers. This load slides along a beam, and `toPoint` turns the pointer into `viewBox` units:

```tsx
import { toPoint } from "@understudy-build/figure/dom"
import * as Fig from "@understudy-build/figure/react"
import { useState, type PointerEvent } from "react"

export function Beam() {
  const [x, setX] = useState(200)

  function slide(event: PointerEvent<SVGGElement>) {
    const load = event.currentTarget
    if (!load.ownerSVGElement || !load.hasPointerCapture(event.pointerId)) return
    const [at] = toPoint(event, load.ownerSVGElement)
    setX(Math.round(Math.min(360, Math.max(100, at))))
  }

  return (
    <Fig.Figure
      viewBox={[0, 0, 400, 150]}
      label={`Load ${x - 40} mm from the wall`}
      attrs={{ style: "touch-action:none" }}
    >
      <Fig.Path d="M40 80H360" />
      <Fig.Dimension from={[40, 80]} to={[x, 80]} offset={36} label={`${x - 40} mm`} />
      <g
        style={{ cursor: "ew-resize" }}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={slide}
      >
        <Fig.Arrow from={[x, 20]} to={[x, 80]} tone="accent" strokeWidth={6} />
      </g>
    </Fig.Figure>
  )
}
```

Solid, Svelte and Vue take the same `<g>` with their own handler syntax: `onPointerDown`, `onpointerdown` and `@pointerdown`.

Figure adds no handler props, on purpose. A `Mark` has to serialize to a string and run in a worker, where a function means nothing, so a function in `attrs` throws a `TypeError`.

## Listen without a framework

Tag the parts with a `data-*` attribute and listen once, on the `<svg>`.

```ts
import { drawing, point, text } from "@understudy-build/figure"
import { draw } from "@understudy-build/figure/dom"

const stations = ["Intake", "Filter", "Outlet"]
const line = (chosen: string) =>
  drawing({ viewBox: [0, 0, 360, 100], label: `Pipeline, ${chosen} chosen` }, [
    ...stations.map((name, i) =>
      point([60 + i * 120, 40], {
        radius: 14,
        open: name !== chosen,
        attrs: { "data-station": name },
      }),
    ),
    text(chosen, { at: [180, 80] }),
  ])

const svg = document.querySelector<SVGSVGElement>("#line")
if (svg) {
  draw(line("Intake"), svg)
  svg.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return
    const name = event.target.closest<SVGElement>("[data-station]")?.dataset["station"]
    if (name) draw(line(name), svg)
  })
}
```

[`draw`](frameworks.md#vanilla-dom) keeps the `<svg>` and every node whose tag stays in its place, so the listener is added once.

## Drag a part

```ts
import {
  drawing,
  element,
  group,
  path,
  text,
  type Mark,
  type Point,
} from "@understudy-build/figure"
import { draw, toPoint } from "@understudy-build/figure/dom"

function box(name: string, [x, y]: Point): Mark {
  return group(
    [
      element("rect", {
        attrs: {
          x: -44,
          y: -20,
          width: 88,
          height: 40,
          fill: "var(--fig-paper, white)",
        },
      }),
      text(name, { at: [0, 0] }),
    ],
    { "data-part": name, transform: `translate(${x} ${y})`, style: "cursor:grab;user-select:none" },
  )
}

export function plant(svg: SVGSVGElement): void {
  const parts = new Map<string, Point>([
    ["pump", [90, 60]],
    ["filter", [260, 130]],
    ["tank", [430, 60]],
  ])
  const render = () =>
    draw(
      drawing(
        {
          viewBox: [0, 0, 520, 190],
          label: "Pump, filter and tank on one pipe",
          attrs: { style: "touch-action:none" },
        },
        [
          path("M" + [...parts.values()].map(([x, y]) => `${x} ${y}`).join("L")),
          ...Array.from(parts, ([name, at]) => box(name, at)),
        ],
      ),
      svg,
    )

  /** What each pointer drags, and how far from the middle of the part it took hold. */
  const held = new Map<number, { name: string; grip: Point }>()
  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !(event.target instanceof Element)) return
    const node = event.target.closest<SVGElement>("[data-part]")
    const name = node?.dataset["part"] ?? ""
    const at = parts.get(name)
    if (!node || !at) return
    node.setPointerCapture(event.pointerId)
    const [x, y] = toPoint(event, svg)
    held.set(event.pointerId, { name, grip: [at[0] - x, at[1] - y] })
  })
  svg.addEventListener("pointermove", (event) => {
    const drag = held.get(event.pointerId)
    if (!drag) return
    const [x, y] = toPoint(event, svg)
    parts.set(drag.name, [x + drag.grip[0], y + drag.grip[1]])
    render()
  })
  svg.addEventListener("lostpointercapture", (event) => held.delete(event.pointerId))

  render()
}
```

Call `plant` with an `<svg>` of the page. [Full example](../examples/Drag.ts)

- Pointer capture sends every later move to the part, even when the pointer runs ahead of it or leaves the drawing. It holds because `draw` keeps the part's node. Keep the list of marks in one order while a part is held: moving it to the end to raise it gives its node to another part.
- `touch-action:none` stops a finger from scrolling the page and cancelling the drag. Set it on the root: Chromium ignores it on a `<g>`. A swipe that starts anywhere on the drawing then no longer scrolls the page.
- `toPoint` follows the letterboxing from `preserveAspectRatio`, CSS sizes and the transforms of ancestors. It returns root units, before the `transform` of any group.
- `toPoint` throws an `Error` when the `<svg>` is detached, hidden with `display:none` or has no size, since no point of the drawing is under the pointer then. It reads only `clientX` and `clientY`, so any object with the two will do.

## Focus and press a part

```ts
import { drawing, group, path, point } from "@understudy-build/figure"
import { draw } from "@understudy-build/figure/dom"

export function valve(svg: SVGSVGElement): void {
  let open = false
  const render = () =>
    draw(
      drawing({ viewBox: [0, 0, 240, 120], label: "Supply line", attrs: { role: "group" } }, [
        path("M20 60H88M152 60H220"),
        group(
          [
            point([120, 60], { radius: 32, open: true }),
            path(open ? "M88 60H152" : "M120 28V92", { tone: "accent", strokeWidth: 3 }),
          ],
          {
            "data-valve": "",
            role: "button",
            tabindex: 0,
            "aria-label": "Supply valve open",
            "aria-pressed": String(open),
          },
        ),
      ]),
      svg,
    )
  const press = (event: Event) => {
    if (!(event.target instanceof Element) || !event.target.closest("[data-valve]")) return
    event.preventDefault()
    open = !open
    render()
  }
  svg.addEventListener("click", press)
  svg.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") press(event)
  })

  render()
}
```

[Full example](../examples/Valve.ts)

The root of a drawing is `role="img"`, which hides everything inside it from assistive tech, so a drawing with parts to press needs `attrs: { role: "group" }`. Its `label` then names the group. Each part needs a `tabindex`, a role and a name of its own, and its state in ARIA: `aria-pressed` here.

An SVG `<g>` with `role="button"` gets no key handling from the browser, so listen for Enter and Space. Focus stays on the part through each redraw because its node does. A part that can only be dragged is out of reach of the keyboard: give it arrow keys, or an input beside the drawing.

## Widen a thin target

A line one unit wide is hard to hit. Draw it a second time, wide and transparent.

```ts
import { drawing, frame, group, path } from "@understudy-build/figure"

const d = "M40 60H200V90"
const pipe = path(d)
const target = path(d, {
  stroke: "transparent",
  strokeWidth: 16,
  attrs: { "pointer-events": "stroke" },
})

export const plan = drawing({ viewBox: frame([pipe]), label: "Return pipe" }, [
  group([pipe, target], { "data-pipe": "return" }),
])
// frame([pipe]) is [23, 43, 194, 64], frame([pipe, target]) is [16, 36, 208, 78]
```

`frame` counts a transparent stroke like any other, so pass it only the marks a reader sees. Here the target would have added 7 units on each side: half its width, less what the visible line already took.
