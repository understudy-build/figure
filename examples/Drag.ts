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
