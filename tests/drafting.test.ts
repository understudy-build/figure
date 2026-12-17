import { expect, it } from "vitest"

import * as fig from "../src/index.ts"

it("includes the last linear tick and leaves the radial seam open", () => {
  const linear = fig.toSvg(
    fig.scale({ kind: "linear", from: [10, 5], steps: 5, major: 2, length: 50 }),
  )
  expect(linear.match(/M/g)).toHaveLength(6)
  expect(linear).toContain("M60 5L60 10")
  const dial = fig.toSvg(
    fig.scale({ kind: "radial", center: [50, 50], radius: 12, steps: 5, major: 2 }),
  )
  expect(dial.match(/M/g)).toHaveLength(5)
  expect(dial).toContain("M62 50L76 50")
})
it("rotates a reversed measurement and keeps its label readable", () => {
  const span = fig.toSvg(fig.dimension([60, 10], { to: [0, 10], offset: -20, label: "6 < 7" }))
  expect(span).toContain("translate(60 10) rotate(180)")
  expect(span).toContain("rotate(180 30 -20)")
  expect(span).toContain("6 &lt; 7")
})
it("magnifies the same marks without changing the source", () => {
  const source = [fig.point([12, 36])]
  const lens = fig.detail(
    { id: "rim", at: [12, 36], center: [160, 120], radius: 60, zoom: 3 },
    source,
  )
  const output = fig.toSvg(fig.group([...source, lens]))
  expect(output.match(/cx="12" cy="36" r="3"/g)).toHaveLength(2)
  expect(output).toContain("scale(3) translate(-12 -36)")
  expect(output).toContain('clip-path="url(#rim)"')
})
it("rejects degenerate geometry before it reaches SVG", () => {
  expect(() => fig.scale({ kind: "linear", from: [0, 0], length: 80, steps: 2.5 })).toThrow(
    RangeError,
  )
  expect(() => fig.dimension([2, 4], { to: [2, 4], label: "0" })).toThrow(RangeError)
  expect(() =>
    fig.detail({ id: "bad id", at: [0, 0], center: [2, 2], radius: 1, zoom: 2 }, []),
  ).toThrow(TypeError)
  expect(() => fig.toSvg(fig.point([Infinity, 2]))).toThrow(RangeError)
})

const measure = (to: number) =>
  fig.toSvg(fig.angle([0, 0], { from: 0, to, radius: 20, label: "90°" }))

it("draws an angle the way it was measured and reads it at the middle", () => {
  const right = measure(fig.turn / 4)
  expect(right).toContain("M20 0A20 20 0 0 1")
  expect(right).toMatch(/<text x="14\.14\d*" y="14\.14\d*"/)
  expect(measure(-fig.turn / 4)).toContain("M20 0A20 20 0 0 0")
  expect(() => measure(fig.turn * 1.5)).toThrow(RangeError)
  expect(() => measure(Number.NaN)).toThrow(RangeError)
})
