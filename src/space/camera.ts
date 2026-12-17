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
