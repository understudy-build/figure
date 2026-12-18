import type { Point, Point3 } from "../geometry.ts"
import { stroke as drawn } from "../marks.ts"
import {
  apply,
  corners,
  ellipse,
  enter,
  outlines,
  root,
  straight,
  type Matrix,
  type Piece,
  type Scope,
} from "../outline.ts"
import { element, group, type Attributes, type Mark, type Renderer } from "../svg.ts"
import type { Tone } from "../theme.ts"
import type { Camera } from "./camera.ts"
import { fit, outside, type Box, type Covers } from "./cover.ts"
import { pose, type Pose } from "./solid.ts"
import { mix } from "./vector.ts"

/** What a view knows while it draws its parts. */
type Scene = { camera: Camera; eye: Covers; tolerance: number }
/** A part that draws itself, so a view without one leaves this module out of the bundle. */
export type Surface = { readonly draw: (scene: Scene) => Mark }

type Draw = (scope: Scope) => Mark[]
type Spot = { at: Point3; seen: Point3 | undefined }
/** A page position, perhaps with its nearness after it. */
type Flat = readonly [x: number, y: number, ...rest: number[]]

// Pixels a drawn chord may stray from the true curve.
const flatness = 0.05
// Pixels under which a line, or a gap in one, is left out.
const speck = 0.35
// Part of a label's box that has to be in view, so rounding never hides a whole label.
const whole = 0.999

const short = (value: number) => Math.round(value * 100) / 100
const fine = (value: number) => Math.round(value * 1e5) / 1e5

/** Cut a closed loop down to where height is positive. */
function clip<P extends object>(
  loop: readonly P[],
  { height, mix: between }: { height: (point: P) => number; mix: (a: P, b: P, t: number) => P },
): P[] {
  const out: P[] = []
  let a = loop.at(-1)!,
    ha = height(a)
  for (const b of loop) {
    const hb = height(b)
    if (ha > 0 !== hb > 0) out.push(between(a, b, ha / (ha - hb)))
    if (hb > 0) out.push(b)
    a = b
    ha = hb
  }
  return out
}
const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
]

type Edge = { x0: number; y0: number; x1: number; y1: number; owner: number; rise: number }
const level = (edge: Edge, x: number) =>
  edge.y0 + ((edge.y1 - edge.y0) * (x - edge.x0)) / (edge.x1 - edge.x0)

/**
 * The part of a region that no cover reaches, cut into trapezoids between the x of every corner
 * and crossing. Edges never cross inside a slab, so one ordering per slab is exact. Neighbors
 * share their sides, which cancel when the trapezoids fill as one path, so no seam shows.
 */
function expose(
  region: readonly (readonly Flat[])[],
  { evenodd, covers }: { evenodd: boolean; covers: readonly (readonly (readonly Point[])[])[] },
): { area: number; seen: number; d: string } {
  const edges: Edge[] = []
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const loop of region)
    for (const [x, y] of loop) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  const add = (loop: readonly Flat[], owner: number) => {
    let a = loop.at(-1)!
    for (const b of loop) {
      if (a[0] !== b[0]) {
        const [p, q] = a[0] < b[0] ? [a, b] : [b, a]
        if (q[0] > left && p[0] < right)
          edges.push({ x0: p[0], y0: p[1], x1: q[0], y1: q[1], owner, rise: a[0] < b[0] ? 1 : -1 })
      }
      a = b
    }
  }
  for (const loop of region) add(loop, -1)
  covers.forEach((loops, owner) => {
    for (const loop of loops) add(loop, owner)
  })
  const xs = [left, right]
  for (const { x0, x1 } of edges) xs.push(x0, x1)
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const e = edges[i]!,
        f = edges[j]!
      const lo = Math.max(e.x0, f.x0, left),
        hi = Math.min(e.x1, f.x1, right)
      if (hi <= lo || (e.owner >= 0 && e.owner === f.owner)) continue
      const near = level(e, lo) - level(f, lo),
        far = level(e, hi) - level(f, hi)
      if (near > 0 === far > 0 || near === 0 || far === 0) continue
      const x = lo + ((hi - lo) * near) / (near - far)
      const y = level(e, x)
      if (y >= top - 1 && y <= bottom + 1) xs.push(x)
    }
  const cuts = [...new Set(xs.filter((x) => x >= left && x <= right))].toSorted((a, b) => a - b)
  let area = 0,
    seen = 0,
    d = ""
  const parity = new Uint8Array(covers.length)
  for (let s = 1; s < cuts.length; s++) {
    const x0 = cuts[s - 1]!,
      x1 = cuts[s]!
    if (x1 - x0 < 1e-9) continue
    const middle = (x0 + x1) / 2
    const hits = edges
      .filter((edge) => edge.x0 < middle && edge.x1 > middle)
      .map((edge) => ({ edge, y: level(edge, middle) }))
      .toSorted((a, b) => a.y - b.y)
    parity.fill(0)
    let winding = 0,
      covered = 0
    let inside: Edge | undefined, open: Edge | undefined
    const span = (from: Edge, to: Edge) =>
      ((level(to, x0) - level(from, x0) + level(to, x1) - level(from, x1)) * (x1 - x0)) / 2
    for (const { edge } of hits) {
      if (edge.owner < 0) winding += edge.rise
      else {
        const flip = parity[edge.owner]! ^ 1
        parity[edge.owner] = flip
        covered += flip ? 1 : -1
      }
      const filled = evenodd ? winding % 2 !== 0 : winding !== 0
      if (filled && !inside) inside = edge
      else if (!filled && inside) {
        area += span(inside, edge)
        inside = undefined
      }
      const clear = filled && !covered
      if (clear && !open) open = edge
      else if (!clear && open) {
        seen += span(open, edge)
        const at = (x: number, y: number) => short(x) + " " + short(y)
        d +=
          "M" +
          at(x0, level(open, x0)) +
          "L" +
          at(x1, level(open, x1)) +
          "L" +
          at(x1, level(edge, x1)) +
          "L" +
          at(x0, level(edge, x0)) +
          "Z"
        open = undefined
      }
    }
  }
  return { area, seen, d }
}

function rest(attrs: Attributes, keep: readonly string[] = []): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(attrs))
    if (keep.includes(key) || !/^(d|x|y|x1|y1|x2|y2|cx|cy|r|transform)$/.test(key)) out[key] = value
  return out
}

/**
 * Put flat marks on the plane z = 0 of a pose, as a part for `view`. A unit of the marks is a unit
 * of the model, and their y axis points down the plane's y, so they read the right way round from
 * the side z points to. Lines and curves are projected as geometry with strokes at the weight the
 * marks ask for. Fills keep exactly the part no solid covers. A label shows only while all of its
 * box is in view, judged from its font size and length, and reads left to right from either side.
 */
export function surface(
  marks: readonly Mark[],
  { tone, attrs, ...where }: Pose & { tone?: Tone; attrs?: Attributes } = {},
): Surface {
  return {
    draw: (scene) =>
      group(project(marks, { ...scene, placed: pose(where) }), { ...(tone && { tone }), ...attrs }),
  }
}

function project(
  marks: readonly Mark[],
  { camera, eye, tolerance, placed }: Scene & { placed: (point: Point3) => Point3 },
): Mark[] {
  const lift = ([x, y]: Point): Point3 => placed([x, -y, 0])
  const sample = (local: Point): Spot => {
    const at = lift(local)
    return { at, seen: camera.clearance(at) > 0 ? camera.see(at) : undefined }
  }

  /** Points along a piece, close enough on the page that chords read as the curve. */
  function refine(piece: Piece, matrix: Matrix, out: Spot[]) {
    const step = (t0: number, a: Spot, t1: number, b: Spot, depth: number) => {
      if (!piece.straight) {
        const t = (t0 + t1) / 2
        const m = sample(apply(matrix, piece.at(t)))
        const split =
          depth < 3 ||
          (depth < 12 &&
            (a.seen && m.seen && b.seen
              ? Math.hypot(
                  m.seen[0] - (a.seen[0] + b.seen[0]) / 2,
                  m.seen[1] - (a.seen[1] + b.seen[1]) / 2,
                ) > flatness
              : Boolean(a.seen || m.seen || b.seen)))
        if (split) {
          step(t0, a, t, m, depth + 1)
          step(t, m, t1, b, depth + 1)
          return
        }
      }
      out.push(b)
    }
    step(0, out.at(-1)!, 1, sample(apply(matrix, piece.at(1))), 0)
  }
  function spots(outline: readonly Piece[], matrix: Matrix): Spot[] {
    const out = [sample(apply(matrix, outline[0]!.at(0)))]
    for (const piece of outline) refine(piece, matrix, out)
    return out
  }

  function stroke(lines: readonly Spot[][]): string {
    let d = ""
    let run: number[] = []
    const flush = () => {
      let length = 0
      for (let i = 2; i < run.length; i += 2)
        length += Math.hypot(run[i]! - run[i - 2]!, run[i + 1]! - run[i - 1]!)
      if (length >= 0.01) {
        d += "M" + short(run[0]!) + " " + short(run[1]!)
        for (let i = 2; i < run.length; i += 2) d += "L" + short(run[i]!) + " " + short(run[i + 1]!)
      }
      run = []
    }
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!,
          b = line[i]!
        if (!a.seen && !b.seen) {
          flush()
          continue
        }
        const ca = camera.clearance(a.at),
          cb = camera.clearance(b.at)
        const p = a.seen ?? camera.see(mix(a.at, b.at, (ca / (ca - cb)) * 1.0001)),
          q = b.seen ?? camera.see(mix(a.at, b.at, (ca / (ca - cb)) * 0.9999))
        const length = Math.hypot(q[0] - p[0], q[1] - p[1])
        if (length < 1e-9) continue
        const shown = outside(eye.hidden(p, q), speck / length)
        if (!shown.length) flush()
        for (const [from, to] of shown) {
          if (from > 0 || !a.seen || !run.length) {
            flush()
            run.push(p[0] + (q[0] - p[0]) * from, p[1] + (q[1] - p[1]) * from)
          }
          run.push(p[0] + (q[0] - p[0]) * to, p[1] + (q[1] - p[1]) * to)
          if (to < 1 || !b.seen) flush()
        }
      }
      flush()
    }
    return d
  }

  /** The covers in front of a flat region on the page, each cut to where it is in front. */
  function over(loops: readonly (readonly Point3[])[]) {
    const plane = fit(loops)
    if (!plane) return undefined
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity]
    let nearest = 0
    for (const loop of loops)
      for (const [x, y, w] of loop) {
        box[0] = Math.min(box[0], x)
        box[1] = Math.min(box[1], y)
        box[2] = Math.max(box[2], x)
        box[3] = Math.max(box[3], y)
        nearest = Math.max(nearest, w)
      }
    // Nearness is a ratio under perspective, so a fixed depth shrinks with its square.
    const slack =
      camera.distance < Infinity ? (tolerance * nearest * nearest) / camera.distance : tolerance
    const covers: Point[][][] = []
    for (const face of eye.within(box)) {
      const ahead = ([x, y]: readonly number[]) =>
        (face.a - plane.a) * x! + (face.b - plane.b) * y! + face.c - plane.c - slack
      if (
        Math.max(
          ahead([box[0], box[1]]),
          ahead([box[2], box[1]]),
          ahead([box[0], box[3]]),
          ahead([box[2], box[3]]),
        ) <= 0
      )
        continue
      const parts: Point[][] = []
      let start = 0
      for (const end of face.ends) {
        const loop: Point[] = []
        for (let i = start; i < end; i++) loop.push([face.xs[i]!, face.ys[i]!])
        const cut = clip(loop, { height: ahead, mix: lerp })
        if (cut.length > 2) parts.push(cut)
        start = end
      }
      if (parts.length) covers.push(parts)
    }
    return { box, covers }
  }

  function fill(lines: readonly Spot[][], evenodd: boolean): string {
    const loops = lines
      .map((line) =>
        clip(
          line.map(({ at }) => at),
          { height: camera.clearance, mix },
        ).map(camera.see),
      )
      .filter((loop) => loop.length > 2)
    const found = over(loops)
    if (!found) return ""
    const outline = () =>
      loops
        .map((loop) => "M" + loop.map(([x, y]) => short(x) + " " + short(y)).join("L") + "Z")
        .join("")
    if (!found.covers.length) return outline()
    const { area, seen, d } = expose(loops, { evenodd, covers: found.covers })
    return seen >= area * (1 - 1e-9) ? outline() : seen > 0 ? d : ""
  }

  function shape(pieces: readonly Piece[][], scope: Scope, attrs: Attributes): Mark[] {
    const lines = pieces.map((outline) => spots(outline, scope.matrix))
    const own = rest(attrs)
    const out: Mark[] = []
    if (scope.fill) {
      const d = fill(lines, attrs["fill-rule"] === "evenodd")
      if (d) out.push(drawn(d, scope.stroke ? { ...own, stroke: "none" } : own))
    }
    if (scope.stroke) {
      const d = stroke(lines)
      if (d) out.push(drawn(d, scope.fill ? { ...own, fill: "none" } : own))
    }
    return out
  }

  function label(value: string, scope: Scope, attrs: Attributes): Mark[] {
    const anchor: Point = [Number(attrs["x"] ?? 0), Number(attrs["y"] ?? 0)]
    const map = (local: Point) => apply(scope.matrix, local)
    const lifted = corners(value, attrs, scope).map((corner) => lift(map(corner)))
    if (lifted.some((corner) => camera.clearance(corner) <= 0)) return []
    const box = lifted.map(camera.see)
    const found = over([box])
    if (!found) return []
    if (found.covers.length) {
      const { area, seen } = expose([box], { evenodd: false, covers: found.covers })
      if (seen < area * whole) return []
    }
    // The projection near the anchor, as an affine map. Exact without perspective.
    const h = scope.size / 8
    const page = (dx: number, dy: number) => {
      const [x, y] = camera.see(lift(map([anchor[0] + dx, anchor[1] + dy])))
      return [x, y] as const
    }
    const [px, py] = page(0, 0)
    const [rx, ry] = page(h, 0),
      [lx, ly] = page(-h, 0),
      [dx, dy] = page(0, h),
      [ux, uy] = page(0, -h)
    // Seen from behind, a label turns about its anchor and keeps reading left to right. Its
    // anchor swaps ends, so it covers the same box on the page.
    const side = (rx - lx) * (dy - uy) - (ry - ly) * (dx - ux) < 0 ? -1 : 1
    const a = fine((side * (rx - lx)) / 2 / h),
      b = fine((side * (ry - ly)) / 2 / h),
      c = fine((dx - ux) / 2 / h),
      d = fine((dy - uy) / 2 / h)
    const e = px - a * anchor[0] - c * anchor[1],
      f = py - b * anchor[0] - d * anchor[1]
    const swap = { start: "end", end: "start" }[scope.anchor]
    return [
      element("text", {
        attrs: {
          ...rest(attrs, ["x", "y"]),
          ...(side < 0 && swap && { "text-anchor": swap }),
          transform: "matrix(" + [a, b, c, d, short(e), short(f)].join(" ") + ")",
        },
        children: value,
      }),
    ]
  }

  const read: Renderer<Draw> = (tag, { attrs, children }) => {
    for (const name of ["clip-path", "mask"])
      if (attrs[name] !== undefined)
        throw new TypeError("Cannot draw " + name + " on a surface, found on <" + tag + ">")
    const number = (name: string) => Number(attrs[name] ?? 0)
    if (tag === "g") {
      if (typeof children === "string") throw new TypeError("Expected marks in a group")
      return (scope) => {
        const inner = enter(scope, attrs)
        return [
          group(
            children.flatMap((child) => child(inner)),
            rest(attrs),
          ),
        ]
      }
    }
    if (tag === "text") {
      if (typeof children !== "string")
        throw new TypeError("A label on a surface takes plain text, not other tags")
      return (scope) => label(children, enter(scope, attrs), attrs)
    }
    const outline =
      tag === "path"
        ? () => outlines(String(attrs["d"] ?? ""))
        : tag === "line"
          ? () => [[straight([number("x1"), number("y1")], [number("x2"), number("y2")])]]
          : tag === "circle"
            ? () => {
                const r = number("r")
                if (!(r > 0)) return []
                const [cx, cy] = [number("cx"), number("cy")]
                return [[ellipse([cx, cy], { rx: r, ry: r, tilt: 0, from: 0, sweep: 2 * Math.PI })]]
              }
            : undefined
    if (!outline) throw new TypeError("Cannot draw <" + tag + "> on a surface")
    const shapes = outline()
    return (scope) => shape(shapes, enter(scope, attrs), attrs)
  }

  return marks.flatMap((mark) => mark(read)(root))
}
