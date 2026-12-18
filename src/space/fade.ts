import type { Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"

export type Fade = {
  /** Steps from nearest to farthest. */
  readonly count: number
  /** Call each with the parts of a stroke that share one step, given nearness at both ends. */
  readonly steps: (
    ends: readonly [a: number, b: number],
    span: { from: number; to: number; each: (step: number, from: number, to: number) => void },
  ) => void
  readonly weight: (step: number) => number
  readonly opacity: (step: number) => number
}

// Enough steps that one long line never thins by more than a few percent at once.
const count = 12

/**
 * Thin and lighten lines with distance across a sphere around the scene. The sphere does not
 * turn with the camera, so a line only changes step when it really moves nearer or farther.
 */
export function fade(
  camera: Camera,
  { center, radius, amount }: { center: Point3; radius: number; amount: number },
): Fade {
  const middle = camera.see(center)[2]
  const lens = camera.distance < Infinity
  const depth = lens ? camera.distance - camera.distance / middle : middle
  // Nearness where each step begins. Nearness falls with distance under both lenses.
  const bounds = Array.from({ length: count - 1 }, (_, k) => {
    const at = depth + radius * (1 - (2 * (k + 1)) / count)
    return lens ? camera.distance / (camera.distance - Math.min(at, camera.distance * 0.98)) : at
  })
  const step = (w: number) => {
    let s = 0
    while (s < bounds.length && w < bounds[s]!) s++
    return s
  }
  const far = (s: number) => (s + 0.5) / count
  return {
    count,
    steps([a, b], { from, to, each }) {
      const at = (t: number) => a + (b - a) * t
      let s = step(at(from))
      const last = step(at(to))
      let start = from
      while (s !== last) {
        const next = s < last ? s : s - 1
        const t = (bounds[next]! - a) / (b - a)
        each(s, start, t)
        start = t
        s += s < last ? 1 : -1
      }
      each(s, start, to)
    },
    // Ratios, not differences, so each step changes a thin far line as little as a near one.
    weight: (s) => 2.5 ** (amount * (0.5 - far(s))),
    opacity: (s) => 0.4 ** (amount * far(s)),
  }
}
