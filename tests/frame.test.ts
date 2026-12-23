import { describe, expect, it } from "vitest"

import * as fig from "../src/index.ts"
import * as space from "../src/space.ts"

const tight = (marks: readonly fig.Mark[]) => fig.frame(marks, { margin: 0 })

/** A label in a box this wide. */
const boxed = (across: number) => [
  fig.element("rect", {
    attrs: { x: 50 - across / 2, y: 40, width: across, height: 20, stroke: "currentColor" },
  }),
  fig.text("0.5 m", { at: [50, 50] }),
]

describe("frame", () => {
  it("holds lines with their stroke, and adds the margin on whole units", () => {
    const marks = [fig.path("M10 20H110V70")]
    expect(tight(marks)).toEqual([9, 19, 102, 52])
    expect(fig.frame(marks)).toEqual([-7, 3, 134, 84])
    expect(tight([fig.path("M10 20H110V70", { strokeWidth: 6 })])).toEqual([7, 17, 106, 56])
  })

  it("follows curves, arcs and the basic shapes", () => {
    expect(tight([fig.path(fig.circle(40, { at: [100, 100] }))])).toEqual([59, 59, 82, 82])
    expect(tight([fig.path("M0 0C0 80 100 80 100 0")])).toEqual([-1, -1, 102, 62])
    expect(tight([fig.point([30, 30], { radius: 10 })])).toEqual([20, 20, 20, 20])
    expect(
      tight([
        fig.element("rect", {
          attrs: { x: 5, y: 5, width: 20, height: 10, stroke: "none", fill: "red" },
        }),
        fig.element("polyline", { attrs: { points: "40,0 60,30", stroke: "none", fill: "red" } }),
        fig.element("ellipse", {
          attrs: { cx: 0, cy: 40, rx: 10, ry: 5, stroke: "none", fill: "red" },
        }),
      ]),
    ).toEqual([-10, 0, 70, 45])
  })

  it("holds a label by its length and font size, around its anchor", () => {
    // Five characters at 0.6 of 13 units each, centered on the point.
    expect(tight([fig.text("0.5 m", { at: [50, 50] })])).toEqual([30, 43, 40, 14])
    const sized = fig.text("0.5 m", {
      at: [50, 50],
      attrs: { "font-size": 20, "text-anchor": "start" },
    })
    expect(tight([sized])).toEqual([50, 40, 60, 20])
  })

  it("gives a box sized by `width` the room its label needs", () => {
    expect(fig.width("0.5 m")).toBeCloseTo(39, 9)
    expect(fig.width("0.5 m", 20)).toBeCloseTo(60, 9)
    expect(fig.check(boxed(fig.width("0.5 m")))).toEqual([])
    expect(fig.check(boxed(fig.width("0.5 m") - 4))).toMatchObject([{ kind: "crossed" }])
  })

  it("holds every part of an annotation, turned or not", () => {
    const across = tight([fig.dimension([0, 0], { to: [200, 0], label: "0.5 m" })])
    const down = tight([fig.dimension([0, 0], { to: [0, 200], label: "0.5 m" })])
    expect(across).toEqual([-1, -1, 202, 34])
    expect(down).toEqual([-33, -1, 34, 202])
    const [x, , width] = tight([fig.leader([0, 0], { to: [40, 20], label: "a long label" })])
    expect(x + width).toBe(Math.ceil(40 + 6 + 12 * 0.6 * 13))
  })

  it("applies the transforms of the groups around a mark", () => {
    const mark = fig.group([fig.path("M0 0H10")], {
      transform: "translate(100 50) rotate(90) scale(2)",
    })
    expect(tight([mark])).toEqual([99, 49, 2, 22])
  })

  it("stops at a clip path, so a magnified detail counts as its lens", () => {
    const lens = fig.detail({ id: "lens", at: [0, 0], center: [300, 0], radius: 50, zoom: 4 }, [
      fig.path("M-500 0H500"),
    ])
    expect(tight([lens])).toEqual([-13, -51, 364, 102])
  })

  it("leaves out what draws nothing", () => {
    const seen = fig.path("M0 0H10")
    expect(
      tight([
        seen,
        fig.path("M-90 -90H90", { stroke: "none" }),
        fig.path("M-90 -90H90", { attrs: { display: "none" } }),
        fig.element("defs", { children: [fig.path("M-90 -90H90")] }),
        fig.text("", { at: [500, 500] }),
      ]),
    ).toEqual(tight([seen]))
  })

  it("frames a 3D view wherever its camera sits", () => {
    const parts = [{ solid: space.box([80, 60, 40]), shade: true }]
    const view = (origin: fig.Point) => space.view(space.camera({ origin }), parts).mark
    const here = fig.frame([view([0, 0])])
    expect(fig.frame([view([900, -400])])).toEqual([here[0] + 900, here[1] - 400, here[2], here[3]])

    const { see } = space.camera()
    const seen = [-40, 40].flatMap((x) =>
      [-30, 30].flatMap((y) => [0, 40].map((z) => see([x, y, z]))),
    )
    const xs = seen.map(([x]) => x)
    const ys = seen.map(([, y]) => y)
    // The box corners, plus half a line and the step out to whole units.
    const [x, y, width, height] = fig.frame([view([0, 0])], { margin: 0 })
    const past = [
      Math.min(...xs) - x,
      Math.min(...ys) - y,
      x + width - Math.max(...xs),
      y + height - Math.max(...ys),
    ]
    for (const side of past) {
      expect(side).toBeGreaterThan(0)
      expect(side).toBeLessThan(2)
    }
  })

  it("keeps one frame through an animation when given several of its moments", () => {
    const moments = [0, 0.25, 0.5, 0.75].map((part) =>
      fig.arrow([0, 0], { to: fig.polar([0, 0], { angle: part * fig.turn, radius: 100 }) }),
    )
    expect(tight(moments)).toEqual([-101, -101, 202, 202])
  })

  it("rejects marks it cannot frame", () => {
    expect(() => fig.frame([])).toThrow(RangeError)
    expect(() => fig.frame([fig.group([])])).toThrow("Nothing to frame")
    expect(() => fig.frame([fig.path("M0 0H10")], { margin: -1 })).toThrow(RangeError)
    expect(() => fig.frame([fig.element("line", { attrs: { x1: "a" } })])).toThrow(RangeError)
    const whole = fig.drawing({ viewBox: [0, 0, 10, 10], label: "Whole" }, [fig.path("M0 0H10")])
    expect(() => fig.frame([whole])).toThrow(TypeError)
  })
})
