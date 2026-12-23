import { renderToString as solid } from "@solidjs/web"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { render as svelte } from "svelte/server"
import { it, expect } from "vitest"
import { h } from "vue"
import { renderToString as vue } from "vue/server-renderer"

import { Signal as ReactSignal } from "../examples/React"
import { Signal as SolidSignal } from "../examples/Signal.solid"
import SvelteSignal from "../examples/Signal.svelte"
import VueSignal from "../examples/Signal.vue"
import {
  Angle as ReactAngle,
  Arrow as ReactArrow,
  Figure as ReactFigure,
  Hatch as ReactHatch,
  Mark as ReactMark,
  Path as ReactPath,
} from "../src/adapters/react.ts"
import {
  Angle as SolidAngle,
  Arrow as SolidArrow,
  Figure as SolidFigure,
  Hatch as SolidHatch,
  Mark as SolidMark,
  Path as SolidPath,
} from "../src/adapters/solid.ts"
import {
  Angle as SvelteAngle,
  Arrow as SvelteArrow,
  Figure as SvelteFigure,
  Hatch as SvelteHatch,
  Mark as SvelteMark,
  Path as SveltePath,
} from "../src/adapters/svelte.ts"
import {
  Angle as VueAngle,
  Arrow as VueArrow,
  Figure as VueFigure,
  Hatch as VueHatch,
  Mark as VueMark,
  Path as VuePath,
} from "../src/adapters/vue.ts"
import * as fig from "../src/index.ts"

const drawing = fig.drawing(
  {
    label: 'Time "A"',
    viewBox: [0, 0, 320, 120],
    attrs: { class: "samples", "data-chart": "interval" },
  },
  [fig.dimension([40, 88], { to: [280, 88], offset: -44, label: "<sample> & time" })],
)
const renderers = {
  Svelte: () => svelte(SvelteFigure, { props: { drawing } }).body,
  React: () => renderToStaticMarkup(createElement(ReactFigure, { drawing })),
  Vue: () => vue(h(VueFigure, { drawing })),
  Solid: () => solid(() => SolidFigure({ drawing })),
}
for (const [name, render] of Object.entries(renderers)) {
  it(name + " preserves SVG attributes and escapes text during server rendering", async () => {
    const svg = await render()
    expect(svg).toContain("<svg")
    expect(svg).toContain('aria-label="Time &quot;A&quot;"')
    expect(svg).toContain('class="samples"')
    expect(svg).toContain('data-chart="interval"')
    expect(svg).toContain('viewBox="0 0 320 120"')
    expect(svg).toContain('stroke-linecap="round"')
    expect(svg).toContain('paint-order="stroke"')
    expect(svg).toContain("&lt;sample")
    expect(svg).not.toContain("<sample>")
  })
}

const signals = {
  React: () => renderToStaticMarkup(createElement(ReactSignal)),
  Solid: () => solid(() => SolidSignal()),
  Svelte: () => svelte(SvelteSignal).body,
  Vue: () => vue(h(VueSignal)),
}
for (const [name, render] of Object.entries(signals)) {
  it(name + " composes themed SVG children on the server", async () => {
    const html = await render()
    expect(html).toContain('aria-label="Signal delayed by 48 ms"')
    expect(html).toContain("--fig-guide:0.22")
    expect(html).toContain("--fig-accent:var(--accent, #6948bc)")
    expect(html).toContain('clip-path="url(#peak)"')
    expect(html).toContain("48 ms")
    expect(html).toContain('stroke-width="2"')
    expect(html.match(/<svg\b/g)).toHaveLength(1)
  })
}

it("rejects a Vue slot that would be discarded by a complete drawing", async () => {
  await expect(vue(h(VueFigure, { drawing }, { default: () => h("circle") }))).rejects.toThrow(
    "Pass a drawing or compose",
  )
})

const mark = fig.group([fig.point([12, 8]), fig.guide([0, 0], { to: [12, 8] })], { tone: "accent" })
const angle = { at: [10, 10], from: 0, to: 1, radius: 8, label: "57°" } as const
const places = {
  React: () => [
    renderToStaticMarkup(createElement(ReactMark, { of: mark })),
    renderToStaticMarkup(createElement(ReactAngle, angle)),
  ],
  Solid: () => [solid(() => SolidMark({ of: mark })), solid(() => SolidAngle(angle))],
  Svelte: () => [
    svelte(SvelteMark, { props: { of: mark } }).body,
    svelte(SvelteAngle, { props: angle }).body,
  ],
  Vue: () => [vue(h(VueMark, { of: mark })), vue(h(VueAngle, angle))],
}
for (const [name, render] of Object.entries(places)) {
  it(name + " places a core mark and an angle among its own elements", async () => {
    const [placed, measured] = await Promise.all(render().map(async (html) => html))
    expect(placed).toContain('cx="12"')
    expect(placed).toContain("var(--fig-accent")
    expect(placed).not.toContain("<svg")
    expect(measured).toContain("M18 10A8 8 0 0 1")
    expect(measured).toContain("57°")
  })
}

const ring = { d: fig.circle(8, { at: [10, 10] }), tone: "accent" } as const
const curves = {
  React: () => renderToStaticMarkup(createElement(ReactPath, ring)),
  Solid: () => solid(() => SolidPath(ring)),
  Svelte: () => svelte(SveltePath, { props: ring }).body,
  Vue: () => vue(h(VuePath, ring)),
}
for (const [name, render] of Object.entries(curves)) {
  it(name + " draws a curve as exact arcs", async () => {
    expect(await render()).toContain('d="M18 10A8 8 0 0 1 2 10A8 8 0 0 1 18 10Z"')
  })
}

const lined = { d: "M0 0H20V10H0Z", pitch: 5, angle: 0, tone: "accent" } as const
const hatches = {
  React: () => renderToStaticMarkup(createElement(ReactHatch, lined)),
  Solid: () => solid(() => SolidHatch(lined)),
  Svelte: () => svelte(SvelteHatch, { props: lined }).body,
  Vue: () => vue(h(VueHatch, lined)),
}
for (const [name, render] of Object.entries(hatches)) {
  it(name + " lines a region with strokes cut to its outline", async () => {
    const svg = await render()
    expect(svg).toContain('d="M0 0L20 0M0 5L20 5"')
    expect(svg).toContain("var(--fig-accent")
  })
}

const route = fig.curve(
  [
    [0, 0],
    [40, 0],
    [40, 30],
  ],
  { open: true, fillet: 8 },
)
const bent = { along: route, tone: "accent" } as const
const straight = { from: [0, 0], to: [40, 0] } as const
const arrows = {
  React: () => [
    renderToStaticMarkup(createElement(ReactArrow, bent)),
    renderToStaticMarkup(createElement(ReactArrow, straight)),
  ],
  Solid: () => [solid(() => SolidArrow(bent)), solid(() => SolidArrow(straight))],
  Svelte: () => [
    svelte(SvelteArrow, { props: bent }).body,
    svelte(SvelteArrow, { props: straight }).body,
  ],
  Vue: () => [vue(h(VueArrow, bent)), vue(h(VueArrow, straight))],
}
const data = (svg: string) => svg.match(/ d="[^"]*"/)![0]
for (const [name, render] of Object.entries(arrows)) {
  it(name + " draws an arrow along a curve or between two points", async () => {
    const [along, between] = await Promise.all(render().map(async (html) => html))
    expect(along).toContain(data(fig.toSvg(fig.arrowAlong(route))))
    expect(along).toContain("var(--fig-accent")
    expect(between).toContain(data(fig.toSvg(fig.arrow([0, 0], { to: [40, 0] }))))
  })
}

it("rejects an arrow given both a curve and its ends", () => {
  const both = { ...bent, ...straight }
  // @ts-expect-error the types already keep the two forms apart
  expect(() => renderToStaticMarkup(createElement(ReactArrow, both))).toThrow(
    new TypeError("Pass an arrow a curve along, or from and to"),
  )
})
