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
it("stops a measurement's line short of its label, so it cannot show between two words", () => {
  const span = fig.toSvg(fig.dimension([0, 0], { to: [200, 0], label: "0.5 m" }))
  // Five characters at 7.8 px each, and 2 px clear on either side.
  expect(span).toContain("M78.5 24L0 24")
  expect(span).toContain("M121.5 24L200 24")
})
const heads = (svg: string) => svg.match(/M[\d. ]+L(?:0|48) 24L[\d. ]+/g)
it("keeps each arrowhead and its length of line on a span tighter than its label", () => {
  const tight = fig.toSvg(fig.dimension([0, 0], { to: [48, 0], label: "0.5 m" }))
  const roomy = fig.toSvg(fig.dimension([0, 0], { to: [48, 0], label: "5" }))
  expect(tight).toContain("M8 24L0 24")
  expect(tight).toContain("M40 24L48 24")
  expect(heads(tight)).toEqual(heads(roomy))
})
it("breaks the arc of an angle under its label", () => {
  const svg = fig.toSvg(
    fig.angle([0, 0], { from: 0, to: fig.turn / 4, radius: 100, label: "45 deg" }),
  )
  const [first, second] = svg.match(/M[^M]*A[^M]*/g) ?? []
  const end = first!.split(" ").slice(-2).map(Number)
  const start = second!.slice(1).split("A")[0]!.split(" ").map(Number)
  // The label is level and the arc runs at 45 degrees there, so its height decides the gap.
  expect(Math.hypot(start[0]! - end[0]!, start[1]! - end[1]!)).toBeCloseTo(24, 0)
})
const style = { tone: "accent", stroke: "red", strokeWidth: 2, fill: "blue", opacity: 0.5 } as const
it.each<[string, fig.Mark]>([
  ["point", fig.point([0, 0], style)],
  ["guide", fig.guide([0, 0], { to: [60, 0], ...style })],
  ["arrow", fig.arrow([0, 0], { to: [60, 0], ...style })],
  ["path", fig.path("M0 0H60", style)],
  ["text", fig.text("load", { at: [0, 0], ...style })],
  ["scale", fig.scale({ kind: "linear", from: [0, 0], length: 60, steps: 6, ...style })],
  ["dimension", fig.dimension([0, 0], { to: [60, 0], label: "6", ...style })],
  ["angle", fig.angle([0, 0], { from: 0, to: 1, radius: 40, label: "1", ...style })],
  ["leader", fig.leader([0, 0], { to: [40, 20], label: "pin", ...style })],
  [
    "detail",
    fig.detail({ id: "lens", at: [0, 0], center: [90, 0], radius: 30, zoom: 2, ...style }, []),
  ],
])("styles a core %s with the options a component takes as props", (_, mark) => {
  const [tag] = fig.toSvg(mark).match(/^<[^>]*>/) ?? []
  expect(tag).toContain('color="var(--fig-accent, #6948bc)"')
  expect(tag).toContain('stroke="red"')
  expect(tag).toContain('stroke-width="2"')
  expect(tag).toContain('fill="blue"')
  expect(tag).toContain('opacity="0.5"')
})
it("lets attrs set any other SVG attribute, and win over an option", () => {
  const svg = fig.toSvg(
    fig.path("M0 0H60", {
      strokeWidth: 2,
      attrs: { "stroke-width": 3, "stroke-dasharray": "4 5" },
    }),
  )
  expect(svg).toBe('<path d="M0 0H60" stroke-width="3" stroke-dasharray="4 5"></path>')
})
it("rejects an option no mark takes, by name", () => {
  // Untyped scripts reach these calls, where a misplaced SVG attribute used to be dropped.
  // @ts-expect-error an SVG attribute belongs in attrs
  expect(() => fig.arrow([0, 0], { to: [60, 0], "stroke-width": 2 })).toThrow(
    'Unknown option "stroke-width". Pass SVG attributes in attrs',
  )
  // @ts-expect-error an SVG attribute belongs in attrs
  expect(() => fig.path("M0 0H60", { transform: "scale(2)" })).toThrow(TypeError)
  expect(() =>
    // @ts-expect-error a scale has no dashes
    fig.scale({ kind: "linear", from: [0, 0], length: 60, steps: 6, dashed: true }),
  ).toThrow('Unknown option "dashed"')
  // @ts-expect-error an option left undefined is no option at all
  expect(() => fig.point([0, 0], { colour: undefined })).not.toThrow()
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
