import * as curves from "../curve.ts"
import { positive, turn, type Point, type Point3 } from "../geometry.ts"
import { stack, type Rim } from "./rim.ts"
import { split, type Loop } from "./split.ts"
import { add, cross, dot, minus, times, unit } from "./vector.ts"

export type Face = {
  readonly loops: readonly (readonly number[])[]
  readonly normal: Point3
  /**
   * Surface normals at every corner, so a faceted cylinder still has a smooth contour. The tip of a
   * cone has none, and holds zeros.
   */
  readonly corners: readonly (readonly Point3[])[]
  readonly curved: boolean
  readonly section: boolean
}
export type Edge = {
  readonly ends: readonly [number, number]
  readonly faces: readonly number[]
  readonly crease: boolean
}
export type Solid = {
  readonly points: readonly Point3[]
  readonly faces: readonly Face[]
  readonly edges: readonly Edge[]
  /** A closed surface hides its own back, so only its front can cover other lines. */
  readonly closed: boolean
}
/** Loops share one plane. The first is the outline and the rest are holes. */
export type Polygon = { readonly loops: readonly Loop[]; readonly section?: boolean }

/** Points in one cell of this many to a unit are one point. */
const grid = 1e5

/** Points without repeats, found by open addressing. */
class Weld {
  readonly points: Point3[] = []
  readonly #slots: Int32Array
  readonly #cells: Float64Array

  /** Room for count points at most. */
  constructor(count: number) {
    this.#slots = new Int32Array(2 << (32 - Math.clz32(count)))
    this.#cells = new Float64Array(count * 3)
  }

  /** The index of a point, which is new unless one is known in its cell. */
  add(point: Point3): number {
    const x = Math.round(point[0] * grid),
      y = Math.round(point[1] * grid),
      z = Math.round(point[2] * grid)
    if (!Number.isFinite(x + y + z)) throw new RangeError("Expected finite coordinates")
    const slots = this.#slots,
      cells = this.#cells,
      mask = slots.length - 1
    let hash = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
    hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b)
    for (let slot = (hash ^ (hash >>> 13)) & mask; ; slot = (slot + 1) & mask) {
      const known = slots[slot]! - 1,
        at = known * 3
      if (known < 0) {
        const index = this.points.length
        cells[index * 3] = x
        cells[index * 3 + 1] = y
        cells[index * 3 + 2] = z
        slots[slot] = index + 1
        this.points.push(point)
        return index
      }
      if (cells[at] === x && cells[at + 1] === y && cells[at + 2] === z) return known
    }
  }
}

/** Twice the area of a loop, as a vector along its normal. */
function area(loop: readonly number[], points: readonly Point3[]): Point3 {
  const [ox, oy, oz] = points[loop[0]!]!
  let [bx, by, bz] = points[loop[1]!]!
  let x = 0,
    y = 0,
    z = 0
  for (let i = 2; i < loop.length; i++) {
    const [cx, cy, cz] = points[loop[i]!]!
    x += (by - oy) * (cz - oz) - (bz - oz) * (cy - oy)
    y += (bz - oz) * (cx - ox) - (bx - ox) * (cz - oz)
    z += (bx - ox) * (cy - oy) - (by - oy) * (cx - ox)
    bx = cx
    by = cy
    bz = cz
  }
  return [x, y, z]
}

/** Faces that turn by less than this many radians read as one smooth surface. */
const gentle = 0.6

/**
 * Join polygons into a solid. Points that coincide are shared, edges sharper than crease radians
 * are drawn, and a closed solid is turned outside out whichever way its polygons wind.
 */
export function mesh(polygons: readonly Polygon[], options: { crease?: number } = {}): Solid {
  return assemble(polygons, options)
}

/** Build a solid where joint, when it has an answer, says whether two polygons meet at a crease. */
export function assemble<P extends Polygon>(
  polygons: readonly P[],
  { crease = gentle, joint }: { crease?: number; joint?: (a: P, b: P) => boolean | undefined } = {},
): Solid {
  let count = 0
  for (const { loops } of polygons) for (const loop of loops) count += loop.length
  const pool = new Weld(count)
  const { points } = pool
  const faces: { loops: number[][]; normal: Point3; size: number; section: boolean; source: P }[] =
    []
  let volume = 0
  for (const polygon of polygons) {
    const { loops: given, section = false } = polygon
    const loops: number[][] = []
    for (const loop of given) {
      const ids: number[] = []
      for (const point of loop) {
        const id = pool.add(point)
        if (id !== ids.at(-1)) ids.push(id)
      }
      while (ids.length > 1 && ids[0] === ids.at(-1)) ids.shift()
      if (ids.length > 2) loops.push(ids)
    }
    if (!loops.length) continue
    let x = 0,
      y = 0,
      z = 0
    for (const loop of loops) {
      const [u, v, w] = area(loop, points)
      x += u
      y += v
      z += w
    }
    const size = Math.hypot(x, y, z)
    if (size < 1e-9) continue
    volume += dot([x, y, z], points[loops[0]![0]!]!)
    faces.push({ loops, normal: unit([x, y, z]), size, section, source: polygon })
  }

  // Edges that leave a point for one with a higher index, as a chain through next.
  const heads = new Int32Array(points.length).fill(-1),
    next: number[] = []
  const shared: { ends: [number, number]; faces: number[] }[] = []
  faces.forEach(({ loops }, f) => {
    for (const loop of loops) {
      let a = loop.at(-1)!
      for (const b of loop) {
        const low = Math.min(a, b),
          high = a + b - low
        let e = heads[low]!
        while (e >= 0 && shared[e]!.ends[0] + shared[e]!.ends[1] !== low + high) e = next[e]!
        if (e >= 0) shared[e]!.faces.push(f)
        else {
          next.push(heads[low]!)
          heads[low] = shared.length
          shared.push({ ends: [a, b], faces: [f] })
        }
        a = b
      }
    }
  })
  const closed = shared.every((edge) => edge.faces.length % 2 === 0)
  if (closed && volume < 0)
    for (const face of faces) {
      for (const loop of face.loops) loop.reverse()
      face.normal = times(face.normal, -1)
    }

  const limit = Math.cos(crease)
  /** The faces around each point, with the angle each takes up there. */
  const around: { face: number; angle: number }[][] = points.map(() => [])
  faces.forEach(({ loops }, face) => {
    for (const loop of loops) {
      let before = points[loop.at(-1)!]!,
        at = points[loop[0]!]!
      for (let i = 0; i < loop.length; i++) {
        const after = points[loop[i + 1 < loop.length ? i + 1 : 0]!]!
        const a = minus(before, at),
          b = minus(after, at)
        const [x, y, z] = cross(a, b)
        around[loop[i]!]!.push({
          face,
          angle: Math.atan2(Math.sqrt(x * x + y * y + z * z), dot(a, b)),
        })
        before = at
        at = after
      }
    }
  })
  const sharp = (a: number, b: number) =>
    faces[a]!.section !== faces[b]!.section ||
    (joint?.(faces[a]!.source, faces[b]!.source) ?? dot(faces[a]!.normal, faces[b]!.normal) < limit)
  const edges = shared.map(({ ends, faces: near }) => ({
    ends,
    faces: near,
    crease: near.length !== 2 || sharp(near[0]!, near[1]!),
  }))
  // At the points a crease of the surface itself touches, the pairs of faces that meet smoothly.
  const creased = new Map<number, number[][]>()
  for (const { ends, crease: drawn, faces: near } of edges)
    if (drawn && near.length === 2 && near.every((f) => !faces[f]!.section))
      for (const end of ends) creased.set(end, [])
  for (const { ends, crease: drawn, faces: near } of edges)
    if (!drawn) for (const end of ends) creased.get(end)?.push(near)
  // Away from creases every face at a point agrees on the normal, so work it out once.
  const agreed = around.map((near) => (smooth(near) ? blend(near) : undefined))
  function smooth(near: readonly { face: number }[]): boolean {
    for (let i = 0; i < near.length; i++)
      for (let k = i + 1; k < near.length; k++)
        if (sharp(near[i]!.face, near[k]!.face)) return false
    return near.length > 0
  }
  function blend(near: readonly { face: number; angle: number }[]): Point3 {
    let least = Infinity
    for (const { face } of near) least = Math.min(least, faces[face]!.size)
    let x = 0,
      y = 0,
      z = 0
    for (const { face, angle } of near) {
      const { normal, size } = faces[face]!
      // A face many times larger than its neighbor is a flat side next to a fillet and stays flat.
      // Faces of similar size sample one round surface, where angles alone give the truest outline.
      // The limit leaves a flat side just enough lean to find its outline when seen edge on.
      const weight = angle * (1 + Math.min(size / least / 8, 20) ** 3)
      x += normal[0] * weight
      y += normal[1] * weight
      z += normal[2] * weight
    }
    return Math.hypot(x, y, z) > 1e-9 ? unit([x, y, z]) : faces[near[0]!.face]!.normal
  }
  const corner = (f: number, index: number): Point3 => {
    const same = agreed[index]
    if (same) return same
    const near = around[index]!
    const pairs = creased.get(index)
    if (pairs) {
      // The faces reached without crossing a crease share one normal, so no outline can slip
      // between two that disagree, as where the corner of a rounded rim fades into the flat.
      const reached = [f]
      for (const at of reached)
        for (const pair of pairs)
          if (pair.includes(at))
            for (const face of pair) if (!reached.includes(face)) reached.push(face)
      return blend(near.filter(({ face }) => reached.includes(face)))
    }
    const joined = near.filter(({ face }) => !sharp(f, face))
    // Smooth steps that add up to a sharp turn mean the surface comes to a point here.
    const tip = joined.some(({ face }) =>
      near.some(({ face: third }) => !sharp(face, third) && sharp(f, third)),
    )
    return tip ? [0, 0, 0] : blend(joined)
  }
  return {
    points,
    closed,
    faces: faces.map((face, f) => {
      const corners = face.loops.map((loop) => loop.map((index) => corner(f, index)))
      const curved = corners.some((loop) => loop.some((n) => dot(n, face.normal) < 1 - 1e-12))
      return { loops: face.loops, normal: face.normal, section: face.section, corners, curved }
    }),
    edges,
  }
}

export function wind(loop: readonly Point[], direction: 1 | -1): readonly Point[] {
  let sum = 0
  loop.forEach(([x, y], i) => {
    const [u, v] = loop.at(i - 1)!
    sum += u * y - x * v
  })
  if (sum === 0) throw new RangeError("An outline must enclose an area")
  return Math.sign(sum) === direction ? loop : loop.toReversed()
}

/** Raise a flat outline from z = 0. Holes go all the way through. */
export function extrude(
  outline: readonly Point[] | curves.Curve,
  {
    depth,
    holes = [],
    crease = gentle,
    rim,
  }: {
    depth: number
    holes?: readonly (readonly Point[] | curves.Curve)[]
    crease?: number
    rim?: Rim
  },
): Solid {
  positive(depth, "depth")
  const loops = [
    wind(curves.polygon(outline), 1),
    ...holes.map((hole) => wind(curves.polygon(hole), -1)),
  ]
  const levels = stack(loops, { depth, rim })
  type Side = Polygon & { wall?: Point }
  const walls = levels.slice(1).flatMap((top, j) =>
    levels[j]!.flatMap((loop, l) =>
      loop.map((b, i): Side => {
        const a = loop.at(i - 1)!,
          [x, y] = loops[l]![i]!,
          [u, v] = loops[l]!.at(i - 1)!
        const length = Math.hypot(x - u, y - v)
        return {
          loops: [[a, b, top[l]![i]!, top[l]!.at(i - 1)!]],
          wall: [(x - u) / length, (y - v) / length],
        }
      }),
    ),
  )
  const ends: Side[] = [
    { loops: levels.at(-1)! },
    { loops: levels[0]!.map((loop) => loop.toReversed()) },
  ]
  return assemble([...ends, ...walls], {
    crease,
    // A sharp corner of the outline stays sharp all the way over a rounded rim.
    joint: ({ wall: p }, { wall: q }) =>
      p && q && p[0] * q[0] + p[1] * q[1] < Math.cos(crease) ? true : undefined,
  })
}

/**
 * Turn a profile of [radius, z] points around the z axis. An open profile that starts and ends on
 * the axis makes a solid. Set ring to join its ends instead, as in a washer or a bearing race. A
 * closed curve is always a ring.
 */
export function lathe(profile: curves.Curve, options?: { steps?: number; crease?: number }): Solid
export function lathe(
  profile: readonly Point[],
  options?: { steps?: number; ring?: boolean; crease?: number },
): Solid
export function lathe(
  shape: readonly Point[] | curves.Curve,
  { steps = 64, ring = false, crease }: { steps?: number; ring?: boolean; crease?: number } = {},
): Solid {
  const profile = "segments" in shape ? curves.points(shape) : shape
  const joined = "segments" in shape ? curves.closes(shape) : ring
  if (!Number.isSafeInteger(steps) || steps < 3)
    throw new RangeError("steps must be an integer of at least 3")
  if (profile.some(([radius]) => radius < 0)) throw new RangeError("radius must not be negative")
  const at = ([radius, z]: Point, i: number): Point3 => {
    const angle = ((i % steps) / steps) * turn
    return [radius * Math.cos(angle), radius * Math.sin(angle), z]
  }
  const bands = profile
    .slice(joined ? 0 : 1)
    .map((b, i): [Point, Point] => [joined ? profile.at(i - 1)! : profile[i]!, b])
  return mesh(
    bands.flatMap(([a, b]) =>
      Array.from({ length: steps }, (_, i) => ({
        loops: [[at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)]],
      })),
    ),
    crease === undefined ? {} : { crease },
  )
}

/** A box resting on z = 0 and centered on the z axis. */
export function box([width, length, height]: Point3): Solid {
  const x = width / 2,
    y = length / 2
  return extrude(
    [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ],
    { depth: height },
  )
}

export function sphere(radius: number, { steps = 64 }: { steps?: number } = {}): Solid {
  positive(radius, "radius")
  const rows = Math.round(steps / 2)
  const profile = Array.from({ length: rows + 1 }, (_, i): Point => {
    const angle = (i / rows) * (turn / 2)
    return [i % rows ? radius * Math.sin(angle) : 0, -radius * Math.cos(angle)]
  })
  // Round however few sides it has, so no facet may count as a crease.
  return lathe(profile, { steps, crease: turn / 2 })
}

/** A single polygon. It can hide lines behind it and catch shadows, but has no thickness. */
export function sheet(
  outline: readonly Point3[],
  holes: readonly (readonly Point3[])[] = [],
): Solid {
  return mesh([{ loops: [outline, ...holes] }])
}

/** Whether two faces of a solid meet at a crease, or nothing when they share no edge. */
export function creases({ faces, edges }: Solid): (f: number, g: number) => boolean | undefined {
  const pair = (f: number, g: number) => Math.min(f, g) * faces.length + Math.max(f, g)
  const known = new Map<number, boolean>()
  for (const { faces: near, crease } of edges)
    if (near.length === 2) known.set(pair(near[0]!, near[1]!), crease)
  return (f, g) => known.get(pair(f, g))
}

// A corner that lies on a cutting plane leaves an empty sliver on one side of it.
const filled = (loops: readonly Loop[]) =>
  loops.filter((loop) => Math.hypot(...area([...loop.keys()], loop)) > 1e-9)

export type Plane = { readonly normal: Point3; readonly offset?: number }

/**
 * Take away the side each plane's normal points to, and cap the opening with a section. With
 * several planes only the corner in front of all of them comes off, which opens a wedge.
 */
export function cut(solid: Solid, plane: Plane | readonly Plane[]): Solid {
  const planes = ("normal" in plane ? [plane] : plane).map(({ normal, offset = 0 }) => ({
    normal: unit(normal),
    offset,
  }))
  type Piece = Polygon & { normal: Point3; inFront: boolean[]; face?: number }
  let pieces: Piece[] = solid.faces.map(({ loops, normal, section }, face) => ({
    face,
    normal,
    section,
    loops: loops.map((loop) => loop.map((i) => solid.points[i]!)),
    inFront: [],
  }))
  const divide = (list: readonly Piece[], { normal, offset }: Required<Plane>): Piece[] => {
    const height = (p: Point3) => {
      const h = dot(p, normal) - offset
      return Math.abs(h) < 1e-7 ? 0 : h
    }
    return list.flatMap((piece) => {
      let over = false,
        under = false,
        flush = true
      for (const loop of piece.loops)
        for (const p of loop) {
          const h = height(p)
          if (h > 0) over = true
          else under = true
          if (h !== 0) flush = false
        }
      const facing = flush && dot(piece.normal, normal) < 0
      // Most faces lie wholly on one side of the plane and stay as they are.
      if (!over || !under) return [{ ...piece, inFront: [...piece.inFront, over || facing] }]
      const { below, above } = split(piece.loops, { height, along: cross(piece.normal, normal) })
      return [
        {
          ...piece,
          loops: filled(below),
          inFront: [...piece.inFront, false],
        },
        { ...piece, loops: filled(above), inFront: [...piece.inFront, true] },
      ].filter(({ loops }) => loops.length)
    })
  }
  for (const each of planes) pieces = divide(pieces, each)
  // Outline each cap from the finished pieces, so caps and walls break at the same points.
  const caps = planes.flatMap((each, k) => {
    const level = (p: Point3) => Math.abs(dot(p, each.normal) - each.offset) < 1e-6
    const links: [Point3, Point3][] = []
    for (const { loops, inFront } of pieces)
      if (!inFront[k])
        for (const loop of loops)
          loop.forEach((b, i) => {
            const a = loop.at(i - 1)!
            if (level(a) && level(b)) links.push([b, a])
          })
    const loops = chain(links)
    if (!loops.length) return []
    let cap: Piece[] = [{ loops, normal: each.normal, inFront: [], section: true }]
    planes.forEach((other, j) => {
      cap =
        j === k
          ? cap.map((piece) => ({ ...piece, inFront: [...piece.inFront, true] }))
          : divide(cap, other)
    })
    return cap.filter(({ inFront }) => inFront.every(Boolean))
  })
  const kept = pieces.filter(({ inFront }) => !inFront.every(Boolean))
  const crease = creases(solid)
  return assemble(kept.length ? [...kept, ...caps] : [], {
    joint: ({ face: f }, { face: g }) =>
      f === undefined || g === undefined ? undefined : f !== g && crease(f, g),
  })
}

/** Follow directed links end to end into loops. */
function chain(links: readonly [Point3, Point3][]): Loop[] {
  const pool = new Weld(links.length * 2)
  const directed = links
    .map(([a, b]) => ({ from: pool.add(a), to: pool.add(b), at: b }))
    .filter(({ from, to }) => from !== to)
  const size = pool.points.length
  const travelled = new Set(directed.map(({ from, to }) => from * size + to))
  const next = new Map<number, { to: number; at: Point3 }[]>()
  for (const { from, to, at } of directed) {
    // A flush face and its neighbor travel the same edge both ways. Neither opens a section.
    if (travelled.has(to * size + from)) continue
    const ends = next.get(from)
    if (ends) ends.push({ to, at })
    else next.set(from, [{ to, at }])
  }
  const loops: Loop[] = []
  for (const [start, ends] of next)
    while (ends.length) {
      const loop: Point3[] = []
      let from = start
      for (;;) {
        const link = next.get(from)?.pop()
        if (!link) break
        loop.push(link.at)
        from = link.to
        if (from === start) break
      }
      if (loop.length > 2) loops.push(loop)
    }
  return loops
}

export type Pose = {
  /** Radians about each axis, applied in the order x, y, z. */
  readonly rotate?: { readonly x?: number; readonly y?: number; readonly z?: number }
  /** Where the model's own x, y and z axes should point. Applies after rotate. */
  readonly axes?: readonly [x: Point3, y: Point3, z: Point3]
  readonly scale?: number
  readonly at?: Point3
}

function spin({ rotate: { x = 0, y = 0, z = 0 } = {}, axes }: Pose): (p: Point3) => Point3 {
  const cx = Math.cos(x),
    sx = Math.sin(x),
    cy = Math.cos(y),
    sy = Math.sin(y),
    cz = Math.cos(z),
    sz = Math.sin(z)
  return ([a, b, c]) => {
    const b1 = b * cx - c * sx,
      c1 = b * sx + c * cx
    const a2 = a * cy + c1 * sy,
      c2 = c1 * cy - a * sy
    const turned: Point3 = [a2 * cz - b1 * sz, a2 * sz + b1 * cz, c2]
    if (!axes) return turned
    return add(add(times(axes[0], turned[0]), times(axes[1], turned[1])), times(axes[2], turned[2]))
  }
}

/** The function that moves single points the way place moves a solid. */
export function pose({ scale = 1, at = [0, 0, 0], ...facing }: Pose): (point: Point3) => Point3 {
  positive(scale, "scale")
  const turned = spin(facing)
  return (p) => add(times(turned(p), scale), at)
}

export function place(solid: Solid, options: Pose): Solid {
  const turned = spin(options)
  return {
    ...solid,
    points: solid.points.map(pose(options)),
    faces:
      options.rotate || options.axes
        ? solid.faces.map((face) => ({
            ...face,
            normal: turned(face.normal),
            corners: face.corners.map((loop) => loop.map(turned)),
          }))
        : solid.faces,
  }
}
