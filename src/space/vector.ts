import type { Point3 } from "../geometry.ts"

export const add = (a: Point3, b: Point3): Point3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const times = (a: Point3, k: number): Point3 => [a[0] * k, a[1] * k, a[2] * k]
export const minus = (a: Point3, b: Point3): Point3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dot = (a: Point3, b: Point3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Point3, b: Point3): Point3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const mix = (a: Point3, b: Point3, t: number): Point3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

export const norm = (v: Point3): number => Math.sqrt(dot(v, v))

export function unit(v: Point3): Point3 {
  const length = Math.hypot(v[0], v[1], v[2])
  if (!Number.isFinite(length) || length === 0)
    throw new RangeError("Expected a finite direction with a length")
  return times(v, 1 / length)
}

/** Two directions that span the plane facing n. */
export function span(n: Point3): [Point3, Point3] {
  const u = unit(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], n))
  return [u, cross(n, u)]
}

/** An axis-aligned 3D bounding box as [low, high] corners. */
export type Box3 = readonly [low: Point3, high: Point3]

/** The axis-aligned box enclosing points. */
export function bounds(points: readonly Point3[]): Box3 {
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const p of points)
    for (let i = 0; i < 3; i++) {
      low[i] = Math.min(low[i]!, p[i]!)
      high[i] = Math.max(high[i]!, p[i]!)
    }
  return [low, high]
}

/** Whether two 3D boxes are separated by more than margin on any axis. */
export function apart([a, b]: readonly [Box3, Box3], margin = 0): boolean {
  for (let i = 0; i < 3; i++)
    if (a[0][i]! > b[1][i]! + margin || b[0][i]! > a[1][i]! + margin) return true
  return false
}
