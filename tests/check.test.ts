import { describe, expect, it } from "vitest"

import * as fig from "../src/index.ts"

const plate = [
  fig.path("M60 180V80H360V180Z"),
  fig.dimension([60, 80], { to: [360, 80], label: "300 mm", offset: -30 }),
  fig.dimension([360, 80], { to: [360, 180], label: "100 mm", offset: -30 }),
  fig.angle([60, 180], { from: 0, to: -0.6, radius: 70, label: "18 deg" }),
  fig.leader([360, 180], { to: [420, 215], label: "corner" }),
]

const tilted = (at: fig.Point) =>
  fig.group([fig.text("a long tilted label", { at: [0, 0] })], {
    transform: "translate(" + at.join(" ") + ") rotate(-45)",
  })

describe("check", () => {
  it("passes a drawing whose labels are clear of lines, of each other and of the edge", () => {
    expect(fig.check(plate, { viewBox: fig.frame(plate) })).toEqual([])
  })

  it("lists a label that reaches past the viewBox", () => {
    const marks = [fig.text("0.5 m", { at: [50, 50] })]
    expect(fig.check(marks, { viewBox: [0, 0, 100, 100] })).toEqual([])
    expect(fig.check(marks, { viewBox: [0, 0, 60, 100] })).toEqual([
      { kind: "outside", label: "0.5 m", at: [50, 50] },
    ])
    expect(fig.check(marks)).toEqual([])
  })

  it("lists two labels that share space, once", () => {
    const marks = [
      fig.text("load", { at: [50, 50] }),
      fig.text("force", { at: [70, 54] }),
      fig.text("clear", { at: [50, 80] }),
    ]
    expect(fig.check(marks)).toEqual([
      { kind: "overlap", label: "load", at: [50, 50], other: "force" },
    ])
  })

  it("lists a label a line runs through, and lets a line touch its box", () => {
    const label = fig.text("0.5 m", { at: [50, 50] })
    expect(fig.check([label, fig.path("M0 50H100")])).toEqual([
      { kind: "crossed", label: "0.5 m", at: [50, 50] },
    ])
    expect(fig.check([label, fig.path("M40 0L60 100")])).toHaveLength(1)
    expect(fig.check([label, fig.path(fig.circle(12, { at: [50, 50] }))])).toHaveLength(1)
    // The box is 39 by 13 around the point, so its sides sit at 30.5, 69.5, 43.5 and 56.5.
    expect(fig.check([label, fig.path("M0 43.5H100M30.5 0V100M0 57H100")])).toEqual([])
    expect(fig.check([label, fig.path("M0 50H100", { stroke: "none", fill: "red" })])).toEqual([])
  })

  it("judges a turned label by its own box, not by the square around it", () => {
    expect(fig.check([tilted([0, 0]), tilted([40, 40])])).toEqual([])
    expect(fig.check([tilted([0, 0]), tilted([5, 5])])).toHaveLength(1)
    expect(fig.check([tilted([0, 0]), fig.path("M40 60H80V20")])).toEqual([])
  })

  it("lists a dimension too tight for its label", () => {
    expect(fig.check([fig.dimension([0, 0], { to: [200, 0], label: "0.5 m" })])).toEqual([])
    expect(fig.check([fig.dimension([0, 0], { to: [30, 0], label: "0.5 m" })])).toEqual([
      { kind: "crossed", label: "0.5 m", at: [15, 24] },
    ])
  })

  it("keeps a dimension line clear of a larger label", () => {
    const span = fig.dimension([0, 0], {
      to: [200, 0],
      label: "30 mm",
      attrs: { "font-size": 20 },
    })
    expect(fig.check([span])).toEqual([])
  })

  it.each([0, fig.turn / 4])(
    "leaves room for a larger label on an arc centered at %s radians",
    (middle) => {
      const arc = fig.angle([0, 0], {
        from: middle - fig.turn / 8,
        to: middle + fig.turn / 8,
        radius: 100,
        label: "90°",
        attrs: { "font-size": "24px" },
      })
      expect(fig.check([arc])).toEqual([])
    },
  )

  it("leaves out what a clip path hides", () => {
    const lens = fig.detail({ id: "lens", at: [50, 50], center: [300, 50], radius: 40, zoom: 3 }, [
      fig.text("0.5 m", { at: [50, 50] }),
      fig.path("M0 50H100"),
    ])
    expect(fig.check([lens])).toEqual([])
  })
})
