import * as curves from "../curve.ts"
import { positive, turn, type Point, type Point3 } from "../geometry.ts"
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

/**
 * Join polygons into a solid. Points that coincide are shared, edges sharper than crease radians
 * are drawn, and a closed solid is turned outside out whichever way its polygons wind.
 */
export function mesh(
  polygons: readonly Polygon[],
  { crease = 0.6 }: { crease?: number } = {},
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
  const faces: { loops: number[][]; normal: Point3; section: boolean }[] = []
  let volume = 0
  for (const { loops: source, section = false } of polygons) {
    const loops = source
      .map((loop) => loop.map(weld).filter((index, i, all) => index !== all.at(i - 1)))
      .filter((loop) => loop.length > 2)
    if (!loops.length) continue
    const sum = loops
      .map((loop) => area(loop.map((i) => points[i]!)))
      .reduce(add, [0, 0, 0] as Point3)
    if (Math.hypot(...sum) < 1e-9) continue
    volume += dot(sum, points[loops[0]![0]!]!)
    faces.push({ loops, normal: unit(sum), section })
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
    dot(faces[a]!.normal, faces[b]!.normal) < limit || faces[a]!.section !== faces[b]!.section
  // Away from creases every face at a point agrees on the normal, so work it out once.
  const agreed = new Map<number, Point3>()
  for (const [index, near] of around)
    if (near.every(({ face: a }, i) => near.every(({ face: b }, k) => k <= i || !sharp(a, b))))
      agreed.set(index, blend(near))
  function blend(near: readonly { face: number; angle: number }[]): Point3 {
    let x = 0,
      y = 0,
      z = 0
    for (const { face, angle } of near) {
      const { normal } = faces[face]!
      x += normal[0] * angle
      y += normal[1] * angle
      z += normal[2] * angle
    }
    return Math.hypot(x, y, z) > 1e-9 ? unit([x, y, z]) : faces[near[0]!.face]!.normal
  }
  const corner = (f: number, index: number): Point3 => {
    const same = agreed.get(index)
    if (same) return same
    const near = around.get(index)!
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
      const curved = corners.some((loop) => loop.some((n) => dot(n, face.normal) < 1 - 1e-7))
      return { loops: face.loops, normal: face.normal, section: face.section, corners, curved }
    }),
    edges: Array.from(shared.values(), (edge) => ({
      ...edge,
      crease: edge.faces.length !== 2 || sharp(edge.faces[0]!, edge.faces[1]!),
    })),
  }
}

function wind(loop: readonly Point[], direction: 1 | -1): readonly Point[] {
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
    crease,
  }: { depth: number; holes?: readonly (readonly Point[] | curves.Curve)[]; crease?: number },
): Solid {
  positive(depth, "depth")
  const loops = [
    wind(curves.polygon(outline), 1),
    ...holes.map((hole) => wind(curves.polygon(hole), -1)),
  ]
  const lift = (z: number) => loops.map((loop) => loop.map(([x, y]): Point3 => [x, y, z]))
  const top = lift(depth),
    bottom = lift(0)
  const walls = bottom.flatMap((loop, l) =>
    loop.map((b, i): Polygon => {
      const a = loop.at(i - 1)!
      return { loops: [[a, b, top[l]![i]!, top[l]!.at(i - 1)!]] }
    }),
  )
  return mesh(
    [{ loops: top }, { loops: bottom.map((loop) => loop.toReversed()) }, ...walls],
    crease === undefined ? {} : { crease },
  )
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

/** Sweep a circle along a path. The frame is carried forward, so the tube never twists. */
export function tube(
  path: readonly Point3[],
  { radius, closed = false, steps = 12 }: { radius: number; closed?: boolean; steps?: number },
): Solid {
  positive(radius, "radius")
  if (path.length < 2) throw new RangeError("A tube needs at least two points")
  const last = path.length - 1
  const tangents = path.map((_, i) =>
    unit(
      minus(
        path[closed ? (i + 1) % path.length : Math.min(i + 1, last)]!,
        path[closed ? (i + last) % path.length : Math.max(i - 1, 0)]!,
      ),
    ),
  )
  const normals: Point3[] = []
  for (const tangent of tangents) {
    const previous: Point3 = normals.at(-1) ?? (Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])
    normals.push(unit(minus(previous, times(tangent, dot(previous, tangent)))))
  }
  // Parallel transport comes back turned. Spread the difference over the closed loop.
  let slip = 0
  if (closed) {
    const t = tangents[0]!,
      start = normals[0]!,
      end = normals[last]!
    const back = unit(minus(end, times(t, dot(end, t))))
    slip = Math.atan2(dot(cross(back, start), t), dot(back, start))
  }
  const rings = path.map((center, i) => {
    const n = normals[i]!,
      b = cross(tangents[i]!, n)
    return Array.from({ length: steps }, (_, k) => {
      const angle = (k / steps) * turn + (slip * i) / path.length
      return add(
        center,
        add(times(n, radius * Math.cos(angle)), times(b, radius * Math.sin(angle))),
      )
    })
  })
  const polygons: Polygon[] = []
  for (let i = 0; i < (closed ? path.length : last); i++) {
    const a = rings[i]!,
      b = rings[(i + 1) % path.length]!
    for (let k = 0; k < steps; k++) {
      const n = (k + 1) % steps
      polygons.push({ loops: [[a[k]!, a[n]!, b[n]!, b[k]!]] })
    }
  }
  if (!closed) polygons.push({ loops: [rings[0]!.toReversed()] }, { loops: [rings[last]!] })
  // Round even with few sides. Only the flat ends are sharp.
  return mesh(polygons, { crease: 1.2 })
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
  return lathe(profile, { steps })
}

/** A single polygon. It can hide lines behind it and catch shadows, but has no thickness. */
export function sheet(
  outline: readonly Point3[],
  holes: readonly (readonly Point3[])[] = [],
): Solid {
  return mesh([{ loops: [outline, ...holes] }])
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
  type Piece = Polygon & { normal: Point3; inFront: boolean[] }
  let pieces: Piece[] = solid.faces.map(({ loops, normal, section }) => ({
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
  return mesh(kept.length ? [...kept, ...caps] : [])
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
