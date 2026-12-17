import type { Point, Point3 } from "../geometry.ts"
import { assemble, creases, type Polygon, type Solid } from "./solid.ts"
import { cross, dot, minus, mix, span, unit } from "./vector.ts"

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

/** Points shared by both solids, so a point found twice from two faces is one point. */
class Pool {
  readonly points: Point3[] = []
  readonly #cells = new Map<number, number[]>()
  add(point: Point3): number {
    const x = point[0] / near / 10,
      y = point[1] / near / 10,
      z = point[2] / near / 10
    const cx = Math.round(x),
      cy = Math.round(y),
      cz = Math.round(z)
    for (const i of steps(x - cx))
      for (const j of steps(y - cy))
        for (const k of steps(z - cz))
          for (const id of this.#cells.get(hash(cx + i, cy + j, cz + k)) ?? [])
            if (Math.hypot(...minus(this.points[id]!, point)) < near) return id
    const key = hash(cx, cy, cz)
    const list = this.#cells.get(key)
    if (list) list.push(this.points.length)
    else this.#cells.set(key, [this.points.length])
    this.points.push(point)
    return this.points.length - 1
  }
}

type Plate = {
  readonly loops: readonly (readonly number[])[]
  readonly normal: Point3
  readonly offset: number
  readonly low: Point3
  readonly high: Point3
  readonly section: boolean
  /** Lines where the other solid meets this face, as pairs of points. */
  readonly cuts: [number, number][]
  /** Faces of the other solid in the same plane. */
  readonly flush: number[]
}
type Body = {
  readonly plates: readonly Plate[]
  readonly low: Point3
  readonly high: Point3
}

function prepare({ points, faces }: Solid, pool: Pool): Body {
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  const plates = faces.map(({ loops, normal, section }): Plate => {
    const ids = loops.map((loop) =>
      loop.map((i) => pool.add(points[i]!)).filter((id, i, all) => id !== all.at(i - 1)),
    )
    const at = ids.flat().map((id) => pool.points[id]!)
    const box = (pick: (...values: number[]) => number): Point3 => [
      pick(...at.map(([x]) => x)),
      pick(...at.map(([, y]) => y)),
      pick(...at.map(([, , z]) => z)),
    ]
    const plate = {
      loops: ids,
      normal,
      offset: at.reduce((sum, p) => sum + dot(p, normal), 0) / at.length,
      low: box(Math.min),
      high: box(Math.max),
      section,
      cuts: [],
      flush: [],
    }
    for (let i = 0; i < 3; i++) {
      low[i] = Math.min(low[i]!, plate.low[i]!)
      high[i] = Math.max(high[i]!, plate.high[i]!)
    }
    return plate
  })
  return { plates, low, high }
}

const apart = (a: { low: Point3; high: Point3 }, b: { low: Point3; high: Point3 }) =>
  a.low.some((v, i) => v > b.high[i]! + near || b.low[i]! > a.high[i]! + near)

/** Where a face crosses a plane: stretches along a line, each from one boundary point to the next. */
function stretches(
  plate: Plate,
  { points, height, along }: { points: readonly Point3[]; height: number[]; along: Point3 },
) {
  const hits: { at: Point3; order: number }[] = []
  let k = 0
  for (const loop of plate.loops) {
    const own = height.slice(k, (k += loop.length))
    loop.forEach((id, i) => {
      const h = own[i]!,
        h0 = own.at(i - 1)!
      if (h > 0 === h0 > 0) return
      const at = mix(points[loop.at(i - 1)!]!, points[id]!, h0 / (h0 - h))
      hits.push({ at, order: dot(at, along) })
    })
  }
  return hits.toSorted((p, q) => p.order - q.order)
}

function rise(plate: Plate, { points, of }: { points: readonly Point3[]; of: Plate }) {
  return plate.loops.flat().map((id) => {
    const h = dot(points[id]!, of.normal) - of.offset
    return Math.abs(h) < near ? 0 : h
  })
}

/** Record where every face of one solid meets every face of the other. */
function meet(one: Body, other: Body, pool: Pool) {
  const { points } = pool
  one.plates.forEach((a, i) => {
    if (apart(a, other)) return
    other.plates.forEach((b, j) => {
      if (apart(a, b)) return
      const hb = rise(b, { points, of: a })
      if (hb.every((h) => h > 0) || hb.every((h) => h < 0)) return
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
      const ha = rise(a, { points, of: b })
      if (ha.every((h) => h > 0) || ha.every((h) => h < 0)) return
      const touch = ha.includes(0) || hb.includes(0)
      const line = cross(a.normal, b.normal)
      if (Math.hypot(...line) < 1e-12) return
      const along = unit(line)
      // A corner on the plane counts as below it, so a face resting on the plane from below meets
      // it nowhere. Look from both sides so a line where the solids only touch still divides.
      for (const sign of touch ? [1, -1] : [1]) {
        const p = stretches(a, { points, height: ha.map((h) => h * sign), along }),
          q = stretches(b, { points, height: hb.map((h) => h * sign), along })
        for (let m = 0; m + 1 < p.length; m += 2)
          for (let n = 0; n + 1 < q.length; n += 2) {
            const from = p[m]!.order > q[n]!.order ? p[m]! : q[n]!,
              to = p[m + 1]!.order < q[n + 1]!.order ? p[m + 1]! : q[n + 1]!
            if (to.order - from.order < near) continue
            const cut: [number, number] = [pool.add(from.at), pool.add(to.at)]
            a.cuts.push(cut)
            b.cuts.push(cut)
          }
      }
    })
  })
}

const turn2 = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]

/** Twice the signed area of a loop. */
function area(loop: readonly Point[]): number {
  let sum = 0
  loop.forEach((b, i) => (sum += turn2(loop.at(i - 1)!, b)))
  return sum
}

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

type Frame = { flat: (point: Point3) => Point; lift: (point: Point) => Point3 }

function frame(plate: Plate, points: readonly Point3[]): Frame {
  const origin = points[plate.loops[0]![0]!]!
  const [u, v] = span(plate.normal)
  return {
    flat: (p) => {
      const d = minus(p, origin)
      return [dot(d, u), dot(d, v)]
    },
    lift: ([x, y]) => [
      origin[0] + u[0] * x + v[0] * y,
      origin[1] + u[1] * x + v[1] * y,
      origin[2] + u[2] * x + v[2] * y,
    ],
  }
}

/** A piece of a face, and a way to find points well inside it. */
type Region = { loops: number[][]; points: () => Point3[] }

/**
 * Divide a face along the lines where the other solid meets it. The face's edges and those lines
 * form a planar graph, and every loop of the graph that turns left is one piece.
 */
function divide(plate: Plate, pool: Pool): Region[] {
  const { points } = pool
  const { flat, lift } = frame(plate, points)
  const outline = plate.loops.map((loop) => loop.map((id) => flat(points[id]!)))
  if (!plate.cuts.length)
    return [
      { loops: plate.loops.map((loop) => [...loop]), points: () => interior(outline).map(lift) },
    ]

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
  const seen = new Set<string>()
  const segments: [number, number][] = []
  const link = (a: number, b: number) => {
    const key = Math.min(a, b) + "," + Math.max(a, b)
    if (a === b || seen.has(key)) return
    seen.add(key)
    segments.push([node(a), node(b)])
  }
  for (const loop of plate.loops) loop.forEach((id, i) => link(loop.at(i - 1)!, id))
  for (const [a, b] of plate.cuts) link(a, b)

  // Break every segment where another one touches or crosses it.
  const breaks = segments.map((): { t: number; k: number }[] => [])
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
    if (t > reach && t < 1 - reach && Math.abs(turn2(d, e)) / length < near)
      breaks[s]!.push({ t, k })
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
      const k = node(pool.add(mix(points[ids[a]!]!, points[ids[b]!]!, t)))
      breaks[s]!.push({ t, k })
      breaks[r]!.push({ t: u, k })
    }

  const around = xy.map(() => new Set<number>())
  segments.forEach(([a, b], s) => {
    let at = a
    for (const { k } of breaks[s]!.toSorted((p, q) => p.t - q.t)) {
      if (k !== at) {
        around[at]!.add(k)
        around[k]!.add(at)
      }
      at = k
    }
    if (b !== at) {
      around[at]!.add(b)
      around[b]!.add(at)
    }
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
  const root = xy.map((_, k) => k)
  const find = (k: number): number => (root[k] === k ? k : (root[k] = find(root[k]!)))
  const used = sorted.map((list) => list.map(() => false))
  const cycles: { loop: number[]; area: number; group: number }[] = []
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
        root[find(from)] = find(to)
        // Turn as far left as possible, which walks around the smallest piece.
        const next = sorted[to]!
        const back = next.indexOf(from)
        slot = (back + next.length - 1) % next.length
        from = to
        to = next[slot]!
      }
      cycles.push({ loop, area: area(loop.map((k) => xy[k]!)), group: -1 })
    }),
  )
  for (const cycle of cycles) cycle.group = find(cycle.loop[0]!)
  const outer = cycles.filter(({ area: size }) => size > 1e-12)
  const holes = outer.map((): number[][] => [])
  for (const { loop, area: size, group } of cycles) {
    if (size >= -1e-12) continue
    let best = -1
    outer.forEach((candidate, i) => {
      if (candidate.group === group) return
      if (best >= 0 && candidate.area >= outer[best]!.area) return
      if (inside(xy[loop[0]!]!, [candidate.loop.map((k) => xy[k]!)])) best = i
    })
    if (best >= 0) holes[best]!.push(loop)
  }
  return outer.flatMap(({ loop }, i) => {
    const loops = [loop, ...holes[i]!]
    const inner = interior(loops.map((each) => each.map((k) => xy[k]!)))
    if (!inside(inner[0]!, outline)) return []
    return [{ loops: loops.map((each) => each.map((k) => ids[k]!)), points: () => inner.map(lift) }]
  })
}

const minus2 = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]

type Place = "out" | "in" | "same" | "opposite"

function place(
  points: readonly Point3[],
  { plate, other, pool }: { plate: Plate; other: Body; pool: Pool },
): Place {
  for (const point of points) {
    for (const j of plate.flush) {
      const face = other.plates[j]!
      const { flat } = frame(face, pool.points)
      const loops = face.loops.map((loop) => loop.map((id) => flat(pool.points[id]!)))
      if (inside(flat(point), loops))
        return dot(face.normal, plate.normal) > 0 ? "same" : "opposite"
    }
    if (apart({ low: point, high: point }, other)) return "out"
    for (const ray of rays) {
      const found = cast(point, { ray, body: other, pool })
      if (found === "on") break
      if (found) return found
    }
  }
  throw new RangeError("Could not tell whether a point is inside a solid")
}

// Directions spread over a sphere and slanted to every axis, so a ray that grazes an edge of a
// modeled part has others to fall back on.
const rays = Array.from({ length: 16 }, (_, i): Point3 => {
  const z = 1 - (2 * i + 1) / 16,
    angle = i * 2.39996 + 0.3
  const r = Math.sqrt(1 - z * z)
  return [r * Math.cos(angle), r * Math.sin(angle), z * 0.97 + 0.11]
}).map(unit)
const flats = new WeakMap<Plate, { flat: Frame["flat"]; loops: Point[][] }>()

/**
 * Whether a ray from the point crosses the solid's faces an odd number of times, "on" when the point
 * lies on a face, or undefined when the ray passes too close to an edge to tell.
 */
function cast(
  point: Point3,
  { ray, body, pool }: { ray: Point3; body: Body; pool: Pool },
): "in" | "out" | "on" | undefined {
  let odd = false
  for (const plate of body.plates) {
    // Leave out faces whose box the ray misses.
    let enter = -near,
      leave = Infinity
    for (let i = 0; i < 3; i++) {
      const d = ray[i]!,
        p = point[i]!
      const a = (plate.low[i]! - near - p) / d,
        b = (plate.high[i]! + near - p) / d
      enter = Math.max(enter, Math.min(a, b))
      leave = Math.min(leave, Math.max(a, b))
    }
    if (enter > leave) continue
    const slope = dot(plate.normal, ray)
    if (Math.abs(slope) < 1e-9) return undefined
    const t = (plate.offset - dot(plate.normal, point)) / slope
    if (t < -near) continue
    let known = flats.get(plate)
    if (!known) {
      const { flat } = frame(plate, pool.points)
      known = { flat, loops: plate.loops.map((loop) => loop.map((id) => flat(pool.points[id]!))) }
      flats.set(plate, known)
    }
    const hit = known.flat([point[0] + ray[0] * t, point[1] + ray[1] * t, point[2] + ray[2] * t])
    let edge = false
    for (const loop of known.loops)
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
    const within = inside(hit, known.loops)
    if (t < near) {
      if (within || edge) return "on"
      continue
    }
    if (edge) return undefined
    if (within) odd = !odd
  }
  return odd ? "in" : "out"
}

type Mode = "join" | "carve" | "overlap"
const keep: Record<Mode, readonly [readonly Place[], readonly Place[]]> = {
  join: [["out", "same"], ["out"]],
  overlap: [["in", "same"], ["in"]],
  // The tool's faces inside the solid become the walls of the hole, turned to face out of it.
  carve: [["out", "opposite"], ["in"]],
}

type Piece = Polygon & { readonly side: 0 | 1; readonly face: number }

function combine(a: Solid, b: Solid, mode: Mode): Solid {
  if (!a.closed || !b.closed)
    throw new RangeError("Only closed solids can be joined, carved or overlapped")
  const pool = new Pool()
  const bodies = [prepare(a, pool), prepare(b, pool)] as const
  meet(bodies[0], bodies[1], pool)
  const kept: { loops: number[][]; section: boolean; side: 0 | 1; face: number }[] = []
  for (const side of [0, 1] as const) {
    const body = bodies[side],
      other = bodies[1 - side]!
    // A face the other solid does not reach lies wholly in or out of it, and so does every such face
    // joined to it across an edge. Classify each group once.
    const whole = (f: number) => !body.plates[f]!.cuts.length && !body.plates[f]!.flush.length
    const root = body.plates.map((_, f) => f)
    const find = (f: number): number => (root[f] === f ? f : (root[f] = find(root[f]!)))
    for (const { faces } of [a, b][side]!.edges)
      if (faces.length === 2 && whole(faces[0]!) && whole(faces[1]!))
        root[find(faces[0]!)] = find(faces[1]!)
    const known = new Map<number, Place>()
    body.plates.forEach((plate, face) => {
      for (const { loops, points } of divide(plate, pool)) {
        let where = whole(face) ? known.get(find(face)) : undefined
        if (!where) {
          where = place(points(), { plate, other, pool })
          if (whole(face)) known.set(find(face), where)
        }
        if (!keep[mode][side].includes(where)) continue
        const turned = mode === "carve" && side === 1
        kept.push({
          loops: turned ? loops.map((loop) => loop.toReversed()) : loops,
          section: plate.section,
          side,
          face,
        })
      }
    })
  }
  mend(kept, pool.points)

  const known = [creases(a), creases(b)]
  return assemble(
    kept.map(({ loops, section, side, face }): Piece => ({
      loops: loops.map((loop) => loop.map((id) => pool.points[id]!)),
      section,
      side,
      face,
    })),
    {
      joint: (p, q) => {
        if (p.side === q.side && p.face === q.face) return false
        const turn = dot(
          bodies[p.side].plates[p.face]!.normal,
          bodies[q.side].plates[q.face]!.normal,
        )
        if (p.side !== q.side) return turn < seam
        return known[p.side]!(p.face, q.face) ?? turn < crease
      },
    },
  )
}

/**
 * Where one piece's edge runs past a point that its neighbors break at, add that point, so every
 * edge is shared whole and no stray outline appears.
 */
function mend(pieces: readonly { loops: number[][] }[], points: readonly Point3[]) {
  const key = (a: number, b: number) => Math.min(a, b) * points.length + Math.max(a, b)
  const uses = new Map<number, number>()
  for (const { loops } of pieces)
    for (const loop of loops)
      loop.forEach((id, i) => {
        const k = key(loop.at(i - 1)!, id)
        uses.set(k, (uses.get(k) ?? 0) + 1)
      })
  const lone = new Set<number>()
  for (const { loops } of pieces)
    for (const loop of loops)
      loop.forEach((id, i) => {
        const from = loop.at(i - 1)!
        if (uses.get(key(from, id))! % 2) lone.add(from).add(id)
      })
  if (!lone.size) return
  const ends = [...lone]
  for (const piece of pieces)
    piece.loops = piece.loops.map((loop) =>
      loop.flatMap((id, i) => {
        const from = loop.at(i - 1)!
        if (uses.get(key(from, id))! % 2 === 0) return [id]
        const a = points[from]!,
          d = minus(points[id]!, a)
        const length = Math.hypot(...d)
        const between = ends.flatMap((k) => {
          if (k === from || k === id) return []
          const e = minus(points[k]!, a)
          const t = dot(d, e) / (length * length)
          if (t <= 0 || t >= 1 || Math.hypot(...cross(d, e)) / length > near) return []
          return [{ t, k }]
        })
        return [...between.toSorted((p, q) => p.t - q.t).map(({ k }) => k), id]
      }),
    )
}

/** One solid from two, with no faces inside the other. Pass only closed solids. */
export const join = (a: Solid, b: Solid): Solid => combine(a, b, "join")
/** The solid with the tool's volume taken out, as a drill or a mill leaves it. */
export const carve = (solid: Solid, tool: Solid): Solid => combine(solid, tool, "carve")
/** The volume two solids share. */
export const overlap = (a: Solid, b: Solid): Solid => combine(a, b, "overlap")
