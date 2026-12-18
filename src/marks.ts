import { commands, type Curve } from "./curve.ts"
import { coordinates, positive, type Point } from "./geometry.ts"
import { attributes, element, type Attributes, type Mark, type Style } from "./svg.ts"

export function point(
  [cx, cy]: Point,
  { radius = 3, open = false, ...style }: Style & { radius?: number; open?: boolean } = {},
): Mark {
  positive(radius, "radius")
  return element("circle", {
    attrs: {
      cx,
      cy,
      r: radius,
      ...(open ? { fill: "var(--fig-paper, white)" } : { fill: "currentColor", stroke: "none" }),
      ...attributes(style),
    },
  })
}

export function guide(
  from: Point,
  { to, dashed = false, ...style }: Style & { to: Point; dashed?: boolean },
): Mark {
  return element("line", {
    attrs: {
      x1: from[0],
      y1: from[1],
      x2: to[0],
      y2: to[1],
      opacity: "var(--fig-guide, 0.3)",
      ...(dashed ? { "stroke-dasharray": "3 5" } : {}),
      ...attributes(style),
    },
  })
}

export function path(d: string | Curve, style: Style = {}): Mark {
  return stroke(typeof d === "string" ? d : commands(d), attributes(style))
}

/** A path from data alone, so marks that never draw a curve leave curves out of the bundle. */
export function stroke(d: string, attrs?: Attributes): Mark {
  return element("path", { attrs: { d, ...attrs } })
}

export function text(
  value: string | readonly Mark[],
  { at: [x, y], ...style }: Style & { at: Point },
): Mark {
  return element("text", {
    attrs: {
      x,
      y,
      fill: "currentColor",
      stroke: "none",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      ...attributes(style),
    },
    children: value,
  })
}

/** Nothing measures text, so a label counts as wide as a monospace font would set it. */
export function width(label: string, size: number = fontSize): number {
  return 0.6 * size * label.length
}
/** The size labels are set in unless a theme says otherwise. */
export const fontSize = 13

/** How long an arrowhead grows. An arrow under three times this takes a third of its length. */
export const barb = 8

export function arrow(from: Point, { to, ...style }: Style & { to: Point }): Mark {
  return stroke(shaft(from, { to }), attributes(style))
}

/**
 * Path data of an arrow. Its line can start some way after from, to leave room for a label, while
 * the head keeps the size the whole arrow gives it and always has its own length of line.
 */
export function shaft(from: Point, { to, after = 0 }: { to: Point; after?: number }): string {
  const run = Math.hypot(to[0] - from[0], to[1] - from[1])
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
  const length = Math.min(barb, run / 3)
  positive(length, "arrow length")
  const wing = (dir: number) =>
    coordinates([to[0] - length * Math.cos(angle + dir), to[1] - length * Math.sin(angle + dir)])
  const skip = Math.max(0, Math.min(after, run - length)) / run
  const start: Point = [from[0] + (to[0] - from[0]) * skip, from[1] + (to[1] - from[1]) * skip]
  const d = "M" + coordinates(start) + "L" + coordinates(to)
  return d + "M" + wing(-0.45) + "L" + coordinates(to) + "L" + wing(0.45)
}
