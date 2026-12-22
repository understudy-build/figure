import type { Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"

export type Fade = {
  /** Call each with the parts of a stroke that share one step, given nearness at both ends. */
  readonly steps: (
    ends: readonly [a: number, b: number],
    span: { from: number; to: number; each: (step: number, from: number, to: number) => void },
  ) => void
  /** What a step multiplies the weight and the opacity of a line by. */
  readonly style: (step: number) => readonly [weight: number, opacity: number]
}

// Enough steps that one long line never thins by more than a few percent at once.
const count = 12

/**
 * Thin and lighten lines with distance across a sphere of this size around the scene. The sphere does not
 * turn with the camera, so a line only changes step when it really moves nearer or farther.
 */
export function fade(
  camera: Camera,
  { center, size, amount }: { center: Point3; size: number; amount: number },
): Fade {
  const { distance } = camera
  const radius = Math.max(size / 2, 1e-9)
  const middle = camera.see(center)[2]
  const lens = distance < Infinity
  const depth = lens ? distance - distance / middle : middle
  // Nearness where each step begins. Nearness falls with distance under both lenses.
  const bounds = Array.from({ length: count - 1 }, (_, k) => {
    const at = depth + radius * (1 - (2 * (k + 1)) / count)
    return lens ? distance / (distance - Math.min(at, distance * 0.98)) : at
  })
  const step = (w: number) => {
    let s = 0
    while (s < bounds.length && w < bounds[s]!) s++
    return s
  }
  return {
    steps([a, b], { from, to, each }) {
      let s = step(a + (b - a) * from),
        last = step(a + (b - a) * to),
        start = from
      while (s !== last) {
        const t = (bounds[s < last ? s : s - 1]! - a) / (b - a)
        each(s, start, t)
        start = t
        s += s < last ? 1 : -1
      }
      each(s, start, to)
    },
    // Ratios, not differences, so each step changes a thin far line as little as a near one.
    style: (s) => {
      const far = (s + 0.5) / count
      return [2.5 ** (amount * (0.5 - far)), 0.4 ** (amount * far)]
    },
  }
}
