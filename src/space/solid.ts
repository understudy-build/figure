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

/** Points closer than this grid are one point. */
const key = ([x, y, z]: Point3) =>
  Math.round(x * 1e5) + "," + Math.round(y * 1e5) + "," + Math.round(z * 1e5)

function area(loop: Loop): Point3 {
  const origin = loop[0]!
  let sum: Point3 = [0, 0, 0]
  for (let i = 1; i + 1 < loop.length; i++)
    sum = add(sum, cross(minus(loop[i]!, origin), minus(loop[i + 1]!, origin)))
  return sum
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
  const points: Point3[] = []
  const known = new Map<string, number>()
  const weld = (point: Point3): number => {
    if (!point.every(Number.isFinite)) throw new RangeError("Expected finite coordinates")
    const cell = key(point)
    const index = known.get(cell) ?? points.length
    if (index === points.length) {
      known.set(cell, index)
      points.push(point)
    }
    return index
  }
  const faces: { loops: number[][]; normal: Point3; size: number; section: boolean; source: P }[] =
    []
  let volume = 0
  for (const polygon of polygons) {
    const { loops: given, section = false } = polygon
    const loops = given
      .map((loop) => loop.map(weld).filter((index, i, all) => index !== all.at(i - 1)))
      .filter((loop) => loop.length > 2)
    if (!loops.length) continue
    const sum = loops
      .map((loop) => area(loop.map((i) => points[i]!)))
      .reduce(add, [0, 0, 0] as Point3)
    const size = Math.hypot(...sum)
    if (size < 1e-9) continue
    volume += dot(sum, points[loops[0]![0]!]!)
    faces.push({ loops, normal: unit(sum), size, section, source: polygon })
  }

  const shared = new Map<number, { ends: [number, number]; faces: number[] }>()
  faces.forEach(({ loops }, f) => {
    for (const loop of loops)
      loop.forEach((b, i) => {
        const a = loop.at(i - 1)!
        const pair = Math.min(a, b) * points.length + Math.max(a, b)
        const edge = shared.get(pair)
        if (edge) edge.faces.push(f)
        else shared.set(pair, { ends: [a, b], faces: [f] })
      })
  })
  const closed = [...shared.values()].every((edge) => edge.faces.length % 2 === 0)
  if (closed && volume < 0)
    for (const face of faces) {
      for (const loop of face.loops) loop.reverse()
      face.normal = times(face.normal, -1)
    }

  const limit = Math.cos(crease)
  const around = new Map<number, { face: number; angle: number }[]>()
  faces.forEach(({ loops }, face) => {
    for (const loop of loops)
      loop.forEach((index, i) => {
        const a = minus(points[loop.at(i - 1)!]!, points[index]!)
        const b = minus(points[loop[(i + 1) % loop.length]!]!, points[index]!)
        const angle = Math.atan2(Math.hypot(...cross(a, b)), dot(a, b))
        const list = around.get(index)
        if (list) list.push({ face, angle })
        else around.set(index, [{ face, angle }])
      })
  })
  const sharp = (a: number, b: number) =>
    faces[a]!.section !== faces[b]!.section ||
    (joint?.(faces[a]!.source, faces[b]!.source) ?? dot(faces[a]!.normal, faces[b]!.normal) < limit)
  const edges = Array.from(shared.values(), (edge) => ({
    ...edge,
    crease: edge.faces.length !== 2 || sharp(edge.faces[0]!, edge.faces[1]!),
  }))
  // At the points a crease of the surface itself touches, the pairs of faces that meet smoothly.
  const creased = new Map<number, number[][]>()
  for (const { ends, crease: drawn, faces: near } of edges)
    if (drawn && near.length === 2 && near.every((f) => !faces[f]!.section))
      for (const end of ends) creased.set(end, [])
  for (const { ends, crease: drawn, faces: near } of edges)
    if (!drawn) for (const end of ends) creased.get(end)?.push(near)
  // Away from creases every face at a point agrees on the normal, so work it out once.
  const agreed = new Map<number, Point3>()
  for (const [index, near] of around)
    if (near.every(({ face: a }, i) => near.every(({ face: b }, k) => k <= i || !sharp(a, b))))
      agreed.set(index, blend(near))
  function blend(near: readonly { face: number; angle: number }[]): Point3 {
    const least = Math.min(...near.map(({ face }) => faces[face]!.size))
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
    const same = agreed.get(index)
    if (same) return same
    const near = around.get(index)!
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
    const smooth = near.filter(({ face }) => !sharp(f, face))
    // Smooth steps that add up to a sharp turn mean the surface comes to a point here.
    const tip = smooth.some(({ face }) =>
      near.some(({ face: third }) => !sharp(face, third) && sharp(f, third)),
    )
    return tip ? [0, 0, 0] : blend(smooth)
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
const filled = (loops: readonly Loop[]) => loops.filter((loop) => Math.hypot(...area(loop)) > 1e-9)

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
      const { below, above } = split(piece.loops, { height, along: cross(piece.normal, normal) })
      const flush = piece.loops.every((loop) => loop.every((p) => height(p) === 0))
      return [
        {
          ...piece,
          loops: filled(below),
          inFront: [...piece.inFront, flush && dot(piece.normal, normal) < 0],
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
  const next = new Map<string, Point3[]>()
  const directed = links.filter(([a, b]) => key(a) !== key(b))
  const travelled = new Set(directed.map(([a, b]) => key(a) + ">" + key(b)))
  for (const [a, b] of directed) {
    // A flush face and its neighbor travel the same edge both ways. Neither opens a section.
    if (travelled.has(key(b) + ">" + key(a))) continue
    const ends = next.get(key(a))
    if (ends) ends.push(b)
    else next.set(key(a), [b])
  }
  const loops: Loop[] = []
  for (const [start, ends] of next)
    while (ends.length) {
      const loop: Point3[] = []
      let at = start
      for (;;) {
        const to = next.get(at)?.pop()
        if (!to) break
        loop.push(to)
        at = key(to)
        if (at === start) break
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
