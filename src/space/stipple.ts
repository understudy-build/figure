import type { Point3 } from "../geometry.ts"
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

/**
 * Dots on a surface, kept flat because a frame has thousands. Each takes five numbers: position,
 * value and rank. Dots with a lower rank show first as the tone darkens.
 */
export class Dots {
  count = 0
  data: Float64Array = new Float64Array(5 * 256)
  static readonly stride = 5

  /** Make room for one more and return where it goes. */
  next(): number {
    const at = this.count++ * Dots.stride
    if (at === this.data.length) {
      const more = new Float64Array(at * 2)
      more.set(this.data)
      this.data = more
    }
    return at
  }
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
    dots,
  }: { spacing: number; seed: number; value: (normal: Point3) => number; dots: Dots },
): void {
  const origin = points[face.loops[0]![0]!]!
  const u = unit(minus(points[face.loops[0]![1]!]!, origin)),
    v = cross(face.normal, u)
  const xs: number[] = [],
    ys: number[] = [],
    ends: number[] = []
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const loop of face.loops) {
    for (const index of loop) {
      const d = minus(points[index]!, origin)
      const x = dot(d, u) / spacing,
        y = dot(d, v) / spacing
      xs.push(x)
      ys.push(y)
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
    ends.push(xs.length)
  }
  const normals = face.corners.flat().map((normal) => (pointed(normal) ? face.normal : normal))
  // Weigh corner normals by nearness, which keeps shading smooth across a curved face.
  const blend = (x: number, y: number): number => {
    let nx = 0,
      ny = 0,
      nz = 0
    for (let k = 0; k < xs.length; k++) {
      const normal = normals[k]!
      const weight = 1 / ((xs[k]! - x) ** 2 + (ys[k]! - y) ** 2 + 1e-9)
      nx += normal[0] * weight
      ny += normal[1] * weight
      nz += normal[2] * weight
    }
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
    return value(length > 1e-9 ? [nx / length, ny / length, nz / length] : face.normal)
  }
  const even = value(face.normal)
  for (let j = Math.floor(top); j < bottom; j++)
    for (let i = Math.floor(left); i < right; i++) {
      const x = i + 0.1 + 0.8 * hash(i, j, seed),
        y = j + 0.1 + 0.8 * hash(j, i, seed + 1)
      let inside = false,
        k = 0
      for (const end of ends) {
        let px = xs[end - 1]!,
          py = ys[end - 1]!
        for (; k < end; k++) {
          const qx = xs[k]!,
            qy = ys[k]!
          if (qy > y !== py > y && x < px + ((y - py) * (qx - px)) / (qy - py)) inside = !inside
          px = qx
          py = qy
        }
      }
      if (!inside) continue
      const at = dots.next(),
        { data } = dots
      data[at] = origin[0] + (u[0] * x + v[0] * y) * spacing
      data[at + 1] = origin[1] + (u[1] * x + v[1] * y) * spacing
      data[at + 2] = origin[2] + (u[2] * x + v[2] * y) * spacing
      data[at + 3] = face.curved ? blend(x, y) : even
      data[at + 4] = hash(i + 7919, j, seed + 2)
    }
}
