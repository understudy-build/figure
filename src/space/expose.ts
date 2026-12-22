import type { Point, Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"
import { fit, type Box, type Covers } from "./cover.ts"
import { short } from "./trace.ts"
import { mix } from "./vector.ts"

/** What a view knows while it draws its parts. */
export type Scene = { camera: Camera; eye: Covers; tolerance: number }
/** A page position, perhaps with its nearness after it. */
type Flat = readonly [x: number, y: number, ...rest: number[]]

const at = (x: number, y: number) => short(x) + " " + short(y)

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

type Edge = {
  x0: number
  y0: number
  x1: number
  y1: number
  owner: number
  rise: number
  /** Its height in the slab being read. */
  y: number
}
const level = (edge: Edge, x: number) =>
  edge.y0 + ((edge.y1 - edge.y0) * (x - edge.x0)) / (edge.x1 - edge.x0)

/**
 * The part of a region that no cover reaches, as trapezoids between the x of every corner and
 * crossing. Edges never cross inside a slab, so one ordering per slab is exact. A span that keeps
 * its two sides from one slab to the next is one trapezoid. Neighbors share their sides, which
 * cancel when the trapezoids fill as one path, so no seam shows.
 */
export function expose(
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
          edges.push({
            x0: p[0],
            y0: p[1],
            x1: q[0],
            y1: q[1],
            owner,
            rise: a[0] < b[0] ? 1 : -1,
            y: 0,
          })
      }
      a = b
    }
  }
  for (const loop of region) add(loop, -1)
  covers.forEach((loops, owner) => {
    for (const loop of loops) add(loop, owner)
  })
  edges.sort((e, f) => e.x0 - f.x0)
  const xs = [left, right]
  for (const { x0, x1 } of edges) xs.push(x0, x1)
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!
    // Sorted by where they start, so no later edge reaches back over this one.
    for (let j = i + 1; j < edges.length && edges[j]!.x0 < e.x1; j++) {
      const f = edges[j]!
      const lo = Math.max(f.x0, left),
        hi = Math.min(e.x1, f.x1, right)
      if (hi <= lo || (e.owner >= 0 && e.owner === f.owner)) continue
      const near = level(e, lo) - level(f, lo),
        far = level(e, hi) - level(f, hi)
      if (near > 0 === far > 0 || near === 0 || far === 0) continue
      const x = lo + ((hi - lo) * near) / (near - far)
      const y = level(e, x)
      if (y >= top - 1 && y <= bottom + 1) xs.push(x)
    }
  }
  const cuts = [...new Set(xs.filter((x) => x >= left && x <= right))].toSorted((a, b) => a - b)
  let area = 0,
    seen = 0,
    d = ""
  const parity = new Uint8Array(covers.length)
  /** A span in view since `from`, between the same two edges all the way. */
  type Run = { above: Edge; below: Edge; from: number }
  const close = ({ above, below, from }: Run, to: number) => {
    const a = at(from, level(above, from)),
      b = at(to, level(above, to)),
      c = at(to, level(below, to)),
      e = at(from, level(below, from))
    // Too thin to fill anything once rounded.
    if (a === e && b === c) return
    d += "M" + a + "L" + b + "L" + c + "L" + e + "Z"
  }
  let runs = new Map<Edge, Run>()
  let crossing: Edge[] = []
  let next = 0
  for (let s = 1; s < cuts.length; s++) {
    const x0 = cuts[s - 1]!,
      x1 = cuts[s]!
    if (x1 - x0 < 1e-9) continue
    const middle = (x0 + x1) / 2
    crossing = crossing.filter((edge) => edge.x1 > middle)
    for (; next < edges.length && edges[next]!.x0 < middle; next++)
      if (edges[next]!.x1 > middle) crossing.push(edges[next]!)
    // The edges of one slab are nearly in the order of the next, which an insertion sort rewards.
    for (let i = 0; i < crossing.length; i++) {
      const edge = crossing[i]!
      edge.y = level(edge, middle)
      let j = i
      for (; j > 0 && crossing[j - 1]!.y > edge.y; j--) crossing[j] = crossing[j - 1]!
      crossing[j] = edge
    }
    parity.fill(0)
    let winding = 0,
      covered = 0
    let inside: Edge | undefined, open: Edge | undefined
    const span = (from: Edge, to: Edge) =>
      ((level(to, x0) - level(from, x0) + level(to, x1) - level(from, x1)) * (x1 - x0)) / 2
    const still = new Map<Edge, Run>()
    for (const edge of crossing) {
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
        const run = runs.get(open)
        if (run?.below === edge) runs.delete(open)
        still.set(open, run?.below === edge ? run : { above: open, below: edge, from: x0 })
        open = undefined
      }
    }
    for (const run of runs.values()) close(run, x0)
    runs = still
  }
  for (const run of runs.values()) close(run, cuts.at(-1)!)
  return { area, seen, d }
}

// Pixels two outlines may overlap and still only touch.
const touch = 1e-7

/** Whether a side of one outline has every corner of the other beyond it, so they cannot overlap. */
function parted(one: readonly Flat[], other: readonly Flat[]): boolean {
  let a = one.at(-1)!
  for (const b of one) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const reach = touch * Math.sqrt(dx * dx + dy * dy)
    // Which side the outline itself lies on, if it lies on one.
    let low = 0,
      high = 0
    for (const p of one) {
      const side = (p[0] - a[0]) * dy - (p[1] - a[1]) * dx
      low = Math.min(low, side)
      high = Math.max(high, side)
    }
    const above = low >= -reach,
      below = high <= reach
    if (above !== below) {
      let clear = true
      for (const p of other) {
        const side = (p[0] - a[0]) * dy - (p[1] - a[1]) * dx
        if (above ? side > reach : side < -reach) {
          clear = false
          break
        }
      }
      if (clear) return true
    }
    a = b
  }
  return false
}

/** The covers in front of a flat region on the page, each cut to where it is in front. */
export function over(
  loops: readonly (readonly Point3[])[],
  { camera, eye, tolerance }: Scene,
): Point[][][] | undefined {
  const plane = fit(loops)
  if (!plane) return undefined
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity]
  let nearest = 0,
    farthest = Infinity
  for (const loop of loops)
    for (const [x, y, w] of loop) {
      box[0] = Math.min(box[0], x)
      box[1] = Math.min(box[1], y)
      box[2] = Math.max(box[2], x)
      box[3] = Math.max(box[3], y)
      nearest = Math.max(nearest, w)
      farthest = Math.min(farthest, w)
    }
  // Nearness is a ratio under perspective, so a fixed depth shrinks with its square.
  const slack =
    camera.distance < Infinity ? (tolerance * nearest * nearest) / camera.distance : tolerance
  const raised = { a: plane.a, b: plane.b, c: plane.c + slack }
  const covers: Point[][][] = []
  for (const face of eye.ahead(box, { plane: raised, farthest })) {
    // A fill can have several outlines, so each has to be clear of every loop.
    if (loops.every((loop) => face.loops.every((l) => parted(loop, l) || parted(l, loop)))) continue
    const ahead = ([x, y]: readonly number[]) =>
      (face.a - raised.a) * x! + (face.b - raised.b) * y! + face.c - raised.c
    const parts = face.loops
      .map((loop) => clip(loop, { height: ahead, mix: lerp }))
      .filter((loop) => loop.length > 2)
    if (parts.length) covers.push(parts)
  }
  return covers
}

/**
 * Path data for the part of flat loops in space that no face covers. Loops that nothing covers
 * come back whole, and the rest as trapezoids that fill as one path without a seam.
 */
export function visiblePath(
  lines: readonly (readonly Point3[])[],
  { evenodd = false, ...scene }: Scene & { evenodd?: boolean },
): string {
  const { camera } = scene
  const loops = lines
    .map((line) => clip(line, { height: camera.clearance, mix }).map(camera.see))
    .filter((loop) => loop.length > 2)
  const covers = over(loops, scene)
  if (!covers) return ""
  const outline = () =>
    loops
      .map((loop) => "M" + loop.map(([x, y]) => short(x) + " " + short(y)).join("L") + "Z")
      .join("")
  if (!covers.length) return outline()
  const { area, seen, d } = expose(loops, { evenodd, covers })
  return seen >= area * (1 - 1e-9) ? outline() : seen > 0 ? d : ""
}
