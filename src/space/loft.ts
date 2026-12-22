import type { Point3 } from "../geometry.ts"
import { area, mesh, type Polygon, type Solid } from "./solid.ts"
import { bounds, dot, minus, norm } from "./vector.ts"

/** Whether every point of a loop lies within tolerance of its mean plane. */
function isFlat(loop: readonly Point3[], tolerance: number): boolean {
  const normal = area([...loop.keys()], { points: loop })
  const length = norm(normal)
  if (!length) return false
  const [low, high] = bounds(loop)
  const limit = tolerance * norm(minus(high, low)) * length
  return loop.every((p) => Math.abs(dot(minus(p, loop[0]!), normal)) < limit)
}

/** A four-sided patch, split along its shorter diagonal when its corners do not share a plane. */
function patch(quad: readonly [Point3, Point3, Point3, Point3]): Polygon[] {
  if (isFlat(quad, 1e-7)) return [{ loops: [quad] }]
  const [a, b, c, d] = quad
  return norm(minus(c, a)) <= norm(minus(d, b))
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
      if (!isFlat(end, 1e-6))
        throw new RangeError("The first and last sections of a closed loft must be flat")
      polygons.push({ loops: [end] })
    }
  return mesh(polygons)
}
