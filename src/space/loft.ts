import type { Point3 } from "../geometry.ts"
import { mesh, type Polygon, type Solid } from "./solid.ts"
import { add, cross, dot, minus, unit } from "./vector.ts"

/** The direction a loop faces, with its length set by the area it encloses. */
function facing(loop: readonly Point3[]): Point3 {
  let sum: Point3 = [0, 0, 0]
  loop.forEach((b, i) => (sum = add(sum, cross(loop.at(i - 1)!, b))))
  return sum
}

const size = (points: readonly Point3[]) =>
  Math.hypot(
    ...[0, 1, 2].map(
      (i) => Math.max(...points.map((p) => p[i]!)) - Math.min(...points.map((p) => p[i]!)),
    ),
  )

/** A four-sided patch, split along its shorter diagonal when its corners do not share a plane. */
function patch([a, b, c, d]: readonly [Point3, Point3, Point3, Point3]): Polygon[] {
  const quad = [a, b, c, d]
  const normal = facing(quad)
  const length = Math.hypot(...normal)
  const flat =
    length > 0 && quad.every((p) => Math.abs(dot(minus(p, a), normal)) / length < 1e-7 * size(quad))
  if (flat) return [{ loops: [quad] }]
  return Math.hypot(...minus(c, a)) <= Math.hypot(...minus(d, b))
    ? [{ loops: [[a, b, c]] }, { loops: [[a, c, d]] }]
    : [{ loops: [[a, b, d]] }, { loops: [[b, c, d]] }]
}

/**
 * Blend through sections with the same number of points, joining point i of each to point i of
 * the next. Each section is a closed loop and the ends are capped, or with open, a line, which
 * makes a surface with no thickness, such as a thin blade.
 */
export function loft(
  sections: readonly (readonly Point3[])[],
  { open = false }: { open?: boolean } = {},
): Solid {
  if (sections.length < 2) throw new RangeError("A loft needs at least two sections")
  const count = sections[0]!.length
  if (count < (open ? 2 : 3))
    throw new RangeError(`Each section needs at least ${open ? 2 : 3} points`)
  if (sections.some((section) => section.length !== count))
    throw new RangeError("Every section needs the same number of points")
  const polygons: Polygon[] = []
  for (let s = 1; s < sections.length; s++) {
    const a = sections[s - 1]!,
      b = sections[s]!
    for (let k = 0; k < (open ? count - 1 : count); k++) {
      const n = (k + 1) % count
      polygons.push(...patch([a[k]!, a[n]!, b[n]!, b[k]!]))
    }
  }
  if (!open)
    // The first end runs against the bands beside it, so it turns the other way.
    for (const end of [sections[0]!.toReversed(), sections.at(-1)!]) {
      const normal = facing(end)
      const length = Math.hypot(...normal)
      if (
        length === 0 ||
        end.some((p) => Math.abs(dot(minus(p, end[0]!), unit(normal))) > 1e-6 * size(end))
      )
        throw new RangeError("The first and last sections of a closed loft must be flat")
      polygons.push({ loops: [end] })
    }
  return mesh(polygons)
}
