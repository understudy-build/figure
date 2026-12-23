import * as fig from "@understudy-build/figure"
import * as space from "@understudy-build/figure/space"
import { blueprint } from "@understudy-build/figure/themes"

const center = [40, 35] as const
const dial = fig.drawing({ viewBox: [0, 0, 80, 70], label: "Angle" }, [
  fig.scale({ kind: "radial", center, radius: 14, steps: 24 }),
  fig.point(center),
  fig.element("circle", { attrs: { cx: 40, cy: 35, r: 30 } }),
])
const output: string = fig.toSvg(dial)
if (!output.includes('aria-label="Angle"')) throw new Error("Missing accessible name")

// @ts-expect-error a radial scale requires a center and radius
fig.scale({ kind: "radial", steps: 20, from: [0, 0], length: 60 })
// @ts-expect-error a raw SVG string cannot be inserted as a mark
fig.group([output])
fig.arrow(center, { to: [80, 30], tone: "accent", strokeWidth: 2 })
// @ts-expect-error an SVG attribute goes in attrs
fig.arrow(center, { to: [80, 30], "stroke-width": 2 })
// @ts-expect-error a measurement needs a label
fig.dimension(center, { to: [80, 30] })

const theme = { ...blueprint, weight: 1.5 } satisfies fig.Theme
fig.toSvg(dial, { theme })
// @ts-expect-error font size is numeric, in pixels
fig.toSvg(dial, { theme: { fontSize: "13px" } })

const part: space.Body = { solid: space.box([20, 20, 20]), shade: true }
const { mark, sees }: space.View = space.view(space.camera({ origin: [40, 35] }), [part])
const seen: boolean = sees([10, 10, 20])
if (!seen || !fig.toSvg(mark).includes("<path")) throw new Error("No solid in the drawing")
const framed: fig.ViewBox = fig.frame([mark], { margin: 8 })
if (!(framed[2] > 0)) throw new Error("No frame around the view")
const problems: fig.Problem[] = fig.check([mark], { viewBox: framed })
if (problems.length) throw new Error("A view without labels has no label problems")
// @ts-expect-error a frame takes a list of marks
fig.frame(mark)
// @ts-expect-error a part is a solid or a set of wires
space.view(space.camera(), [{ shade: true }])

const plate = fig.curve(
  [
    [0, 0],
    [40, 0],
    [40, 30],
    [0, 30],
  ],
  { fillet: 4 },
)
if (!fig.toSvg(fig.path(plate)).includes("A")) throw new Error("No arc in the curve")
space.extrude(plate, { depth: 4, holes: [fig.circle(5, { at: [20, 15] })] })
const route = fig.curve([center, [80, 35], [80, 60]], { open: true, fillet: 12, fit: true })
fig.arrowAlong(route, { tone: "accent" })
// @ts-expect-error a curve brings its own end
fig.arrowAlong(route, { to: [80, 30] })
const across: number = fig.width("30 mm") + 16
if (!(across > 16)) throw new Error("No width for the label")
// @ts-expect-error a step is a point or an arc, not a number
fig.curve([0, 1])
