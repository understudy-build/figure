import type { Point3 } from "../geometry.ts"
import type { Solid } from "./solid.ts"
import { add, cross, dot, minus, times, unit } from "./vector.ts"

type Flat = { loops: Point3[][]; normal: Point3; low: Point3; high: Point3 }

function flats({ points, faces }: Solid): Flat[] {
  return faces
    .map(({ loops, normal }) => {
      const at = loops.map((loop) => loop.map((i) => points[i]!))
      const all = at.flat()
      const reach = (pick: (...values: number[]) => number): Point3 => [
        pick(...all.map(([x]) => x)),
        pick(...all.map(([, y]) => y)),
        pick(...all.map(([, , z]) => z)),
      ]
      return { loops: at, normal, low: reach(Math.min), high: reach(Math.max) }
    })
    .toSorted((a, b) => a.low[0] - b.low[0])
}

/** Distances along a line at which it enters and leaves a face that contains it. */
function passes({ loops, normal }: Flat, { origin, along }: { origin: Point3; along: Point3 }) {
  const across = cross(normal, along)
  const hits: number[] = []
  for (const loop of loops) {
    let a = loop.at(-1)!
    for (const b of loop) {
      const ha = dot(minus(a, origin), across),
        hb = dot(minus(b, origin), across)
      if (ha > 0 !== hb > 0) {
        const sa = dot(minus(a, origin), along),
          sb = dot(minus(b, origin), along)
        hits.push(sa + ((sb - sa) * ha) / (ha - hb))
      }
      a = b
    }
  }
  return hits.toSorted((p, q) => p - q)
}

/** The lines where two solids pass through each other, ready to draw as wires. */
export function seam(one: Solid, other: Solid): Point3[][] {
  const wires: Point3[][] = []
  const list = flats(other)
  for (const a of flats(one))
    for (const b of list) {
      if (b.low[0] > a.high[0]) break
      if (a.low.some((v, i) => v > b.high[i]! || b.low[i]! > a.high[i]!)) continue
      const lean = cross(a.normal, b.normal)
      if (Math.hypot(...lean) < 1e-6) continue
      const along = unit(lean)
      const da = dot(a.normal, a.loops[0]![0]!),
        db = dot(b.normal, b.loops[0]![0]!)
      const origin = times(
        add(times(cross(b.normal, lean), da), times(cross(lean, a.normal), db)),
        1 / dot(lean, lean),
      )
      const p = passes(a, { origin, along }),
        q = passes(b, { origin, along })
      for (let i = 0; i + 1 < p.length; i += 2)
        for (let k = 0; k + 1 < q.length; k += 2) {
          const from = Math.max(p[i]!, q[k]!),
            to = Math.min(p[i + 1]!, q[k + 1]!)
          if (to > from)
            wires.push([add(origin, times(along, from)), add(origin, times(along, to))])
        }
    }
  return wires
}
