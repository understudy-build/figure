import { it, expect } from "vitest"

import * as fig from "../src/index.ts"

const count: fig.Renderer<number> = (_tag, { children }) =>
  typeof children === "string" ? 1 : 1 + children.reduce((sum, n) => sum + n, 0)

const root = (attrs?: fig.Attributes) =>
  fig.toSvg(fig.drawing({ viewBox: [0, 0, 10, 10], label: "Valve", ...(attrs && { attrs }) }, []))

it("escapes text and attributes once while composing native tags", () => {
  const text = fig.element("text", { children: '<g>&"</text>' })
  const diagram = fig.drawing({ viewBox: [-10, -20, 60, 30], label: 'A" & B' }, [
    fig.group([text, text]),
  ])
  const svg = fig.toSvg(diagram)
  expect(svg).toContain('aria-label="A&quot; &amp; B"')
  expect(svg).toContain('viewBox="-10 -20 60 30"')
  expect(svg).toContain("<g>" + "<text>&lt;g&gt;&amp;&quot;&lt;/text&gt;</text>".repeat(2) + "</g>")
  expect(fig.toSvg(diagram)).toBe(svg)
})
it("is an image unless the drawing names another role, and always carries its label", () => {
  expect(root()).toContain(' role="img" aria-label="Valve"')
  const group = root({ role: "group", "aria-label": "Other" })
  expect(group).toContain('role="group"')
  expect(group).not.toContain('role="img"')
  expect(group).toContain('aria-label="Valve"')
})
it("can render to a host factory that does not use markup or the DOM", () => {
  expect(fig.group([fig.element("circle"), fig.element("text", { children: "x" })])(count)).toBe(3)
})
it("rejects malformed attribute names and invalid extents", () => {
  expect(() => fig.toSvg(fig.element("g", { attrs: { 'x" y': 0 } }))).toThrow(TypeError)
  expect(() => fig.drawing({ viewBox: [0, 0, 0, 1], label: "test" }, [])).toThrow(RangeError)
})
it("uses radians and configurable screen axes", () => {
  const [x, y] = fig.polar([3, 5], { angle: fig.turn / 4, radius: 10, aspect: 0.4 })
  expect(x).toBeCloseTo(3)
  expect(y).toBeCloseTo(9)
  const project = fig.projection({ origin: [10, 20], x: [1, 0], y: [0, 1] })
  expect(project([4, 3, 7])).toEqual([14, 16])
})
