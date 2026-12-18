import type { Point3 } from "../geometry.ts"
import type { Face, Solid } from "./solid.ts"
import { cross, dot, mix, span } from "./vector.ts"

export type Stroke = { a: Point3; b: Point3 }
/** A slice across a face. Value runs from one end to the other, and row counts the slices. */
export type Row = Stroke & { from: number; to: number; row: number }
type Corner = { at: Point3; value: number; height: number }

export const pointed = (normal: Point3) => dot(normal, normal) < 0.5

function corners(
  { points }: Solid,
  face: Face,
  value: (normal: Point3) => number,
): readonly (readonly Corner[])[] {
  return face.loops.map((loop, l) =>
    loop.map((index, i): Corner => {
      const normal = face.corners[l]![i]!
      return {
        at: points[index]!,
        value: value(pointed(normal) ? face.normal : normal),
        height: 0,
      }
    }),
  )
}

/** Cut a face where corner heights pass a level, as strokes between paired crossings. */
function slice(
  loops: readonly (readonly Corner[])[],
  {
    level,
    along,
    row,
    draw,
  }: { level: number; along: Point3; row: number; draw: (row: Row) => void },
) {
  const hits: { at: Point3; value: number; order: number }[] = []
  for (const loop of loops) {
    let a = loop.at(-1)!
    for (const b of loop) {
      if (a.height > level !== b.height > level) {
        const t = (level - a.height) / (b.height - a.height)
        const at = mix(a.at, b.at, t)
        hits.push({ at, value: a.value + (b.value - a.value) * t, order: dot(at, along) })
      }
      a = b
    }
  }
  hits.sort((p, q) => p.order - q.order)
  for (let i = 0; i + 1 < hits.length; i += 2) {
    const a = hits[i]!,
      b = hits[i + 1]!
    draw({ a: a.at, b: b.at, from: a.value, to: b.value, row })
  }
}

type Draw = { value: (normal: Point3) => number; draw: (row: Row) => void }

/** Slice a face by evenly spaced planes. Value is interpolated to the ends of every slice. */
export function hatch(
  solid: Solid,
  face: Face,
  {
    across,
    pitch,
    offset = 0,
    value,
    draw,
  }: Draw & {
    across: Point3
    pitch: number
    /** Where row zero lies, along across. */ offset?: number
  },
) {
  const along = cross(face.normal, across)
  if (Math.hypot(...along) < 1e-6) return
  const loops = corners(solid, face, value)
  let low = Infinity,
    high = -Infinity
  for (const loop of loops)
    for (const corner of loop) {
      const height = (dot(corner.at, across) - offset) / pitch
      corner.height = height
      low = Math.min(low, height)
      high = Math.max(high, height)
    }
  for (let row = Math.ceil(low); row < high; row++) slice(loops, { level: row, along, row, draw })
}

/** Slice a face by planes that turn about an axis, count of them for half a turn. */
export function fan(
  solid: Solid,
  face: Face,
  { axis, center, count, value, draw }: Draw & { axis: Point3; center: Point3; count: number },
) {
  const [u, v] = span(axis)
  const loops = corners(solid, face, value)
  const all = loops.flat()
  const flat = all.map(({ at }) => {
    const x = at[0] - center[0],
      y = at[1] - center[1],
      z = at[2] - center[2]
    return [x * u[0] + y * u[1] + z * u[2], x * v[0] + y * v[1] + z * v[2]] as const
  })
  for (let row = 0; row < count; row++) {
    const angle = (row / count) * Math.PI
    const c = Math.cos(angle),
      s = Math.sin(angle)
    // Most planes miss a small face. Skip them before building the slice.
    let above = false,
      below = false
    for (const [x, y] of flat) {
      if (-s * x + c * y > 0) above = true
      else below = true
    }
    if (!above || !below) continue
    const normal: Point3 = [-s * u[0] + c * v[0], -s * u[1] + c * v[1], -s * u[2] + c * v[2]]
    const along = cross(face.normal, normal)
    if (Math.hypot(...along) < 1e-6) continue
    const offset = dot(normal, center)
    for (const corner of all) corner.height = dot(corner.at, normal) - offset
    slice(loops, { level: 0, along, row, draw })
  }
}
