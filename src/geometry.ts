export type Point = readonly [x: number, y: number]
export type Point3 = readonly [x: number, y: number, z: number]
export const turn: number = 2 * Math.PI

/** Radians, clockwise in SVG coordinates. Aspect scales the vertical radius. */
export function polar(
  [x, y]: Point,
  { angle, radius, aspect = 1 }: { angle: number; radius: number; aspect?: number },
): Point {
  return [x + radius * Math.cos(angle), y + radius * aspect * Math.sin(angle)]
}

/** Return a reusable parallel projection. The three vectors are the screen axes of the model. */
export function projection({
  origin: [ox, oy] = [0, 0],
  x = [Math.sqrt(3) / 2, -0.5],
  y = [Math.sqrt(3) / 2, 0.5],
  z = [0, -1],
}: {
  origin?: Point
  x?: Point
  y?: Point
  z?: Point
} = {}): (point: Point3) => Point {
  return ([a, b, c]) => [ox + a * x[0] + b * y[0] + c * z[0], oy + a * x[1] + b * y[1] + c * z[1]]
}

export function coordinates(point: Point): string {
  if (!point.every(Number.isFinite)) throw new RangeError("Expected finite coordinates")
  return point.join(" ")
}

export function positive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0)
    throw new RangeError(name + " must be finite and positive")
}
