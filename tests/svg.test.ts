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
it("rejects attribute values that SVG would only show as text", () => {
  // @ts-expect-error A handler, from JavaScript or a cast.
  const handler = fig.group([], { onclick: () => {} })
  expect(() => fig.toSvg(handler)).toThrow(
    new TypeError("Expected a string or a number in onclick"),
  )
  // @ts-expect-error A style object, as React takes one.
  const styled = fig.group([], { style: { color: "red" } })
  expect(() => fig.toSvg(styled)).toThrow(TypeError)
  // @ts-expect-error The root joins its own style with this one.
  expect(() => root({ style: { color: "red" } })).toThrow(TypeError)
  expect(() => fig.toSvg(fig.group([], { x: Number.NaN }))).toThrow(RangeError)
})
it("leaves out an attribute set to undefined, even one a mark sets by default", () => {
  const dashed = false
  // @ts-expect-error The types ask for a spread, but JavaScript and JSX pass undefined.
  const group = fig.group([], { tone: undefined, "stroke-dasharray": dashed ? "4 5" : undefined })
  expect(fig.toSvg(group)).toBe("<g></g>")
  // @ts-expect-error As above.
  const guide = fig.guide([0, 0], { to: [9, 0], attrs: { opacity: undefined } })
  expect(fig.toSvg(guide)).toBe('<line x1="0" y1="0" x2="9" y2="0"></line>')
})
it("uses radians and configurable screen axes", () => {
  const [x, y] = fig.polar([3, 5], { angle: fig.turn / 4, radius: 10, aspect: 0.4 })
  expect(x).toBeCloseTo(3)
  expect(y).toBeCloseTo(9)
  const project = fig.projection({ origin: [10, 20], x: [1, 0], y: [0, 1] })
  expect(project([4, 3, 7])).toEqual([14, 16])
})
