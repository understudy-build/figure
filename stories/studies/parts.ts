import { polar, turn, type Point, type Point3 } from "@understudy-build/figure/react"

export const each = (length: number) => Array.from({ length }, (_, i) => i)
export const degrees = turn / 360
export const clamp = (value: number) => Math.max(0, Math.min(1, value))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const wave = (progress: number) => (1 - Math.cos(progress * turn)) / 2

export function ring(radius: number, { steps = 64, at = [0, 0] as Point, from = 0 } = {}): Point[] {
  return Array.from({ length: steps }, (_, i) =>
    polar(at, { angle: from + (i / steps) * turn, radius }),
  )
}

/** A closed circle in the plane z = height. */
export function hoop(radius: number, { height = 0, steps = 96 } = {}): Point3[] {
  return Array.from({ length: steps + 1 }, (_, i): Point3 => {
    const angle = ((i % steps) / steps) * turn
    return [radius * Math.cos(angle), radius * Math.sin(angle), height]
  })
}

const involute = (angle: number) => Math.tan(angle) - angle

/**
 * A gear with involute flanks and a tooth centered on the x axis. Swap addendum and dedendum to
 * get the opening of an internal gear.
 */
export function gear(
  teeth: number,
  {
    module,
    addendum = 1,
    dedendum = 1.25,
    slack = 0.02,
  }: { module: number; addendum?: number; dedendum?: number; slack?: number },
): Point[] {
  const pitch = (teeth * module) / 2
  const base = pitch * Math.cos(20 * degrees)
  const tip = pitch + addendum * module,
    root = pitch - dedendum * module
  const half = (radius: number) =>
    turn / 4 / teeth -
    slack / pitch +
    involute(20 * degrees) -
    involute(Math.acos(Math.min(1, base / radius)))
  const flank = Array.from({ length: 6 }, (_, i) => {
    const radius = lerp(root, tip, i / 5)
    return { radius, angle: half(Math.max(radius, base)) }
  })
  const profile = [
    ...flank.map(({ radius, angle }) => ({ radius, angle: -angle })),
    ...flank.toReversed(),
  ]
  return Array.from({ length: teeth }, (_, tooth) =>
    profile.map(({ radius, angle }) =>
      polar([0, 0], { angle: (tooth / teeth) * turn + angle, radius }),
    ),
  ).flat()
}
