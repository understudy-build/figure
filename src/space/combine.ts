import type { Point, Point3 } from "../geometry.ts"
import { assemble, creases, enclosed, pair, type Polygon, type Solid } from "./solid.ts"
import {
  add,
  apart,
  bounds,
  cross,
  dot,
  minus,
  mix,
  norm,
  span,
  times,
  unit,
  type Box3,
} from "./vector.ts"

/** Points, and distances from a plane, closer than this are the same. */
const near = 1e-6
/** Faces of two solids meet at a crease past this angle, so only a tangent blend stays smooth. */
const seam = Math.cos(0.2)
/** The crease mesh draws by default, for faces of one solid that touch only at a corner. */
const crease = Math.cos(0.6)

// Cells are ten times wider than near, so only a point by a cell's side can match next door.
const steps = (off: number) => (off > 0.4 ? [0, 1] : off < -0.4 ? [0, -1] : [0])
const hash = (x: number, y: number, z: number) =>
  Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)

type Pool = readonly [points: Point3[], add: (point: Point3) => number]

/** Points shared by both solids, so a point found twice from two faces is one point. */
function gather(): Pool {
  const points: Point3[] = []
  const cells = new Map<number, number[]>()
  return [
    points,
    (point) => {
      const cell = near * 10
      const x = point[0] / cell,
        y = point[1] / cell,
        z = point[2] / cell
      const cx = Math.round(x),
        cy = Math.round(y),
        cz = Math.round(z)
      for (const i of steps(x - cx))
        for (const j of steps(y - cy))
          for (const k of steps(z - cz))
            for (const id of cells.get(hash(cx + i, cy + j, cz + k)) ?? [])
              if (norm(minus(points[id]!, point)) < near) return id
      const key = hash(cx, cy, cz)
      const list = cells.get(key)
      const index = points.length
      if (list) list.push(index)
      else cells.set(key, [index])
      points.push(point)
      return index
    },
  ]
}

/** Join numbers into groups: find gives the one that stands for a group. */
function groups(count: number) {
  const root = Array.from({ length: count }, (_, i) => i)
  const find = (k: number): number => (root[k] === k ? k : (root[k] = find(root[k]!)))
  return [find, (a: number, b: number) => (root[find(a)] = find(b))] as const
}

type Plate = {
  readonly loops: readonly (readonly number[])[]
  readonly normal: Point3
  readonly offset: number
  readonly box: Box3
  readonly section: boolean
  /** Lines where the other solid meets this face, as pairs of points. */
  readonly cuts: [number, number][]
  /** Faces of the other solid in the same plane. */
  readonly flush: number[]
  /** From space onto the face's plane, back up, and its loops there. */
  readonly flat: (point: Point3) => Point
  readonly lift: (point: Point) => Point3
  readonly outline: readonly (readonly Point[])[]
}
type Body = readonly [plates: readonly Plate[], box: Box3]

function prepare({ points, faces }: Solid, [shared, addPoint]: Pool): Body {
  const plates = faces.map(({ loops, normal, section }): Plate => {
    const ids = loops.map((loop) =>
      loop.map((i) => addPoint(points[i]!)).filter((id, i, all) => id !== all.at(i - 1)),
    )
    const at = ids.flat().map((id) => shared[id]!)
    const origin = at[0]!,
      [u, v] = span(normal)
    const flat = (p: Point3): Point => {
      const d = minus(p, origin)
      return [dot(d, u), dot(d, v)]
    }
    return {
      loops: ids,
      normal,
      offset: at.reduce((sum, p) => sum + dot(p, normal), 0) / at.length,
      box: bounds(at),
      section,
      cuts: [],
      flush: [],
      flat,
      lift: ([x, y]) => add(add(origin, times(u, x)), times(v, y)),
      outline: ids.map((loop) => loop.map((id) => flat(shared[id]!))),
    }
  })
  return [plates, bounds(plates.flatMap((plate) => plate.box))]
}

const sided = (heights: readonly number[]) =>
  heights.every((h) => h > 0) || heights.every((h) => h < 0)

/** Record where every face of one solid meets every face of the other. */
function meet([onePlates]: Body, [otherPlates, otherBox]: Body, [points, addPoint]: Pool) {
  const rise = (plate: Plate, of: Plate) =>
    plate.loops.flat().map((id) => {
      const h = dot(points[id]!, of.normal) - of.offset
      return Math.abs(h) < near ? 0 : h
    })

  onePlates.forEach((a, i) => {
    if (apart([a.box, otherBox], near)) return
    otherPlates.forEach((b, j) => {
      if (apart([a.box, b.box], near)) return
      const hb = rise(b, a)
      if (sided(hb)) return
      if (hb.every((h) => h === 0)) {
        a.flush.push(j)
        b.flush.push(i)
        for (const [from, to] of [
          [b, a],
          [a, b],
        ] as const)
          for (const loop of from.loops)
            loop.forEach((id, n) => to.cuts.push([loop.at(n - 1)!, id]))
        return
      }
      const ha = rise(a, b)
      if (sided(ha)) return
      const line = cross(a.normal, b.normal)
      if (norm(line) < 1e-12) return
      const along = unit(line)
      const touch = ha.includes(0) || hb.includes(0)
      // A corner on the plane counts as below it, so a face resting on the plane from below meets
      // it nowhere. Look from both sides so a line where the solids only touch still divides.
      for (const sign of touch ? [1, -1] : [1]) {
        /** Where a face crosses the other's plane: sorted points along their intersection line. */
        const stretches = (plate: Plate, height: readonly number[]) => {
          const hits: [Point3, number][] = []
          let k = 0
          for (const loop of plate.loops) {
            const base = k
            k += loop.length
            loop.forEach((id, nth) => {
              const h = height[base + nth]! * sign,
                h0 = height[base + (nth || loop.length) - 1]! * sign
              if (h > 0 === h0 > 0) return
              const at = mix(points[loop.at(nth - 1)!]!, points[id]!, h0 / (h0 - h))
              hits.push([at, dot(at, along)])
            })
          }
          return hits.toSorted((p, q) => p[1] - q[1])
        }
        const p = stretches(a, ha),
          q = stretches(b, hb)
        for (let m = 0; m + 1 < p.length; m += 2)
          for (let n = 0; n + 1 < q.length; n += 2) {
            const from = p[m]![1] > q[n]![1] ? p[m]! : q[n]!,
              to = p[m + 1]![1] < q[n + 1]![1] ? p[m + 1]! : q[n + 1]!
            if (to[1] - from[1] < near) continue
            const cut: [number, number] = [addPoint(from[0]), addPoint(to[0])]
            a.cuts.push(cut)
            b.cuts.push(cut)
          }
      }
    })
  })
}

const turn2 = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]
const minus2 = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]

/** Whether a point is inside loops, counting crossings to the right. */
function inside([x, y]: Point, loops: readonly (readonly Point[])[]): boolean {
  let odd = false
  for (const loop of loops)
    loop.forEach((b, i) => {
      const a = loop.at(i - 1)!
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
        odd = !odd
    })
  return odd
}

const thirds = [0.5, 0.31, 0.69]

/**
 * Points well inside loops: across the widest gap in height, along the widest span there. The
 * middle comes first, and the others stand in when it lands on the other solid's surface.
 */
function interior(loops: readonly (readonly Point[])[]): Point[] {
  const ys = [...new Set(loops.flat().map(([, y]) => y))].toSorted((p, q) => p - q)
  let low = ys[0]!,
    gap = -1
  for (let i = 1; i < ys.length; i++)
    if (ys[i]! - ys[i - 1]! > gap) {
      gap = ys[i]! - ys[i - 1]!
      low = ys[i - 1]!
    }
  return thirds.flatMap((v) => {
    const y = low + gap * v
    const xs = loops
      .flatMap((loop) =>
        loop.flatMap((b, i) => {
          const a = loop.at(i - 1)!
          return a[1] > y === b[1] > y ? [] : [a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])]
        }),
      )
      .toSorted((p, q) => p - q)
    let start = xs[0]!,
      width = -1
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (xs[i + 1]! - xs[i]! > width) {
        width = xs[i + 1]! - xs[i]!
        start = xs[i]!
      }
    return thirds.map((u): Point => [start + width * u, y])
  })
}

/** A piece of a face, and a way to find points well inside it. */
type Region = readonly [loops: number[][], points: () => Point3[]]

/**
 * Divide a face along the lines where the other solid meets it. The face's edges and those lines
 * form a planar graph, and every loop of the graph that turns left is one piece.
 */
function divide(plate: Plate, [points, addPoint]: Pool): Region[] {
  const { flat, lift, outline } = plate
  if (!plate.cuts.length)
    return [[plate.loops.map((loop) => [...loop]), () => interior(outline).map(lift)]]

  const local = new Map<number, number>()
  const ids: number[] = [],
    xy: Point[] = []
  const node = (id: number) => {
    let k = local.get(id)
    if (k === undefined) {
      local.set(id, (k = ids.length))
      ids.push(id)
      xy.push(flat(points[id]!))
    }
    return k
  }
  const seen = new Set<number>()
  const segments: [number, number][] = []
  const link = (a: number, b: number) => {
    const key = pair([a, b], points.length)
    if (a === b || seen.has(key)) return
    seen.add(key)
    segments.push([node(a), node(b)])
  }
  for (const loop of plate.loops) loop.forEach((id, i) => link(loop.at(i - 1)!, id))
  for (const [a, b] of plate.cuts) link(a, b)

  // Break every segment where another one touches or crosses it.
  const breaks = segments.map((): [number, number][] => [])
  const boxes = segments.map(([a, b]) => {
    const [ax, ay] = xy[a]!,
      [bx, by] = xy[b]!
    return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)] as const
  })
  const onto = (s: number, k: number) => {
    const [a, b] = segments[s]!
    if (k === a || k === b) return
    const p = xy[a]!,
      d = minus2(xy[b]!, p),
      e = minus2(xy[k]!, p)
    const length = Math.hypot(...d)
    const t = (d[0] * e[0] + d[1] * e[1]) / (length * length)
    const reach = near / length
    if (t > reach && t < 1 - reach && Math.abs(turn2(d, e)) / length < near) breaks[s]!.push([t, k])
  }
  // Sorted by left side, so the scan stops at the first segment that starts past the right one.
  const order = segments.map((_, s) => s).toSorted((p, q) => boxes[p]![0] - boxes[q]![0])
  for (let m = 0; m < order.length; m++)
    for (let n = m + 1; n < order.length; n++) {
      const s = order[m]!,
        r = order[n]!
      const [, y0, x1, y1] = boxes[s]!,
        [u0, v0, , v1] = boxes[r]!
      if (u0 > x1 + near) break
      if (v0 > y1 + near || y0 > v1 + near) continue
      const [a, b] = segments[s]!,
        [c, e] = segments[r]!
      onto(s, c)
      onto(s, e)
      onto(r, a)
      onto(r, b)
      if (a === c || a === e || b === c || b === e) continue
      const d = minus2(xy[b]!, xy[a]!),
        f = minus2(xy[e]!, xy[c]!)
      const denominator = turn2(d, f)
      if (Math.abs(denominator) < 1e-12) continue
      const g = minus2(xy[c]!, xy[a]!)
      const t = turn2(g, f) / denominator,
        u = turn2(g, d) / denominator
      const reach = near / Math.hypot(...d),
        other = near / Math.hypot(...f)
      if (t <= reach || t >= 1 - reach || u <= other || u >= 1 - other) continue
      const k = node(addPoint(mix(points[ids[a]!]!, points[ids[b]!]!, t)))
      breaks[s]!.push([t, k])
      breaks[r]!.push([u, k])
    }

  const around = xy.map(() => new Set<number>())
  const connect = (u: number, v: number) => {
    if (u !== v) {
      around[u]!.add(v)
      around[v]!.add(u)
    }
  }
  segments.forEach(([a, b], s) => {
    let at = a
    for (const [, k] of breaks[s]!.toSorted((p, q) => p[0] - q[0])) {
      connect(at, k)
      at = k
    }
    connect(at, b)
  })
  // A line that ends inside the face, where the other solid only touches it, divides nothing.
  const loose = around.flatMap((set, k) => (set.size === 1 ? [k] : []))
  while (loose.length) {
    const k = loose.pop()!
    for (const other of around[k]!) {
      around[other]!.delete(k)
      if (around[other]!.size === 1) loose.push(other)
    }
    around[k]!.clear()
  }

  const angle = (from: number, to: number) =>
    Math.atan2(xy[to]![1] - xy[from]![1], xy[to]![0] - xy[from]![0])
  const sorted = around.map((set, k) => [...set].toSorted((p, q) => angle(k, p) - angle(k, q)))
  const [find, unite] = groups(xy.length)
  const used = sorted.map((list) => list.map(() => false))
  const cycles: [loop: number[], pts: Point[], size: number][] = []
  sorted.forEach((list, start) =>
    list.forEach((first, i) => {
      if (used[start]![i]) return
      const loop: number[] = []
      let from = start,
        to = first,
        slot = i
      while (!used[from]![slot]) {
        used[from]![slot] = true
        loop.push(from)
        unite(from, to)
        // Turn as far left as possible, which walks around the smallest piece.
        const next = sorted[to]!
        const back = next.indexOf(from)
        slot = (back + next.length - 1) % next.length
        from = to
        to = next[slot]!
      }
      const pts = loop.map((k) => xy[k]!)
      cycles.push([loop, pts, enclosed(pts)])
    }),
  )
  const regions = cycles
    .filter(([, , size]) => size > 1e-12)
    .map(([loop, pts, size]): [number[][], Point[][], number] => [[loop], [pts], size])
  for (const [loop, pts, size] of cycles) {
    if (size >= -1e-12) continue
    let best = -1
    regions.forEach(([loops, rings, area], i) => {
      if (find(loops[0]![0]!) === find(loop[0]!)) return
      if (best >= 0 && area >= regions[best]![2]) return
      if (inside(pts[0]!, [rings[0]!])) best = i
    })
    if (best >= 0) {
      regions[best]![0].push(loop)
      regions[best]![1].push(pts)
    }
  }
  return regions.flatMap(([loops, rings]) => {
    const inner = interior(rings)
    if (!inside(inner[0]!, outline)) return []
    return [[loops.map((each) => each.map((k) => ids[k]!)), () => inner.map(lift)]]
  })
}

type Place = "out" | "in" | "same" | "opposite"

// Directions spread over a sphere and slanted to every axis, so a ray that grazes an edge of a
// modeled part has others to fall back on.
const rays = Array.from({ length: 16 }, (_, i): Point3 => {
  const z = 1 - (2 * i + 1) / 16,
    angle = i * 2.39996 + 0.3
  const r = Math.sqrt(1 - z * z)
  return [r * Math.cos(angle), r * Math.sin(angle), z * 0.97 + 0.11]
}).map(unit)

type Mode = "join" | "carve" | "overlap"
const keep: Record<Mode, readonly [readonly Place[], readonly Place[]]> = {
  join: [["out", "same"], ["out"]],
  overlap: [["in", "same"], ["in"]],
  // The tool's faces inside the solid become the walls of the hole, turned to face out of it.
  carve: [["out", "opposite"], ["in"]],
}

type Piece = Polygon & { readonly from: readonly [side: 0 | 1, face: number] }

function combine(a: Solid, b: Solid, mode: Mode): Solid {
  if (!a.closed || !b.closed)
    throw new RangeError("Only closed solids can be joined, carved or overlapped")
  const pool = gather()
  const [shared] = pool
  const bodies = [prepare(a, pool), prepare(b, pool)] as const
  meet(bodies[0], bodies[1], pool)
  const kept: [loops: number[][], side: 0 | 1, face: number][] = []
  for (const side of [0, 1] as const) {
    const [plates] = bodies[side],
      [otherPlates, otherBox] = bodies[1 - side]!
    /**
     * Whether a ray from the point crosses the other solid's faces an odd number of times, "on"
     * when the point lies on a face, or undefined when the ray passes too close to an edge to tell.
     */
    const cast = (point: Point3, ray: Point3): "in" | "out" | "on" | undefined => {
      let odd = false
      for (const plate of otherPlates) {
        // Leave out faces whose box the ray misses.
        let enter = -near,
          leave = Infinity
        for (let i = 0; i < 3; i++) {
          const d = ray[i]!,
            p = point[i]!
          const lo = (plate.box[0][i]! - near - p) / d,
            hi = (plate.box[1][i]! + near - p) / d
          enter = Math.max(enter, Math.min(lo, hi))
          leave = Math.min(leave, Math.max(lo, hi))
        }
        if (enter > leave) continue
        const slope = dot(plate.normal, ray)
        if (Math.abs(slope) < 1e-9) return undefined
        const t = (plate.offset - dot(plate.normal, point)) / slope
        if (t < -near) continue
        const loops = plate.outline
        const hit = plate.flat(add(point, times(ray, t)))
        let edge = false
        for (const loop of loops)
          for (let i = 0; i < loop.length && !edge; i++) {
            const [ax, ay] = loop.at(i - 1)!,
              [bx, by] = loop[i]!
            const dx = bx - ax,
              dy = by - ay,
              ex = hit[0] - ax,
              ey = hit[1] - ay
            const s = Math.max(0, Math.min(1, (dx * ex + dy * ey) / (dx * dx + dy * dy)))
            edge = Math.hypot(ex - dx * s, ey - dy * s) < near * 10
          }
        const within = inside(hit, loops)
        if (t < near) {
          if (within || edge) return "on"
          continue
        }
        if (edge) return undefined
        if (within) odd = !odd
      }
      return odd ? "in" : "out"
    }
    const classify = (plate: Plate, sample: readonly Point3[]): Place => {
      for (const point of sample) {
        for (const j of plate.flush) {
          const face = otherPlates[j]!
          if (inside(face.flat(point), face.outline))
            return dot(face.normal, plate.normal) > 0 ? "same" : "opposite"
        }
        if (apart([[point, point], otherBox], near)) return "out"
        for (const ray of rays) {
          const found = cast(point, ray)
          if (found === "on") break
          if (found) return found
        }
      }
      throw new RangeError("Could not tell whether a point is inside a solid")
    }
    // A face the other solid does not reach lies wholly in or out of it, and so does every such face
    // joined to it across an edge. Classify each group once.
    const whole = (f: number) => !plates[f]!.cuts.length && !plates[f]!.flush.length
    const [find, unite] = groups(plates.length)
    for (const { faces } of [a, b][side]!.edges)
      if (faces.length === 2 && whole(faces[0]!) && whole(faces[1]!)) unite(faces[0]!, faces[1]!)
    const known = new Map<number, Place>()
    plates.forEach((plate, face) => {
      for (const [loops, sample] of divide(plate, pool)) {
        let where = whole(face) ? known.get(find(face)) : undefined
        if (!where) {
          where = classify(plate, sample())
          if (whole(face)) known.set(find(face), where)
        }
        if (!keep[mode][side].includes(where)) continue
        const turned = mode === "carve" && side === 1
        kept.push([turned ? loops.map((loop) => loop.toReversed()) : loops, side, face])
      }
    })
  }
  mend(kept, shared)

  const known = [creases(a), creases(b)]
  return assemble(
    kept.map(([loops, side, face]): Piece => ({
      loops: loops.map((loop) => loop.map((id) => shared[id]!)),
      section: bodies[side][0][face]!.section,
      from: [side, face],
    })),
    {
      joint: ({ from: [ps, pf] }, { from: [qs, qf] }) => {
        if (ps === qs && pf === qf) return false
        const turn = dot(bodies[ps][0][pf]!.normal, bodies[qs][0][qf]!.normal)
        return ps === qs ? (known[ps]!(pf, qf) ?? turn < crease) : turn < seam
      },
    },
  )
}

/**
 * Where one piece's edge runs past a point that its neighbors break at, add that point, so every
 * edge is shared whole and no stray outline appears.
 */
function mend(pieces: [number[][], ...unknown[]][], points: readonly Point3[]) {
  const odd = new Map<number, [number, number]>()
  for (const [loops] of pieces)
    for (const loop of loops)
      loop.forEach((id, i) => {
        const from = loop.at(i - 1)!
        const k = pair([from, id], points.length)
        if (!odd.delete(k)) odd.set(k, [from, id])
      })
  if (!odd.size) return
  const lone = new Set<number>()
  for (const [u, v] of odd.values()) lone.add(u).add(v)
  const ends = [...lone]
  for (const piece of pieces)
    piece[0] = piece[0].map((loop) =>
      loop.flatMap((id, i) => {
        const from = loop.at(i - 1)!
        if (!odd.has(pair([from, id], points.length))) return [id]
        const a = points[from]!,
          d = minus(points[id]!, a)
        const length = norm(d)
        const between = ends.flatMap((k) => {
          if (k === from || k === id) return []
          const e = minus(points[k]!, a)
          const t = dot(d, e) / (length * length)
          if (t <= 0 || t >= 1 || norm(cross(d, e)) / length > near) return []
          return [[t, k] as const]
        })
        return [...between.toSorted((p, q) => p[0] - q[0]).map(([, k]) => k), id]
      }),
    )
}

/** One solid from two, with no faces inside the other. Pass only closed solids. */
export const join = (a: Solid, b: Solid): Solid => combine(a, b, "join")
/** The solid with the tool's volume taken out, as a drill or a mill leaves it. */
export const carve = (solid: Solid, tool: Solid): Solid => combine(solid, tool, "carve")
/** The volume two solids share. */
export const overlap = (a: Solid, b: Solid): Solid => combine(a, b, "overlap")
