import type { Point3 } from "../geometry.ts"
import type { Solid } from "./solid.ts"
import { add, apart, bounds, cross, dot, minus, norm, times, unit, type Box3 } from "./vector.ts"

type Flat = { loops: Point3[][]; normal: Point3; box: Box3 }

function flats({ points, faces }: Solid): Flat[] {
  return faces
    .map(({ loops, normal }) => {
      const at = loops.map((loop) => loop.map((i) => points[i]!))
      return { loops: at, normal, box: bounds(at.flat()) }
    })
    .toSorted((a, b) => a.box[0][0] - b.box[0][0])
}

/** The lines where two solids pass through each other, ready to draw as wires. */
export function seam(one: Solid, other: Solid): Point3[][] {
  const wires: Point3[][] = []
  const list = flats(other)
  for (const a of flats(one))
    for (const b of list) {
      if (b.box[0][0] > a.box[1][0]) break
      if (apart([a.box, b.box])) continue
      const lean = cross(a.normal, b.normal)
      if (norm(lean) < 1e-6) continue
      const along = unit(lean)
      const da = dot(a.normal, a.loops[0]![0]!),
        db = dot(b.normal, b.loops[0]![0]!)
      const origin = times(
        add(times(cross(b.normal, lean), da), times(cross(lean, a.normal), db)),
        1 / dot(lean, lean),
      )
      /** Distances along the line at which it enters and leaves a face that contains it. */
      const passes = ({ loops, normal }: Flat) => {
        const across = cross(normal, along)
        const hits: number[] = []
        for (const loop of loops) {
          let prev = minus(loop.at(-1)!, origin),
            ha = dot(prev, across)
          for (const point of loop) {
            const curr = minus(point, origin),
              hb = dot(curr, across)
            if (ha > 0 !== hb > 0) {
              const sa = dot(prev, along),
                sb = dot(curr, along)
              hits.push(sa + ((sb - sa) * ha) / (ha - hb))
            }
            prev = curr
            ha = hb
          }
        }
        return hits.toSorted((p, q) => p - q)
      }
      const p = passes(a),
        q = passes(b)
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
