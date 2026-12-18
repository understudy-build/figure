export { camera, type Camera } from "./space/camera.ts"
export {
  mesh,
  extrude,
  lathe,
  box,
  sphere,
  sheet,
  cut,
  pose,
  place,
  type Solid,
  type Polygon,
  type Plane,
  type Pose,
} from "./space/solid.ts"
export { seam } from "./space/seam.ts"
export { sweep, tube } from "./space/sweep.ts"
export { loft } from "./space/loft.ts"
export type { Rim } from "./space/rim.ts"
export { join, carve, overlap } from "./space/combine.ts"
export { view, type View, type Part, type Body, type Wire, type Hatch } from "./space/view.ts"
export { surface, type Surface } from "./space/surface.ts"
export type { Point, Point3 } from "./geometry.ts"
export { camera as lens } from "./space/camera.ts"
export { extrude as press } from "./space/solid.ts"
