import { turn, type Point, type Point3 } from "@understudy-build/figure/react"

export const axes = ["X", "Y", "Z"] as const
export type Axis = (typeof axes)[number]
export type Constraint = Axis | "Free"
export type Tool = "Rotate" | "Move"

// Compose turns as unit quaternions to avoid gimbal lock.
type Rotation = readonly [real: number, x: number, y: number, z: number]
export type Pose = { rotation: Rotation; center: Point }

function compose([a, b, c, d]: Rotation, [e, f, g, h]: Rotation): Rotation {
  const w = a * e - b * f - c * g - d * h
  const x = a * f + b * e + c * h - d * g
  const y = a * g - b * h + c * e + d * f
  const z = a * h + b * g - c * f + d * e
  const length = Math.hypot(w, x, y, z)
  return [w / length, x / length, y / length, z / length]
}

function around([x, y, z]: Point3, radians: number): Rotation {
  const scale = Math.sin(radians / 2) / Math.hypot(x, y, z)
  return [Math.cos(radians / 2), x * scale, y * scale, z * scale]
}

const unit: Record<Axis, Point3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }
export const home: Pose = {
  center: [400, 240],
  rotation: compose(around(unit.X, 0.46), around(unit.Y, -0.63)),
}

// The first two coordinates project to SVG. Positive depth faces the viewer.
export function basis([w, x, y, z]: Rotation): Record<Axis, Point3> {
  return {
    X: [1 - 2 * (y * y + z * z), -2 * (x * y + w * z), 2 * (x * z - w * y)],
    Y: [2 * (x * y - w * z), 2 * (x * x + z * z) - 1, 2 * (y * z + w * x)],
    Z: [2 * (x * z + w * y), -2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  }
}

export function spin(pose: Pose, { axis, radians }: { axis: Axis; radians: number }): Pose {
  return { ...pose, rotation: compose(pose.rotation, around(unit[axis], radians)) }
}

const limit = (v: number, edge: number) => (v === 0 ? 1 : edge / v)

function slide(pose: Pose, { axis, delta }: { axis: Constraint; delta: Point }): Pose {
  const [x, y] = pose.center
  const [mx, my] = delta
  if (axis === "Free")
    return {
      ...pose,
      center: [Math.max(172, Math.min(628, x + mx)), Math.max(172, Math.min(308, y + my))],
    }
  const [u, v] = basis(pose.rotation)[axis]
  const squared = u * u + v * v
  if (squared < 1e-8) return pose
  const distance = (mx * u + my * v) / squared
  const dx = distance * u,
    dy = distance * v
  // Clip the whole vector at the first edge, keeping a locked move on its line.
  const fraction = Math.min(
    1,
    limit(dx, (dx < 0 ? 172 : 628) - x),
    limit(dy, (dy < 0 ? 172 : 308) - y),
  )
  return { ...pose, center: [x + dx * fraction, y + dy * fraction] }
}

export function drag(
  pose: Pose,
  { axis, tool, delta }: { axis: Constraint; tool: Tool; delta: Point },
): Pose {
  if (tool === "Move") return slide(pose, { axis, delta })
  const [dx, dy] = delta
  const distance = Math.hypot(dx, dy)
  if (!distance) return pose
  const rate = turn / 640
  if (axis !== "Free") return spin(pose, { axis, radians: (dx - dy) * rate })
  // Free turns follow the screen, locked turns follow the cube.
  return { ...pose, rotation: compose(around([dy, dx, 0], distance * rate), pose.rotation) }
}
