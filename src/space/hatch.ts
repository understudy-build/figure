import type { Point3 } from "../geometry.ts"
import type { Face, Solid } from "./solid.ts"
import { cross, dot, mix, norm } from "./vector.ts"

export const pointed = (normal: Point3): boolean => dot(normal, normal) < 0.5

/** A slice across a face, with the value at each end and which slice it is. */
export type Row = { a: Point3; b: Point3; from: number; to: number; row: number }

export type Value = (normal: Point3) => number

type Slices = {
  /** Planes are square to this. */
  across: Point3
  pitch: number
  /** Where row zero lies, along across. */
  offset?: number
  /** Interpolated to the ends of every slice. */
  value: Value
}

// Working memory: how far each corner of the face being sliced lies along across, in rows, and where
// one slice meets its outline.
const heights: number[] = [],
  hits: { at: Point3; value: number; order: number }[] = []

/** Slice a face by evenly spaced planes, or by the plane of row zero alone and number it only. */
export function hatch(
  { points }: Solid,
  face: Face,
  { across, pitch, offset = 0, value, only }: Slices & { only?: number },
): Row[] {
  const rows: Row[] = []
  const along = cross(face.normal, across)
  if (norm(along) < 1e-6) return rows
  let low = Infinity,
    high = -Infinity,
    size = 0
  for (const loop of face.loops)
    for (const index of loop) {
      const height = (dot(points[index]!, across) - offset) / pitch
      if (height < low) low = height
      if (height > high) high = height
      heights[size++] = height
    }
  const shade = (loop: number, corner: number) => {
    const normal = face.corners[loop]![corner]!
    return value(pointed(normal) ? face.normal : normal)
  }
  const one = only !== undefined
  for (let row = one ? (low > 0 ? high : 0) : Math.ceil(low); row < high; row++) {
    let start = 0,
      count = 0
    for (let l = 0; l < face.loops.length; l++) {
      const loop = face.loops[l]!
      let a = loop.length - 1
      for (let b = 0; b < loop.length; b++) {
        const ha = heights[start + a]!,
          hb = heights[start + b]!
        if (ha > row !== hb > row) {
          const t = (row - ha) / (hb - ha)
          const at = mix(points[loop[a]!]!, points[loop[b]!]!, t),
            from = shade(l, a)
          const hit = { at, value: from + (shade(l, b) - from) * t, order: dot(at, along) }
          // A convex face has two hits. Insert each in order along the cut.
          let k = count++
          for (; k > 0 && hits[k - 1]!.order > hit.order; k--) hits[k] = hits[k - 1]!
          hits[k] = hit
        }
        a = b
      }
      start += loop.length
    }
    for (let i = 0; i + 1 < count; i += 2) {
      const p = hits[i]!,
        q = hits[i + 1]!
      rows.push({ a: p.at, b: q.at, from: p.value, to: q.value, row: only ?? row })
    }
    if (one) break
  }
  return rows
}
