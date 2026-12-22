import type { Point3 } from "../geometry.ts"
import { hatch, type Row, type Value } from "./hatch.ts"
import { area, type Face, type Solid } from "./solid.ts"
import { add, dot, minus, norm, span, times, unit } from "./vector.ts"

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
      const rotate = (matrix: number[], stride: number) => {
        for (let k = 0; k < 3; k++) {
          const i = k * (3 / stride) + p * stride,
            j = k * (3 / stride) + q * stride
          const x = matrix[i]!,
            y = matrix[j]!
          matrix[i] = c * x - s * y
          matrix[j] = s * x + c * y
        }
      }
      rotate(a, 1)
      rotate(a, 3)
      rotate(v, 1)
    }
  }
  return [0, 1, 2]
    .toSorted((i, k) => a[i * 4]! - a[k * 4]!)
    .map((i): Point3 => [v[i]!, v[3 + i]!, v[6 + i]!])
}

/**
 * Hatch that follows the form: rings around a turned part, lines along a bar. Curved faces turn
 * about the axis a body is shaped around, so it is the direction their normals avoid. A body without
 * curves has no form to follow, and neither has the end of a bar, so the caller hatches them plainly.
 */
export function contour(
  solid: Solid,
  { pitch }: { pitch: number },
): ((face: Face, value: Value) => Row[] | undefined) | undefined {
  const { points, faces } = solid
  const sum: Matrix = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  let curved = false
  for (const face of faces) {
    if (!face.curved) continue
    curved = true
    let sumArea: Point3 = [0, 0, 0]
    for (const loop of face.loops) sumArea = area(loop, { points, sum: sumArea })
    const weight = Math.abs(dot(sumArea, face.normal)) / 2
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
    radius = Math.max(radius, norm(minus(offset, times(axis, along))))
  }
  if (radius === 0) return undefined
  // Lines run around the axis, as on a turned part, or along it, as on a bar.
  const around = Math.PI * 2 * radius >= high - low
  // Planes through the axis for half a turn, so lines at the widest radius lie a pitch apart.
  const count = Math.max(4, Math.round((Math.PI * radius) / pitch))
  const [u, v] = span(axis)
  return (face, value) => {
    const facing = Math.abs(dot(face.normal, axis))
    const point = points[face.loops[0]![0]!]!
    // A face that contains the axis meets every plane through it in the same line.
    const holds = facing < 0.1 && Math.abs(dot(minus(point, center), face.normal)) < pitch / 4
    if (!around && facing > 0.9) return undefined
    // The cap of a dome keeps its rings. Only a flat end takes lines that radiate from the axis.
    if ((around && (face.curved || facing < 0.9)) || holds)
      return hatch(solid, face, { across: axis, pitch, offset: dot(center, axis), value })
    return Array.from({ length: count }, (_, only) => {
      const angle = (only / count) * Math.PI
      const across = add(times(u, -Math.sin(angle)), times(v, Math.cos(angle)))
      return hatch(solid, face, { across, pitch: 1, offset: dot(across, center), value, only })
    }).flat()
  }
}
