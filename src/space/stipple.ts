import type { Point3 } from "../geometry.ts"
import { pointed } from "./hatch.ts"
import type { Face, Solid } from "./solid.ts"
import { add, cross, dot, minus, times, unit } from "./vector.ts"

/** A well mixed fraction from whole numbers, the same on every frame. */
function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export type Dot = {
  at: Point3
  value: number
  /** Dots with a lower rank show first as the tone darkens. */
  rank: number
}

/**
 * Scatter dots over a face, one in each square of a grid laid from the face's first corner. The
 * grid moves with the face, so dots stay where they are on the surface while the camera turns.
 */
export function stipple(
  { points }: Solid,
  face: Face,
  {
    spacing,
    seed,
    value,
    draw,
  }: { spacing: number; seed: number; value: (normal: Point3) => number; draw: (dot: Dot) => void },
) {
  const loops = face.loops.map((loop) => loop.map((index) => points[index]!))
  const origin = loops[0]![0]!
  const u = unit(minus(loops[0]![1]!, origin)),
    v = cross(face.normal, u)
  const flat = loops.map((loop) =>
    loop.map((p): [number, number] => {
      const d = minus(p, origin)
      return [dot(d, u) / spacing, dot(d, v) / spacing]
    }),
  )
  const normals = face.loops.flatMap((loop, l) =>
    loop.map((_, i) => {
      const normal = face.corners[l]![i]!
      return pointed(normal) ? face.normal : normal
    }),
  )
  const corners = flat.flat()
  const even = face.curved ? undefined : value(face.normal)
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const [x, y] of corners) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  // Weigh corner normals by nearness, which keeps shading smooth across a curved face.
  function blend(x: number, y: number): Point3 {
    let normal: Point3 = [0, 0, 0]
    corners.forEach(([cx, cy], k) => {
      normal = add(normal, times(normals[k]!, 1 / ((cx - x) ** 2 + (cy - y) ** 2 + 1e-9)))
    })
    return Math.hypot(...normal) > 1e-9 ? unit(normal) : face.normal
  }
  for (let j = Math.floor(top); j < bottom; j++)
    for (let i = Math.floor(left); i < right; i++) {
      const x = i + 0.1 + 0.8 * hash(i, j, seed),
        y = j + 0.1 + 0.8 * hash(j, i, seed + 1)
      let inside = false
      for (const loop of flat) {
        let [px, py] = loop.at(-1)!
        for (const [qx, qy] of loop) {
          if (qy > y !== py > y && x < px + ((y - py) * (qx - px)) / (qy - py)) inside = !inside
          px = qx
          py = qy
        }
      }
      if (!inside) continue
      draw({
        at: add(origin, add(times(u, x * spacing), times(v, y * spacing))),
        value: even ?? value(blend(x, y)),
        rank: hash(i + 7919, j, seed + 2),
      })
    }
}
