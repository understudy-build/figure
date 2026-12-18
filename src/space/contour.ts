import type { Point3 } from "../geometry.ts"
import { fan, hatch, type Row } from "./hatch.ts"
import type { Face, Solid } from "./solid.ts"
import { add, cross, dot, minus, times, unit } from "./vector.ts"

type Matrix = [number, number, number, number, number, number, number, number, number]

/** Eigenvectors of a symmetric matrix, by Jacobi rotations, sorted by eigenvalue. */
function eigen(m: Matrix): Point3[] {
  const a = [...m]
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  for (let sweep = 0; sweep < 24; sweep++) {
    const off = a[1]! ** 2 + a[2]! ** 2 + a[5]! ** 2
    if (off < 1e-24 * (a[0]! ** 2 + a[4]! ** 2 + a[8]! ** 2 + 1e-300)) break
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      const apq = a[p * 3 + q]!
      if (Math.abs(apq) < 1e-300) continue
      const theta = (a[q * 3 + q]! - a[p * 3 + p]!) / (2 * apq)
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1),
        s = t * c
      for (let k = 0; k < 3; k++) {
        const akp = a[k * 3 + p]!,
          akq = a[k * 3 + q]!
        a[k * 3 + p] = c * akp - s * akq
        a[k * 3 + q] = s * akp + c * akq
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p * 3 + k]!,
          aqk = a[q * 3 + k]!
        a[p * 3 + k] = c * apk - s * aqk
        a[q * 3 + k] = s * apk + c * aqk
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k * 3 + p]!,
          vkq = v[k * 3 + q]!
        v[k * 3 + p] = c * vkp - s * vkq
        v[k * 3 + q] = s * vkp + c * vkq
      }
    }
  }
  return [0, 1, 2]
    .toSorted((i, k) => a[i * 4]! - a[k * 4]!)
    .map((i): Point3 => [v[i]!, v[3 + i]!, v[6 + i]!])
}

function area({ points }: Solid, face: Face): number {
  let sum: Point3 = [0, 0, 0]
  for (const loop of face.loops) {
    const origin = points[loop[0]!]!
    for (let i = 1; i + 1 < loop.length; i++)
      sum = add(sum, cross(minus(points[loop[i]!]!, origin), minus(points[loop[i + 1]!]!, origin)))
  }
  return Math.abs(dot(sum, face.normal)) / 2
}

export type Grain = {
  readonly axis: Point3
  readonly center: Point3
  /** Lines run around the axis, as on a turned part, or along it, as on a bar. */
  readonly around: boolean
  /** Planes through the axis for half a turn, so lines at the widest radius lie a pitch apart. */
  readonly count: number
}

/**
 * The axis a body is shaped around. Curved faces turn about it, so it is the direction their
 * normals avoid. A body without curves has no form to follow.
 */
export function grain({ solid, pitch }: { solid: Solid; pitch: number }): Grain | undefined {
  const { points, faces } = solid
  const sum: Matrix = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  let curved = false
  for (const face of faces) {
    if (!face.curved) continue
    curved = true
    const weight = area(solid, face)
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 3; k++) sum[i * 3 + k]! += face.normal[i]! * face.normal[k]! * weight
  }
  if (!curved) return undefined
  const center = times(points.reduce(add, [0, 0, 0] as Point3), 1 / points.length)
  const axis = unit(eigen(sum)[0]!)
  let low = Infinity,
    high = -Infinity,
    radius = 0
  for (const point of points) {
    const offset = minus(point, center)
    const along = dot(offset, axis)
    low = Math.min(low, along)
    high = Math.max(high, along)
    radius = Math.max(radius, Math.hypot(...minus(offset, times(axis, along))))
  }
  if (radius === 0) return undefined
  const count = Math.max(4, Math.round((Math.PI * radius) / pitch))
  return { axis, center, around: Math.PI * 2 * radius >= high - low, count }
}

/**
 * Hatch that follows the form: rings around a turned part, lines along a bar. A turned part's flat
 * faces take lines that radiate from the axis. False for the end of a bar, which no family
 * follows, so the caller hatches it plainly.
 */
export function contour(
  solid: Solid,
  face: Face,
  {
    grain: { axis, center, around, count },
    pitch,
    value,
    draw,
  }: {
    grain: Grain
    pitch: number
    value: (normal: Point3) => number
    draw: (row: Row) => void
  },
): boolean {
  const facing = Math.abs(dot(face.normal, axis))
  const point = solid.points[face.loops[0]![0]!]!
  // A face that contains the axis meets every plane through it in the same line.
  const holds = facing < 0.1 && Math.abs(dot(minus(point, center), face.normal)) < pitch / 4
  if (!around && facing > 0.9) return false
  // The cap of a dome keeps its rings. Only a flat end radiates.
  if ((around && (face.curved || facing < 0.9)) || holds)
    hatch(solid, face, { across: axis, pitch, offset: dot(center, axis), value, draw })
  else fan(solid, face, { axis, center, count, value, draw })
  return true
}
