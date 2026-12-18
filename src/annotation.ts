import { coordinates, polar, positive, turn, type Point } from "./geometry.ts"
import { barb, fontSize, guide, shaft, stroke, point, text, width } from "./marks.ts"
import { element, group, type Attributes, type Mark } from "./svg.ts"

/** How far a line stops from the label it would otherwise run under. */
const clear = 2

/** Offset is signed along the local normal. Labels stay upright on reversed spans. */
export function dimension(
  from: Point,
  {
    to,
    label,
    offset = 24,
    attrs,
  }: { to: Point; label: string; offset?: number; attrs?: Attributes },
): Mark {
  const dx = to[0] - from[0],
    dy = to[1] - from[1]
  const heading = (Math.atan2(dy, dx) * 180) / Math.PI
  const length = Math.hypot(dx, dy)
  positive(length, "dimension length")
  const mid: Point = [length / 2, offset]
  const overhang = offset + Math.sign(offset) * 5
  // The line stops short of the label, since a halo covers letters but not the space between
  // words.
  const after = width(label) / 2 + clear
  return group(
    [
      guide([0, 0], { to: [0, overhang] }),
      guide([length, 0], { to: [length, overhang] }),
      stroke(shaft(mid, { to: [0, offset], after })),
      stroke(shaft(mid, { to: [length, offset], after })),
      text(label, {
        at: mid,
        attrs: {
          "paint-order": "stroke",
          stroke: "var(--fig-paper, white)",
          "stroke-width": "var(--fig-halo, 5)",
          ...(Math.abs(heading) > 90 ? { transform: "rotate(180 " + coordinates(mid) + ")" } : {}),
        },
      }),
    ],
    { ...attrs, transform: "translate(" + coordinates(from) + ") rotate(" + heading + ")" },
  )
}

/** Measure from one direction to another, in radians. Positive sweeps run clockwise on screen. */
export function angle(
  center: Point,
  {
    from,
    to,
    radius,
    label,
    attrs,
  }: { from: number; to: number; radius: number; label: string; attrs?: Attributes },
): Mark {
  positive(radius, "radius")
  const sweep = to - from
  if (!(Math.abs(sweep) <= turn)) throw new RangeError("An angle spans at most one turn")
  const at = (direction: number, reach = radius) =>
    polar(center, { angle: direction, radius: reach })
  // A narrow angle has no room for arrowheads, so they shrink with it.
  const head = Math.min(barb, (Math.abs(sweep) * radius) / 3)
  const wings = (direction: number, side: number) =>
    [-0.45, 0.45]
      .map((lean) => {
        const tip = at(direction)
        const wing = polar(tip, {
          angle: direction + side * (turn / 4) + (side * head) / radius / 2 + lean,
          radius: head,
        })
        return "M" + coordinates(wing) + "L" + coordinates(tip)
      })
      .join("")
  const side = Math.sign(sweep)
  const middle = from + sweep / 2
  // The arc stops short of the label too. The label lies level, so how much of the arc it covers
  // depends on which way the arc runs there.
  const reach = Math.min(
    (width(label) / 2 + clear) / Math.abs(Math.sin(middle)),
    (fontSize / 2 + clear) / Math.abs(Math.cos(middle)),
  )
  const gap = Math.max(0, Math.min(reach, (Math.abs(sweep) * radius) / 2 - head)) / radius
  const curve = (end: number) =>
    "A" + [radius, radius, 0, 0, side > 0 ? 1 : 0].join(" ") + " " + coordinates(at(end))
  // Two arcs, because a single one cannot close a full turn.
  const arc = curve(middle - side * gap) + "M" + coordinates(at(middle + side * gap)) + curve(to)
  return group(
    [
      guide(center, { to: at(from, radius + 5) }),
      guide(center, { to: at(to, radius + 5) }),
      ...(side
        ? [stroke("M" + coordinates(at(from)) + arc + wings(from, side) + wings(to, -side))]
        : []),
      text(label, {
        at: at(middle),
        attrs: {
          "paint-order": "stroke",
          stroke: "var(--fig-paper, white)",
          "stroke-width": "var(--fig-halo, 5)",
        },
      }),
    ],
    attrs,
  )
}

/** The elbow depends only on the two anchors, never on a font-width estimate. */
export function leader(
  at: Point,
  { to, label, attrs }: { to: Point; label: string; attrs?: Attributes },
): Mark {
  const side = to[0] >= at[0] ? 1 : -1
  const elbow = to[0] - side * Math.min(18, Math.abs(to[0] - at[0]) / 2)
  return group(
    [
      stroke("M" + coordinates(at) + "L" + coordinates([elbow, to[1]]) + "H" + to[0]),
      point(at, { radius: 2 }),
      text(label, {
        at: [to[0] + side * 6, to[1]],
        attrs: { "text-anchor": side === 1 ? "start" : "end" },
      }),
    ],
    attrs,
  )
}

export function detail(
  {
    id,
    at,
    center,
    radius,
    zoom,
    attrs,
  }: {
    id: string
    at: Point
    center: Point
    radius: number
    zoom: number
    attrs?: Attributes
  },
  children: readonly Mark[],
): Mark {
  if (!/^[a-zA-Z_][\w-]*$/.test(id)) throw new TypeError("Expected a simple SVG id")
  positive(radius, "radius")
  positive(zoom, "zoom")
  const outline = element("circle", { attrs: { r: radius } })
  const transform = "translate(" + coordinates(center) + ")"
  const source = "scale(" + zoom + ") translate(" + coordinates([-at[0], -at[1]]) + ")"
  return group(
    [
      element("defs", { children: [element("clipPath", { attrs: { id }, children: [outline] })] }),
      guide(at, { to: center }),
      element("circle", {
        attrs: { cx: at[0], cy: at[1], r: radius / zoom, "stroke-dasharray": "3 4" },
      }),
      group(
        [
          point([0, 0], { radius, open: true, attrs: { stroke: "none" } }),
          group([group(children, { transform: source })], { "clip-path": "url(#" + id + ")" }),
          outline,
        ],
        { transform },
      ),
    ],
    attrs,
  )
}
