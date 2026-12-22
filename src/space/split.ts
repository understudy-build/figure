import type { Point3 } from "../geometry.ts"
import { dot, mix } from "./vector.ts"

export type Loop = readonly Point3[]
export type Split = { below: Loop[]; above: Loop[] }

type Crossing = [at: Point3, order: number, rising: boolean, partner?: Crossing]
type Chain = readonly [points: Point3[], from: Crossing, to: Crossing]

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
  const belowChains: Chain[] = [],
    aboveChains: Chain[] = []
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
        hits.push([at, dot(at, along), h > 0])
        runs.push([])
      }
      runs.at(-1)!.push(loop[i]!)
    }
    crossings.push(...hits)
    hits.forEach((from, i) => {
      const to = hits[(i + 1) % hits.length]!
      ;(from[2] ? aboveChains : belowChains).push([runs[i]!, from, to])
    })
  }
  crossings.sort((a, b) => a[1] - b[1])
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const a = crossings[i]!,
      b = crossings[i + 1]!
    a[3] = b
    b[3] = a
  }
  const close = (open: Chain[]): Loop[] => {
    const starts = new Map(open.map((chain) => [chain[1], chain]))
    const closed: Loop[] = []
    for (const seed of open) {
      if (!starts.delete(seed[1])) continue
      const points: Point3[] = []
      let chain = seed
      for (;;) {
        points.push(chain[1][0], ...chain[0], chain[2][0])
        const next = chain[2][3] && starts.get(chain[2][3])
        if (!next) break
        starts.delete(next[1])
        chain = next
      }
      closed.push(points)
    }
    return closed
  }
  return {
    below: [...below, ...close(belowChains)],
    above: [...above, ...close(aboveChains)],
  }
}

/** Cut closed loops down to where height is positive. Edges added along the cut cancel in pairs. */
export function clip(loops: readonly Loop[], height: (point: Point3) => number): Point3[][] {
  return loops
    .map((loop) => {
      const out: Point3[] = []
      let a = loop.at(-1)!,
        ha = height(a)
      for (const b of loop) {
        const hb = height(b)
        if (ha > 0 !== hb > 0) out.push(mix(a, b, ha / (ha - hb)))
        if (hb > 0) out.push(b)
        a = b
        ha = hb
      }
      return out
    })
    .filter((loop) => loop.length > 2)
}
