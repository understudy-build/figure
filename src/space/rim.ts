import { positive, turn, type Point, type Point3 } from "../geometry.ts"

/** How the edges around the top and bottom faces of an extrusion are finished. */
export type Rim = { readonly round: number } | { readonly bevel: number }

/** Arcs of a rounded rim take this many flat bands, each smooth against the next. */
const bands = 6

const cross2 = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]

/** The unit direction to the left of travel from one point to the next. */
function left([x, y]: Point, [u, v]: Point): Point {
  const length = Math.hypot(u - x, v - y)
  return [-(v - y) / length, (u - x) / length]
}

/**
 * Move every edge toward the material by distance. Loops wind with the material on their left,
 * so one rule moves an outline in and a hole out.
 */
function inset(loops: readonly (readonly Point[])[], distance: number): Point[][] {
  return loops.map((loop) =>
    loop.map((b, i) => {
      const a = loop.at(i - 1)!,
        c = loop[(i + 1) % loop.length]!
      const m = left(a, b),
        n = left(b, c)
      const bend = 1 + m[0] * n[0] + m[1] * n[1]
      if (bend < 1e-9) throw new RangeError("The rim does not fit the outline")
      return [b[0] + (distance * (m[0] + n[0])) / bend, b[1] + (distance * (m[1] + n[1])) / bend]
    }),
  )
}

/** An inset fits when no edge turns around and no two edges cross. */
function fits(
  before: readonly (readonly Point[])[],
  after: readonly (readonly Point[])[],
): boolean {
  const edges = after.flatMap((loop, l) =>
    loop.map((b, i) => {
      const a = loop.at(i - 1)!,
        p = before[l]!.at(i - 1)!,
        q = before[l]![i]!
      return { a, b, ok: (b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) > 0 }
    }),
  )
  if (!edges.every(({ ok }) => ok)) return false
  for (let i = 0; i < edges.length; i++)
    for (let k = i + 1; k < edges.length; k++) {
      const { a, b } = edges[i]!,
        { a: c, b: d } = edges[k]!
      const side = (p: Point, q: Point, r: Point) =>
        Math.sign(cross2([q[0] - p[0], q[1] - p[1]], [r[0] - p[0], r[1] - p[1]]))
      // Neighbors share a corner, so only a proper crossing counts.
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false
    }
  return true
}

/** The loops of an extrusion at each height, inset where the rim cuts into the corner. */
export function stack(
  loops: readonly (readonly Point[])[],
  { depth, rim }: { depth: number; rim: Rim | undefined },
): Point3[][][] {
  const lift = ([z, distance]: readonly [number, number]) =>
    inset(loops, distance).map((loop) => loop.map(([x, y]): Point3 => [x, y, z]))
  if (!rim) return [lift([0, 0]), lift([depth, 0])]
  const size = "round" in rim ? rim.round : rim.bevel
  positive(size, "round" in rim ? "round" : "bevel")
  if (2 * size > depth) throw new RangeError("The rim needs a depth of at least twice its size")
  if (!fits(loops, inset(loops, size))) throw new RangeError("The rim does not fit the outline")
  // Heights and insets from the bottom edge up to the side wall.
  const lower: [number, number][] =
    "round" in rim
      ? Array.from({ length: bands + 1 }, (_, i) => {
          const angle = (i / bands) * (turn / 4)
          return [size * (1 - Math.cos(angle)), size * (1 - Math.sin(angle))]
        })
      : [
          [0, size],
          [size, 0],
        ]
  const upper = lower.map(([z, distance]): [number, number] => [depth - z, distance]).toReversed()
  // A side wall of no height leaves the two middle levels in one place.
  const levels = 2 * size === depth ? [...lower, ...upper.slice(1)] : [...lower, ...upper]
  return levels.map(lift)
}
