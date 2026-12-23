import { describe, expect, it } from "vitest"

import * as fig from "../src/index.ts"

const data = (mark: fig.Mark) => fig.toSvg(mark).match(/ d="([^"]*)"/)![1]!
const numbers = (d: string) => (d.match(/-?[\d.]+(?:e[-+]?\d+)?/g) ?? []).map(Number)
/** The two wing tips and the point of the last arrowhead in a mark, read from its path data. */
function head(mark: fig.Mark) {
  const [ax = 0, ay = 0, x = 0, y = 0, bx = 0, by = 0] = numbers(data(mark)).slice(-6)
  const back = [(ax + bx) / 2, (ay + by) / 2] as const
  return {
    wings: [ax, ay, bx, by],
    tip: [x, y],
    length: Math.hypot(ax - x, ay - y),
    heading: Math.atan2(y - back[1], x - back[0]),
  }
}
const open = (steps: readonly fig.Step[], fillet = 0) =>
  fig.curve(steps, { open: true, fillet, fit: true })

describe("an arrow along a curve", () => {
  it("matches a straight arrow on a single line, long or short", () => {
    for (const x of [60, 9])
      expect(
        data(
          fig.arrow(
            open([
              [0, 0],
              [x, 0],
            ]),
          ),
        ),
      ).toBe(data(fig.arrow([0, 0], { to: [x, 0] })))
  })

  it("draws the arc it follows, with the head an angle puts on the same arc", () => {
    const radius = 12
    for (const to of [fig.turn / 3, -fig.turn / 3]) {
      const at = (angle: number) => fig.polar([0, 0], { angle, radius })
      const arc = open([at(0), { to: at(to), through: at(to / 2) }])
      const mark = fig.arrow(arc)
      expect(data(mark).startsWith(data(fig.path(arc)))).toBe(true)
      const angle = fig.angle([0, 0], { from: 0, to, radius, label: "" })
      // An angle draws each wing on its own: M wing L tip, twice, last in its arc's path.
      const [ax, ay, , , bx, by] = numbers(data(angle)).slice(-8)
      head(mark).wings.forEach((value, i) =>
        expect(value).toBeCloseTo([ax, ay, bx, by][i] ?? Number.NaN, 9),
      )
    }
  })

  it("points the way the curve ends when it ends in a line", () => {
    const { heading, tip, length } = head(
      fig.arrow(
        open(
          [
            [0, 0],
            [50, 0],
            [50, 40],
          ],
          12,
        ),
      ),
    )
    expect(tip).toEqual([50, 40])
    expect(heading).toBeCloseTo(fig.turn / 4, 9)
    expect(length).toBeCloseTo(8, 9)
    const sharp = head(
      fig.arrow(
        open([
          [0, 0],
          [50, 0],
          [50, 3],
        ]),
      ),
    )
    expect(sharp.heading).toBeCloseTo(fig.turn / 4, 9)
  })

  it("takes a third of the curve, measured along its arcs, when that is short", () => {
    const arc = open([[4, 0], { to: [0, 4], around: [0, 0] }])
    expect(head(fig.arrow(arc)).length).toBeCloseTo((4 * fig.turn) / 4 / 3, 9)
  })

  it("turns its head without a jump while the last side of a route shrinks into the fillet", () => {
    const headings = Array.from(
      { length: 141 },
      (_, i) =>
        head(
          fig.arrow(
            open(
              [
                [0, 0],
                [50, 0],
                [50, 20 - i / 10],
              ],
              12,
            ),
          ),
        ).heading,
    )
    headings.slice(1).forEach((heading, i) => {
      expect(Math.abs(heading - headings[i]!)).toBeLessThan(0.02)
    })
  })

  it("is framed and checked by its arc and its head, not by the line between its ends", () => {
    const marks = [fig.arrow(open([[-40, 0], { to: [40, 0], through: [0, -40] }]))]
    // The outer wing reaches 8 sin(0.45 - 0.1) past the arc on the right.
    expect(fig.frame(marks, { margin: 0 })).toEqual([-41, -41, 85, 42])
    const kinds = (at: fig.Point) =>
      fig.check([...marks, fig.text("5 Nm", { at })]).map(({ kind }) => kind)
    expect(kinds([0, -40])).toEqual(["crossed"])
    expect(kinds([0, 0])).toEqual([])
  })

  it("rejects a curve given an end, and a point given none", () => {
    const route = open([
      [0, 0],
      [40, 0],
    ])
    // @ts-expect-error a curve brings its own end
    expect(() => fig.arrow(route, { to: [80, 30] })).toThrow(
      new TypeError("An arrow along a curve ends where the curve does"),
    )
    // @ts-expect-error a point needs another
    expect(() => fig.arrow([0, 0])).toThrow(
      new TypeError("An arrow from a point needs a point to reach"),
    )
  })

  it("rejects a curve without an end, and one without a length", () => {
    expect(() => fig.arrow(fig.circle(10))).toThrow(
      new TypeError("An arrow needs an open curve: a closed one has no end"),
    )
    expect(() => fig.arrow({ start: [0, 0], segments: [] })).toThrow(
      new RangeError("arrow length must be finite and positive"),
    )
  })
})
