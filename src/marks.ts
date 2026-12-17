import { commands, type Curve } from "./curve.ts"
import { coordinates, positive, type Point } from "./geometry.ts"
import { element, type Attributes, type Mark } from "./svg.ts"

export function point(
  [cx, cy]: Point,
  { radius = 3, open = false, attrs }: { radius?: number; open?: boolean; attrs?: Attributes } = {},
): Mark {
  positive(radius, "radius")
  return element("circle", {
    attrs: {
      cx,
      cy,
      r: radius,
      ...(open ? { fill: "var(--fig-paper, white)" } : { fill: "currentColor", stroke: "none" }),
      ...attrs,
    },
  })
}

export function guide(
  from: Point,
  { to, dashed = false, attrs }: { to: Point; dashed?: boolean; attrs?: Attributes },
): Mark {
  return element("line", {
    attrs: {
      x1: from[0],
      y1: from[1],
      x2: to[0],
      y2: to[1],
      opacity: "var(--fig-guide, 0.3)",
      ...(dashed ? { "stroke-dasharray": "3 5" } : {}),
      ...attrs,
    },
  })
}

export function path(d: string | Curve, attrs?: Attributes): Mark {
  return stroke(typeof d === "string" ? d : commands(d), attrs)
}

/** A path from data alone, so marks that never draw a curve leave curves out of the bundle. */
export function stroke(d: string, attrs?: Attributes): Mark {
  return element("path", { attrs: { d, ...attrs } })
}

export function text(
  value: string | readonly Mark[],
  { at: [x, y], attrs }: { at: Point; attrs?: Attributes },
): Mark {
  return element("text", {
    attrs: {
      x,
      y,
      fill: "currentColor",
      stroke: "none",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      ...attrs,
    },
    children: value,
  })
}

export function arrow(from: Point, to: Point): Mark {
  return stroke(arrowData(from, to))
}

export function arrowData(from: Point, to: Point): string {
  const d = "M" + coordinates(from) + "L" + coordinates(to)
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
  const length = Math.min(8, Math.hypot(to[0] - from[0], to[1] - from[1]) / 3)
  positive(length, "arrow length")
  const wing = (dir: number) =>
    coordinates([to[0] - length * Math.cos(angle + dir), to[1] - length * Math.sin(angle + dir)])
  return d + "M" + wing(-0.45) + "L" + coordinates(to) + "L" + wing(0.45)
}
