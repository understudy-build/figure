import { polygon, type Curve } from "../curve.ts"
import { positive, turn, type Point, type Point3 } from "../geometry.ts"
import { mesh, wind, type Polygon, type Solid } from "./solid.ts"
import { add, cross, dot, minus, times, unit } from "./vector.ts"

/** Turn a direction the way that takes a to b by the shortest route. */
function carry(v: Point3, { a, b }: { a: Point3; b: Point3 }): Point3 {
  const both = add(a, b)
  return add(minus(v, times(both, dot(v, both) / (1 + dot(a, b)))), times(b, 2 * dot(v, a)))
}

/** The profile placed at every point of the path, carried forward so it never twists. */
function rings(
  profile: readonly Point[],
  { path, closed }: { path: readonly Point3[]; closed: boolean },
): Point3[][] {
  if (path.length < 2) throw new RangeError("A path needs at least two points")
  const last = path.length - 1
  const legs = path
    .slice(closed ? 0 : 1)
    .map((to, i) => unit(minus(to, closed ? path.at(i - 1)! : path[i]!)))
  const corners = path.map((_, i) => {
    // A path that ends has one leg at each end, and its profile stands square to it.
    const into = legs[closed ? i : Math.max(i - 1, 0)]!,
      out = legs[closed ? (i + 1) % path.length : Math.min(i, last - 1)]!
    const both = add(into, out)
    if (Math.hypot(...both) < 1e-6) throw new RangeError("A path cannot double back on itself")
    const tangent = unit(both)
    const bend = minus(out, into)
    const across = Math.hypot(...bend) < 1e-9 ? undefined : unit(bend)
    // The slanted cut across a corner is longer than the profile, as in a picture frame.
    return { out, tangent, across, stretch: 1 / dot(into, tangent) - 1 }
  })
  const next = (normal: Point3, i: number) => {
    const { tangent, out } = corners[i]!
    const to = corners[(i + 1) % path.length]!.tangent
    return carry(carry(normal, { a: tangent, b: out }), { a: out, b: to })
  }
  const first = corners[0]!.tangent
  const side: Point3 = Math.abs(first[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]
  const start = unit(minus(side, times(first, dot(side, first))))
  const normals = [start]
  for (let i = 0; i < last; i++) normals.push(next(normals[i]!, i))
  // A path that leaves its plane comes back turned. Spread the difference over the closed loop.
  const back = closed ? next(normals[last]!, last) : start
  const slip = Math.atan2(dot(cross(back, start), first), dot(back, start))
  return path.map((center, i) => {
    const { tangent, across, stretch } = corners[i]!
    const angle = (slip * i) / path.length
    const n = normals[i]!,
      b = cross(tangent, n)
    const u = add(times(n, Math.cos(angle)), times(b, Math.sin(angle))),
      v = add(times(n, -Math.sin(angle)), times(b, Math.cos(angle)))
    return profile.map(([x, y]) => {
      const off = add(times(u, x), times(v, y))
      return add(center, across ? add(off, times(across, dot(off, across) * stretch)) : off)
    })
  })
}

function skin(
  profile: readonly Point[],
  { path, closed }: { path: readonly Point3[]; closed: boolean },
): Polygon[] {
  const all = rings(profile, { path, closed })
  const polygons: Polygon[] = []
  for (let i = 0; i < (closed ? all.length : all.length - 1); i++) {
    const a = all[i]!,
      b = all[(i + 1) % all.length]!
    a.forEach((_, k) => {
      const n = (k + 1) % a.length
      polygons.push({ loops: [[a[k]!, a[n]!, b[n]!, b[k]!]] })
    })
  }
  if (!closed) polygons.push({ loops: [all[0]!.toReversed()] }, { loops: [all.at(-1)!] })
  return polygons
}

/**
 * Move a flat profile along a path of 3D points. The profile's x and y axes are carried forward
 * without twisting, corners are mitered, and an open path is capped at both ends.
 */
export function sweep(
  profile: readonly Point[] | Curve,
  { path, closed = false }: { path: readonly Point3[]; closed?: boolean },
): Solid {
  return mesh(skin(wind(polygon(profile), 1), { path, closed }))
}

/** Sweep a circle along a path. The frame is carried forward, so the tube never twists. */
export function tube(
  path: readonly Point3[],
  { radius, closed = false, steps = 12 }: { radius: number; closed?: boolean; steps?: number },
): Solid {
  positive(radius, "radius")
  const circle = Array.from({ length: steps }, (_, k): Point => {
    const angle = (k / steps) * turn
    return [radius * Math.cos(angle), radius * Math.sin(angle)]
  })
  // Round even with few sides. Only the flat ends are sharp.
  return mesh(skin(circle, { path, closed }), { crease: 1.2 })
}
