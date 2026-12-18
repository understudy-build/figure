import { expect, it } from "vitest"

import * as fig from "../src/index.ts"
import * as space from "../src/space.ts"
import * as themes from "../src/themes.ts"

const drawing = fig.drawing({ viewBox: [0, 0, 180, 120], label: "Reading" }, [
  fig.path("M0 10 H70", { tone: "accent", strokeWidth: 3 }),
  fig.text("Hi", { at: [40, 45], tone: "muted" }),
])
it.each(Object.entries(themes))("writes the %s palette as plain values in a file", (_, theme) => {
  const output = fig.toSvg(drawing, { theme })
  expect(output).toContain(
    `<rect x="0" y="0" width="100%" height="100%" fill="${theme.paper}" stroke="none"></rect>`,
  )
  expect(output).toContain(`<svg fill="none" color="${theme.ink}" stroke-width="${theme.weight}"`)
  expect(output).toContain(`font-family="${theme.font}" font-size="${theme.fontSize}px"`)
  expect(output).toContain(`<path color="${theme.accent}"`)
  expect(output).toContain(`<text color="${theme.muted}"`)
  expect(output).not.toContain("var(")
  expect(output).not.toContain(" tone=")
})

it("leaves a value no theme sets to the page", () => {
  const output = fig.toSvg(drawing, { theme: { accent: "tomato" } })
  expect(output).toContain('<path color="tomato"')
  expect(output).toContain('<text color="var(--fig-muted, #767676)"')
  expect(output).not.toContain("<rect")
  expect(fig.toSvg(drawing)).toContain('color="var(--fig-accent, #6948bc)"')
})

it("keeps the paper background when callers add inline styles", () => {
  const panel = fig.drawing(
    {
      viewBox: [-20, 10, 180, 120],
      label: "Reading",
      attrs: { style: "display:block" },
      theme: { paper: "ivory" },
    },
    [],
  )
  const output = fig.toSvg(panel)
  expect(output).toContain('style="background:ivory;display:block;--fig-paper:ivory"')
  expect(output).toContain('<rect x="-20" y="10" width="100%" height="100%" fill="ivory"')
})

it("writes the values a label, a guide and a caller's own attribute refer to", () => {
  const output = fig.toSvg(
    fig.drawing({ viewBox: [0, 0, 200, 80], label: "Span", theme: themes.technical }, [
      fig.guide([0, 60], { to: [200, 60] }),
      fig.dimension([20, 20], { to: [180, 20], label: "var(--fig-ink)" }),
      fig.path("M0 0H10V10Z", {
        fill: "var(--fig-paper)",
        attrs: { style: "stroke:var(--fig-accent, red)" },
      }),
    ]),
  )
  expect(output).toContain('opacity="0.25"')
  expect(output).toMatch(/<text [^>]*stroke="#ffffff" [^>]*stroke-width="4">/)
  expect(output).toContain('fill="#ffffff" style="stroke:#cf261f"')
  expect(output).toContain(">var(--fig-ink)</text>")
})

it("scopes a value to the group that sets it, and paints paper once", () => {
  const inset = fig.drawing({ viewBox: [0, 0, 40, 40], label: "Inset" }, [
    fig.group([fig.path("M0 0H40", { tone: "accent" })], { style: "--fig-accent:tomato" }),
  ])
  const output = fig.toSvg(
    fig.drawing({ viewBox: [0, 0, 200, 80], label: "Sheet", theme: themes.paper }, [
      inset,
      fig.path("M0 80H200", { tone: "accent" }),
    ]),
  )
  expect(output).toContain('<path color="tomato" d="M0 0H40"')
  expect(output).toContain(`<path color="${themes.paper.accent}" d="M0 80H200"`)
  expect(output.match(/<rect/g)).toHaveLength(1)
})

it("repeats the paint a tone changes, for readers that fix currentColor where it is set", () => {
  const output = fig.toSvg(
    fig.drawing({ viewBox: [0, 0, 100, 40], label: "Tones" }, [
      fig.path("M0 0H1", { tone: "accent" }),
      fig.group([fig.path("M0 0H2")], { tone: "muted" }),
      fig.group([fig.path("M0 0H3", { tone: "accent" })], { stroke: "red" }),
      fig.group([fig.path("M0 0H4", { tone: "accent" })], { fill: "currentColor" }),
      fig.text("5", { at: [0, 0], tone: "accent" }),
    ]),
  )
  const tag = (d: string) => output.match(new RegExp(`<[^<]*d="${d}"[^>]*>`))?.[0]
  expect(tag("M0 0H1")).toMatch(/ stroke="currentColor">$/)
  expect(output).toContain(
    '<g color="var(--fig-muted, #767676)" stroke="currentColor"><path d="M0 0H2">',
  )
  expect(tag("M0 0H3")).not.toContain("stroke=")
  expect(tag("M0 0H4")).toMatch(/ stroke="currentColor" fill="currentColor">$/)
  expect(output.match(/<text[^>]*>/)?.[0].match(/(stroke|fill)="/g)).toHaveLength(2)
})

it("works out the line weights of a 3D view", () => {
  const { mark } = space.view(space.camera(), [{ solid: space.box([40, 40, 40]), shade: true }])
  const page = fig.toSvg(mark)
  const file = fig.toSvg(
    fig.drawing({ viewBox: [-60, -60, 120, 120], label: "Cube", theme: themes.blueprint }, [mark]),
  )
  const weights = [...page.matchAll(/calc\(var\(--fig-weight, 1\) \* ([\d.]+)px\)/g)]
  expect(weights.length).toBeGreaterThan(1)
  expect([...file.matchAll(/<path d="[^"]*" stroke-width="([\d.]+)"/g)].map(([, w]) => w)).toEqual(
    weights.map(([, w]) => String(Math.round(Number(w) * 1.2 * 1000) / 1000)),
  )
  expect(file).not.toContain("calc(")
})
