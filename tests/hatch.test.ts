import { expect, it } from "vitest"

import * as fig from "../src/index.ts"

const d = (mark: fig.Mark) => /d="([^"]*)"/.exec(fig.toSvg(mark))![1]!
/** The strokes of a hatch as pairs of points. */
const strokes = (mark: fig.Mark) =>
  Array.from(d(mark).matchAll(/M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/g), (match) =>
    match.slice(1).map(Number),
  )
const length = (lines: number[][]) =>
  lines.reduce((sum, [x0, y0, x1, y1]) => sum + Math.hypot(x1! - x0!, y1! - y0!), 0)

it("lines a square with level strokes one pitch apart, and leaves the row on its far side out", () => {
  expect(d(fig.hatch("M0 0H20V20H0Z", { pitch: 5, angle: 0 }))).toBe(
    "M0 0L20 0M0 5L20 5M0 10L20 10M0 15L20 15",
  )
})

it("covers the same share of a region at any angle, so tone follows pitch alone", () => {
  const square = "M10 10H110V110H10Z"
  for (const angle of [0, 0.3, -fig.turn / 8, 1.9]) {
    // Lines a pitch apart cover an area with its area divided by the pitch, whatever their heading.
    expect(length(strokes(fig.hatch(square, { pitch: 4, angle }))) / (100 * 100)).toBeCloseTo(
      1 / 4,
      1,
    )
  }
})

it("rises to the right at 45° unless told otherwise", () => {
  for (const [x0, y0, x1, y1] of strokes(fig.hatch("M0 0H40V40H0Z")))
    expect((y1! - y0!) / (x1! - x0!)).toBeCloseTo(-1, 5)
})

it("leaves a hole where one outline lies inside another", () => {
  const plate = "M0 0H40V20H0ZM10 5H30V15H10Z"
  expect(d(fig.hatch(plate, { pitch: 10, angle: 0 }))).toBe("M0 0L40 0M0 10L10 10M30 10L40 10")
})

it("follows a curve, and takes the arcs of a circle", () => {
  const lines = strokes(fig.hatch(fig.circle(50), { pitch: 2, angle: 0 }))
  expect((length(lines) * 2) / (Math.PI * 50 ** 2)).toBeCloseTo(1, 1)
  const widest = Math.max(...lines.map(([x0, , x1]) => x1! - x0!))
  expect(widest).toBeCloseTo(100, 0)
})

it("shares its rows with a neighbor lined at the same pitch and angle", () => {
  const left = strokes(fig.hatch("M0 0H30V40H0Z", { pitch: 7 }))
  const right = strokes(fig.hatch("M30 0H60V40H30Z", { pitch: 7 }))
  // Every stroke that leaves the first region through the shared side goes on in the second.
  const leaving = left.filter(([, , x1]) => x1 === 30).map(([, , , y1]) => y1)
  const entering = right.filter(([x0]) => x0 === 30).map(([, y0]) => y0)
  expect(leaving.length).toBeGreaterThan(3)
  expect(entering).toEqual(expect.arrayContaining(leaving))
})

it("takes a style like any other mark, and counts toward the frame", () => {
  const mark = fig.hatch("M0 0H20V20H0Z", { tone: "accent", strokeWidth: 0.5, opacity: 0.6 })
  const svg = fig.toSvg(mark)
  expect(svg).toContain("var(--fig-accent")
  expect(svg).toContain('stroke-width="0.5"')
  expect(svg).toContain('opacity="0.6"')
  expect(fig.frame([mark], { margin: 0 })).toEqual([-1, -1, 22, 22])
})

it("rejects a pitch that is not positive and an angle that is not finite", () => {
  expect(() => fig.hatch("M0 0H20V20H0Z", { pitch: 0 })).toThrow(RangeError)
  expect(() => fig.hatch("M0 0H20V20H0Z", { pitch: 1e-20 })).toThrow(RangeError)
  expect(() => fig.hatch("M0 0H20V20H0Z", { angle: Infinity })).toThrow(RangeError)
})

it("draws nothing in a region thinner than its pitch that no row meets", () => {
  expect(d(fig.hatch("M0 1H20V4H0Z", { pitch: 5, angle: 0 }))).toBe("")
})
