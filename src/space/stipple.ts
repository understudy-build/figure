import type { Point3 } from "../geometry.ts"
import { bounds, flatten, surrounds } from "./cover.ts"
import { pointed } from "./hatch.ts"
import type { Face, Solid } from "./solid.ts"
import { cross, dot, minus, unit } from "./vector.ts"

/** A well mixed fraction from whole numbers, the same on every frame. */
function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** A dot on a surface. Those with a lower rank show first as the tone darkens. */
export type Dot = readonly [at: Point3, tone: number, rank: number]

/**
 * Scatter dots over a face, one in each square of a grid laid from the face's first corner. The
 * grid moves with the face, so dots stay where they are on the surface while the camera turns.
 */
export function stipple(
  { points }: Solid,
  face: Face,
  { pitch, seed, value }: { pitch: number; seed: number; value: (normal: Point3) => number },
): Dot[] {
  const dots: Dot[] = []
  const origin = points[face.loops[0]![0]!]!
  const u = unit(minus(points[face.loops[0]![1]!]!, origin)),
    v = cross(face.normal, u)
  const flat = flatten(
    face.loops.map((loop) =>
      loop.map((index) => {
        const d = minus(points[index]!, origin)
        return [dot(d, u) / pitch, dot(d, v) / pitch, 0]
      }),
    ),
  )
  const { x0, y0, x1, y1 } = bounds(flat)
  const normals = face.curved
    ? face.corners.flat().map((normal) => (pointed(normal) ? face.normal : normal))
    : []
  // Weigh corner normals by nearness, which keeps shading smooth across a curved face.
  const blend = (x: number, y: number): number => {
    let nx = 0,
      ny = 0,
      nz = 0
    for (let k = 0; k < normals.length; k++) {
      const normal = normals[k]!
      const weight =
        1 / ((flat.corners[k * 3]! - x) ** 2 + (flat.corners[k * 3 + 1]! - y) ** 2 + 1e-9)
      nx += normal[0] * weight
      ny += normal[1] * weight
      nz += normal[2] * weight
    }
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
    return value(length > 1e-9 ? [nx / length, ny / length, nz / length] : face.normal)
  }
  const even = value(face.normal)
  for (let j = Math.floor(y0); j < y1; j++)
    for (let i = Math.floor(x0); i < x1; i++) {
      const x = i + 0.1 + 0.8 * hash(i, j, seed),
        y = j + 0.1 + 0.8 * hash(j, i, seed + 1)
      if (!surrounds([x, y], flat)) continue
      dots.push([
        [
          origin[0] + (u[0] * x + v[0] * y) * pitch,
          origin[1] + (u[1] * x + v[1] * y) * pitch,
          origin[2] + (u[2] * x + v[2] * y) * pitch,
        ],
        face.curved ? blend(x, y) : even,
        hash(i + 7919, j, seed + 2),
      ])
    }
  return dots
}
