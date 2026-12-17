import type { Point3 } from "../geometry.ts"
import { dot, mix } from "./vector.ts"

export type Loop = readonly Point3[]
export type Split = { below: Loop[]; above: Loop[] }

type Crossing = { at: Point3; order: number; rising: boolean }
type Chain = { points: Point3[]; from: Crossing; to: Crossing }

/**
 * Divide a planar face, holes included, where height changes sign. The line of the cut enters and
 * leaves material alternately, so sorted crossings pair up into the new edges.
 */
export function split(
  loops: readonly Loop[],
  { height, along }: { height: (point: Point3) => number; along: Point3 },
): Split {
  const below: Loop[] = [],
    above: Loop[] = []
  const chains: { above: Chain[]; below: Chain[] } = { above: [], below: [] }
  const crossings: Crossing[] = []
  for (const loop of loops) {
    const heights = loop.map(height)
    const first = heights.findIndex((h, i) => h > 0 !== heights.at(i - 1)! > 0)
    if (first === -1) {
      if (heights[0]! > 0) above.push(loop)
      else below.push(loop)
      continue
    }
    const n = loop.length
    const hits: Crossing[] = []
    const runs: Point3[][] = []
    for (let k = 0; k < n; k++) {
      const i = (first + k) % n
      const before = (i + n - 1) % n
      const h = heights[i]!,
        h0 = heights[before]!
      if (h > 0 !== h0 > 0) {
        const at = mix(loop[before]!, loop[i]!, h0 / (h0 - h))
        hits.push({ at, order: dot(at, along), rising: h > 0 })
        runs.push([])
      }
      runs.at(-1)!.push(loop[i]!)
    }
    crossings.push(...hits)
    hits.forEach((from, i) => {
      const to = hits[(i + 1) % hits.length]!
      chains[from.rising ? "above" : "below"].push({ points: runs[i]!, from, to })
    })
  }
  crossings.sort((a, b) => a.order - b.order)
  const partner = new Map<Crossing, Crossing>()
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const a = crossings[i]!,
      b = crossings[i + 1]!
    partner.set(a, b).set(b, a)
  }
  const close = (open: Chain[]): Loop[] => {
    const starts = new Map(open.map((chain) => [chain.from, chain]))
    const closed: Loop[] = []
    for (const seed of open) {
      if (!starts.delete(seed.from)) continue
      const points: Point3[] = []
      let chain = seed
      for (;;) {
        points.push(chain.from.at, ...chain.points, chain.to.at)
        const next = starts.get(partner.get(chain.to)!)
        if (!next) break
        starts.delete(next.from)
        chain = next
      }
      closed.push(points)
    }
    return closed
  }
  return {
    below: [...below, ...close(chains.below)],
    above: [...above, ...close(chains.above)],
  }
}
