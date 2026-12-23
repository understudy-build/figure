import * as fig from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as Solid from "@understudy-build/figure/solid"
import * as Svelte from "@understudy-build/figure/svelte"
import * as Vue from "@understudy-build/figure/vue"
import { createElement } from "react"
import type { ComponentProps } from "svelte"
import { h } from "vue"

const drawing = fig.drawing({ label: "Sample", viewBox: [0, 0, 20, 20] }, [fig.point([10, 10])])
createElement(Fig.Figure, { drawing })
Solid.Figure({ drawing })
const props: ComponentProps<typeof Svelte.Figure> = { drawing }
h(Vue.Figure, props)

// @ts-expect-error components accept drawings, not SVG strings
createElement(Fig.Figure, { drawing: "<svg/>" })
// @ts-expect-error the Solid adapter needs a drawing or viewport and label
Solid.Figure({})
// @ts-expect-error only marks are accepted by the Svelte component
export const invalid: ComponentProps<typeof Svelte.Figure> = { drawing: 1 }
// @ts-expect-error the Vue component needs a drawing or viewport and label
export const missing: Parameters<typeof Vue.Figure>[0] = {}

const at: Fig.Point = [10, 10]
const theme: Fig.Theme = { accent: "red" }
createElement(
  Fig.ThemeProvider,
  { theme },
  createElement(
    Fig.Figure,
    { label: "Dot", viewBox: [0, 0, 20, 20] },
    createElement(Fig.Point, { at, tone: "accent" }),
  ),
)
// @ts-expect-error a portable drawing already owns the viewport
createElement(Fig.Figure, { drawing, viewBox: [0, 0, 20, 20] })
// @ts-expect-error use fill for a literal color
createElement(Fig.Point, { at, tone: "red" })
// @ts-expect-error the radial scale requires a radius
Solid.Scale({ kind: "radial", steps: 12, center: at })
// @ts-expect-error a composed figure needs an accessible label
export const unnamed: ComponentProps<typeof Svelte.Figure> = { viewBox: [0, 0, 20, 20] }
export const badTheme: InstanceType<typeof Vue.ThemeProvider>["$props"] = {
  // @ts-expect-error a Vue provider accepts a typed theme
  theme: { weight: "thick" },
}

createElement(Fig.Mark, { of: fig.point(at) })
createElement(Fig.Angle, { at, from: 0, to: 1, radius: 8, label: "57°" })
// @ts-expect-error an angle needs a label
createElement(Fig.Angle, { at, from: 0, to: 1, radius: 8 })

createElement(Fig.Path, { d: fig.circle(5, { at }) })
// @ts-expect-error a path takes SVG path data or a curve
createElement(Fig.Path, { d: [at, at] })

const along = fig.curve([at, [40, 10], [40, 30]], { open: true, fillet: 6 })
createElement(Fig.Arrow, { along, tone: "accent" })
Solid.Arrow({ along })
export const bent: ComponentProps<typeof Svelte.Arrow> = { along }
h(Vue.Arrow, { along })
// @ts-expect-error an arrow follows a curve or runs between two points
createElement(Fig.Arrow, { along, from: at, to: [40, 30] })
// @ts-expect-error an arrow follows a curve or runs between two points
Solid.Arrow({ along, to: [40, 30] })
// @ts-expect-error a guide is always straight
createElement(Fig.Guide, { along })
export const widths: number[] = [Fig, Solid, Svelte, Vue].map(({ width }) => width("30 mm"))
