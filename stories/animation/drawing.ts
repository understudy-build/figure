import type { Point } from "@understudy-build/figure/react"
import { cubicBezier, transform } from "motion"

export const paper = "var(--fig-paper)"
export const accent = "var(--accent)"
export const fine = "var(--fine)"
export const halo = { "paint-order": "stroke", stroke: paper, "stroke-width": 6 }
const ease = cubicBezier(0.55, 0.02, 0.22, 1)

export function phase(progress: number, bounds: [number, number]) {
  return transform(progress, bounds, [0, 1], { ease })
}

export function trace(progress: number) {
  return { pathLength: 1, strokeDasharray: "1 1", strokeDashoffset: 1 - progress }
}

export function line(points: readonly Point[]) {
  return "M" + points.map(([x, y]) => x.toFixed(2) + " " + y.toFixed(2)).join("L")
}
