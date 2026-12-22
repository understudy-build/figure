import { positive, type Point, type Point3 } from "../geometry.ts"
import { add, cross, dot, minus, times, unit } from "./vector.ts"

export type Camera = {
  /** Screen position of a point in space. */
  readonly project: (point: Point3) => Point
  /**
   * Screen position and nearness. Planes stay flat and lines stay straight in these coordinates,
   * with or without perspective, so one visibility test serves every lens.
   */
  readonly see: (point: Point3) => Point3
  /** The vector from a point toward the eye. Only its direction has meaning. */
  readonly toEye: (point: Point3) => Point3
  /** Signed distance in front of the closest plane that can be drawn. */
  readonly clearance: (point: Point3) => number
  /** Infinite without perspective. */
  readonly distance: number
  /** Where the target lands on the drawing. */
  readonly origin: Point
  readonly target: Point3
  readonly zoom: number
  readonly right: Point3
  readonly up: Point3
  readonly out: Point3
}

/**
 * Look at target from azimuth and elevation, in radians. The default is isometric. A distance
 * brings the eye that close and adds perspective.
 */
export function camera({
  origin = [0, 0],
  target = [0, 0, 0],
  azimuth = Math.PI / 4,
  elevation = Math.asin(1 / Math.sqrt(3)),
  roll = 0,
  zoom = 1,
  distance = Infinity,
}: {
  /** Where the target lands on the drawing. */
  origin?: Point
  target?: Point3
  azimuth?: number
  elevation?: number
  roll?: number
  zoom?: number
  distance?: number
} = {}): Camera {
  positive(zoom, "zoom")
  if (!(distance > 0)) throw new RangeError("distance must be positive")
  if (![...origin, ...target, azimuth, elevation, roll].every(Number.isFinite))
    throw new RangeError("Expected a finite camera")
  const ca = Math.cos(azimuth),
    sa = Math.sin(azimuth),
    ce = Math.cos(elevation),
    se = Math.sin(elevation)
  const out: Point3 = [ce * ca, ce * sa, se]
  const level: Point3 = [-sa, ca, 0]
  const upright: Point3 = [-se * ca, -se * sa, ce]
  const right = add(times(level, Math.cos(roll)), times(upright, Math.sin(roll)))
  const up = cross(out, right)
  const lens = distance < Infinity
  const eye = lens ? add(target, times(out, distance)) : target
  const see = (point: Point3): Point3 => {
    const p = minus(point, target)
    const depth = dot(p, out)
    const near = lens ? distance / (distance - depth) : 1
    return [
      origin[0] + dot(p, right) * zoom * near,
      origin[1] - dot(p, up) * zoom * near,
      lens ? near : depth,
    ]
  }
  return {
    see,
    project: (point) => {
      const [x, y] = see(point)
      return [x, y]
    },
    toEye: (point) => (lens ? minus(eye, point) : out),
    clearance: (point) => (lens ? distance * 0.98 - dot(minus(point, target), out) : 1),
    distance,
    origin,
    target,
    zoom,
    right,
    up,
    out,
  }
}

/** Look down a ray of sunlight. What this camera cannot see is in shadow. */
export function sun(light: Point3): Camera {
  const [x, y, z] = unit(light)
  return camera({ azimuth: Math.atan2(y, x), elevation: Math.asin(Math.max(-1, Math.min(1, z))) })
}

/**
 * A camera as plain numbers. It moves points between flat arrays, so the thousands in a frame are
 * neither allocated nor passed one by one.
 */
export class Lens {
  /** Without perspective every point is in front. */
  readonly deep: boolean
  readonly distance: number
  readonly #x: number
  readonly #y: number
  readonly #zoom: number
  readonly #target: Point3
  readonly #right: Point3
  readonly #up: Point3
  readonly #out: Point3
  readonly #eye: Point3

  constructor({ distance, origin, target, zoom, right, up, out }: Camera) {
    this.distance = distance
    this.deep = distance < Infinity
    this.#x = origin[0]
    this.#y = origin[1]
    this.#zoom = zoom
    this.#target = target
    this.#right = right
    this.#up = up
    this.#out = out
    this.#eye = this.deep ? add(target, times(out, distance)) : target
  }

  /** Read count points from one array and write their screen positions and nearness to another. */
  see(
    from: Float64Array,
    { at = 0, to, count = 1 }: { at?: number; to: Float64Array; count?: number },
  ): void {
    const { distance, deep } = this
    const ox = this.#x,
      oy = this.#y,
      zoom = this.#zoom
    const [tx, ty, tz] = this.#target,
      [rx, ry, rz] = this.#right,
      [ux, uy, uz] = this.#up,
      [wx, wy, wz] = this.#out
    for (let i = 0; i < count * 3; i += 3) {
      const x = from[at + i]! - tx,
        y = from[at + i + 1]! - ty,
        z = from[at + i + 2]! - tz
      const depth = x * wx + y * wy + z * wz
      const near = deep ? distance / (distance - depth) : 1
      to[i] = ox + (x * rx + y * ry + z * rz) * zoom * near
      to[i + 1] = oy - (x * ux + y * uy + z * uz) * zoom * near
      to[i + 2] = deep ? near : depth
    }
  }

  /** How far the point at an index is in front of the closest plane that can be drawn. */
  clearance(from: Float64Array, at: number): number {
    if (!this.deep) return 1
    const t = this.#target,
      w = this.#out
    return (
      this.distance * 0.98 -
      ((from[at]! - t[0]) * w[0] + (from[at + 1]! - t[1]) * w[1] + (from[at + 2]! - t[2]) * w[2])
    )
  }

  /** Whether a normal at one index faces the eye from a point at another. Positive when it does. */
  facing(normals: Float64Array, n: number, points: Float64Array, p: number): number {
    const x = normals[n]!,
      y = normals[n + 1]!,
      z = normals[n + 2]!
    if (!this.deep) return x * this.#out[0] + y * this.#out[1] + z * this.#out[2]
    const e = this.#eye
    return x * (e[0] - points[p]!) + y * (e[1] - points[p + 1]!) + z * (e[2] - points[p + 2]!)
  }
}
