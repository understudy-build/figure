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
import { Figure as ReactFigure } from "../src/adapters/react.ts"
import { Figure as SolidFigure } from "../src/adapters/solid.ts"
import { Figure as SvelteFigure } from "../src/adapters/svelte.ts"
import { Figure as VueFigure } from "../src/adapters/vue.ts"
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
