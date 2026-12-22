import type { Point3 } from "../geometry.ts"
import type { Face, Solid } from "./solid.ts"
import { cross, dot, span } from "./vector.ts"

export type Stroke = { a: Point3; b: Point3 }

export const pointed = (normal: Point3): boolean => dot(normal, normal) < 0.5

/**
 * Slices across faces, kept flat because a frame has thousands. Each takes nine numbers: both ends,
 * the value at each end, and which slice it is.
 */
export class Rows {
  count = 0
  data: Float64Array = new Float64Array(9 * 64)
  static readonly stride = 9

  /** Make room for one more and return where it goes. */
  next(): number {
    const at = this.count++ * Rows.stride
    if (at === this.data.length) {
      const more = new Float64Array(at * 2)
      more.set(this.data)
      this.data = more
    }
    return at
  }
}

// Working memory for the face being sliced. Corners take position and value, then their height.
// Hits take position, value and order along the cut.
let corners = new Float64Array(4 * 32),
  heights = new Float64Array(32),
  hits = new Float64Array(5 * 32)

function load({ points }: Solid, { face, value }: { face: Face; value: Value }): number {
  let size = 0
  for (const loop of face.loops) size += loop.length
  if (size > heights.length) {
    corners = new Float64Array(4 * size)
    heights = new Float64Array(size)
    hits = new Float64Array(5 * size)
  }
  let at = 0
  for (let l = 0; l < face.loops.length; l++) {
    const loop = face.loops[l]!,
      normals = face.corners[l]!
    for (let i = 0; i < loop.length; i++) {
      const point = points[loop[i]!]!,
        normal = normals[i]!
      corners[at] = point[0]
      corners[at + 1] = point[1]
      corners[at + 2] = point[2]
      corners[at + 3] = value(pointed(normal) ? face.normal : normal)
      at += 4
    }
  }
  return size
}

/** Cut the loaded face where corner heights pass a level, as strokes between paired crossings. */
function slice(
  loops: Face["loops"],
  { level, along, row, rows }: { level: number; along: Point3; row: number; rows: Rows },
) {
  let n = 0,
    start = 0
  for (const { length } of loops) {
    let a = start + length - 1
    for (let b = start; b < start + length; b++) {
      const ha = heights[a]!,
        hb = heights[b]!
      if (ha > level !== hb > level) {
        const t = (level - ha) / (hb - ha)
        const p = a * 4,
          q = b * 4
        const x = corners[p]! + (corners[q]! - corners[p]!) * t,
          y = corners[p + 1]! + (corners[q + 1]! - corners[p + 1]!) * t,
          z = corners[p + 2]! + (corners[q + 2]! - corners[p + 2]!) * t,
          value = corners[p + 3]! + (corners[q + 3]! - corners[p + 3]!) * t
        const order = x * along[0] + y * along[1] + z * along[2]
        // A convex face has two hits. Insert each in order along the cut.
        let k = n++ * 5
        for (; k > 0 && hits[k - 1]! > order; k -= 5) hits.copyWithin(k, k - 5, k)
        hits[k] = x
        hits[k + 1] = y
        hits[k + 2] = z
        hits[k + 3] = value
        hits[k + 4] = order
      }
      a = b
    }
    start += length
  }
  for (let i = 0; i + 1 < n; i += 2) {
    const at = rows.next(),
      { data } = rows
    const a = i * 5,
      b = a + 5
    data[at] = hits[a]!
    data[at + 1] = hits[a + 1]!
    data[at + 2] = hits[a + 2]!
    data[at + 3] = hits[b]!
    data[at + 4] = hits[b + 1]!
    data[at + 5] = hits[b + 2]!
    data[at + 6] = hits[a + 3]!
    data[at + 7] = hits[b + 3]!
    data[at + 8] = row
  }
}

type Value = (normal: Point3) => number
type Slices = {
  /** Interpolated to the ends of every slice. */
  value: Value
  /** Where the slices go. */
  rows: Rows
}

/** Slice a face by evenly spaced planes. */
export function hatch(
  solid: Solid,
  face: Face,
  {
    across,
    pitch,
    offset = 0,
    value,
    rows,
  }: Slices & {
    across: Point3
    pitch: number
    /** Where row zero lies, along across. */ offset?: number
  },
): void {
  const along = cross(face.normal, across)
  if (Math.hypot(along[0], along[1], along[2]) < 1e-6) return
  // Most small faces fall between two planes. Look before loading the rest of the face.
  let low = Infinity,
    high = -Infinity
  for (const loop of face.loops)
    for (const index of loop) {
      const height = (dot(solid.points[index]!, across) - offset) / pitch
      if (height < low) low = height
      if (height > high) high = height
    }
  const first = Math.ceil(low)
  if (first >= high) return
  const size = load(solid, { face, value })
  for (let i = 0; i < size; i++)
    heights[i] =
      (corners[i * 4]! * across[0] +
        corners[i * 4 + 1]! * across[1] +
        corners[i * 4 + 2]! * across[2] -
        offset) /
      pitch
  for (let row = first; row < high; row++) slice(face.loops, { level: row, along, row, rows })
}

/** Slice a face by planes that turn about an axis, count of them for half a turn. */
export function fan(
  solid: Solid,
  face: Face,
  { axis, center, count, value, rows }: Slices & { axis: Point3; center: Point3; count: number },
): void {
  const [u, v] = span(axis)
  const size = load(solid, { face, value })
  for (let row = 0; row < count; row++) {
    const angle = (row / count) * Math.PI
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const normal: Point3 = [-s * u[0] + c * v[0], -s * u[1] + c * v[1], -s * u[2] + c * v[2]]
    const offset = dot(normal, center)
    // Most planes miss a small face. Skip them before building the slice.
    let above = false,
      below = false
    for (let i = 0; i < size; i++) {
      const height =
        corners[i * 4]! * normal[0] +
        corners[i * 4 + 1]! * normal[1] +
        corners[i * 4 + 2]! * normal[2] -
        offset
      heights[i] = height
      if (height > 0) above = true
      else below = true
    }
    if (!above || !below) continue
    const along = cross(face.normal, normal)
    if (Math.hypot(along[0], along[1], along[2]) < 1e-6) continue
    slice(face.loops, { level: 0, along, row, rows })
  }
}
