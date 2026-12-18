import type { Meta, StoryObj } from "@storybook/html-vite"

import * as fig from "../src/index.ts"
import { accent, circle, fine, halo, paper, plate } from "./plate.ts"

export default { title: "Primitives" } satisfies Meta

function wheel(diameter: number, offset: number): fig.Mark {
  const c: fig.Point = [364, 177],
    r = diameter / 2
  const edge = (angle: number, radius: number) =>
    fig.polar(c, { angle: (angle * fig.turn) / 360, radius })
  const hole = edge(-45, r * 0.69)
  const left = edge(180, r),
    right = edge(0, r)
  return fig.drawing(
    { label: "Circular flange, diameter " + diameter + " mm", viewBox: [0, 0, 760, 400] },
    [
      fig.guide([0, 177], { to: [760, 177], dashed: true }),
      fig.guide([364, 0], { to: [364, 400], dashed: true }),
      ...[r, r - 6, r * 0.47, r * 0.37].map((radius) => circle(c, radius)),
      circle(c, r * 0.69, { "stroke-dasharray": "4 5", stroke: fine }),
      ...Array.from({ length: 8 }, (_, i) => {
        const p = edge(i * 45, r * 0.69)
        return fig.group([circle(p, r * 0.088), circle(p, r * 0.115, { stroke: fine })])
      }),
      ...[0, 45, 90, 135].map((angle) =>
        fig.guide(edge(angle, r + 15), { to: edge(angle + 180, r + 15), dashed: true }),
      ),
      fig.point(c),
      fig.dimension(left, { to: right, label: "Ø " + diameter + " mm", offset: r + offset }),
      fig.leader(hole, { to: [556, 64], label: "8 × Ø " + (r * 0.176).toFixed(1) }),
      fig.leader(edge(205, r * 0.37), { to: [176, 90], label: "Bore" }),
      fig.leader(edge(25, r - 3), { to: [568, 222], label: "Rim" }),
    ],
  )
}
export const Dimensions: StoryObj<{ diameter: number; offset: number }> = {
  args: { diameter: 256, offset: 36 },
  argTypes: {
    diameter: { control: { type: "range", min: 160, max: 300, step: 2 } },
    offset: { control: { type: "range", min: 18, max: 55 } },
  },
  render: ({ diameter, offset }) =>
    plate({
      number: "03",
      title: "Dimensions and leaders",
      caption:
        "Change the flange diameter. Both ends of the dimension line track the rim and the hole callout follows its center.",
      arg: "diameter",
      value: diameter,
      range: [160, 300, 2],
      unit: " mm",
      control: "Diameter",
      draw: (value) => wheel(value, offset),
    }),
}

const amplitude = (x: number) =>
  243 - 52 * Math.sin(x / 28) * Math.cos(x / 73) - 9 * Math.sin(x / 5)
function signal(position: number, zoom: number): fig.Mark {
  const focus: fig.Point = [position, amplitude(position)]
  const trace = Array.from({ length: 681 }, (_, i) => [i + 40, amplitude(i + 40)])
  const graph = [
    ...Array.from({ length: 5 }, (_, i) =>
      fig.guide([40, 183 + i * 30], { to: [720, 183 + i * 30], dashed: i !== 2 }),
    ),
    ...Array.from({ length: 18 }, (_, i) =>
      fig.guide([40 + i * 40, 178], { to: [40 + i * 40, 321] }),
    ),
    fig.path("M" + trace.join("L"), { "stroke-width": 1.4 }),
    fig.point(focus, { attrs: { fill: accent } }),
    fig.scale({ kind: "linear", from: [40, 321], length: 680, steps: 170, major: 10 }),
    fig.path("M40 321H720"),
  ]
  return fig.drawing(
    { label: "Signal detail at sample " + (position - 40), viewBox: [0, 0, 760, 380] },
    [
      ...graph,
      fig.detail({ id: "signal", at: focus, center: [380, 90], radius: 76, zoom }, graph),
      fig.text(zoom + "×", { at: [479, 42] }),
      fig.text("t = " + (position - 40), { at: [position, 356], attrs: halo }),
    ],
  )
}
export const Magnifier: StoryObj<{ sample: number; zoom: number }> = {
  args: { sample: 453, zoom: 3 },
  argTypes: {
    sample: { control: { type: "range", min: 30, max: 650 } },
    zoom: { control: { type: "range", min: 2, max: 6, step: 0.5 } },
  },
  render: ({ sample, zoom }) =>
    plate({
      number: "04",
      title: "Magnified detail",
      caption:
        "Slide the sample along the signal. Both views use the same path and point. Only the transform and the circular clip change.",
      control: "Sample",
      range: [30, 650, 1],
      arg: "sample",
      value: sample,
      draw: (value) => signal(value + 40, zoom),
    }),
}

function scales(steps: number, major: number): fig.Mark {
  const center: fig.Point = [205, 164]
  return fig.drawing(
    { label: steps + " intervals on a circle and a line", viewBox: [0, 0, 760, 350] },
    [
      fig.guide([0, 164], { to: [407, 164], dashed: true }),
      fig.guide([205, 0], { to: [205, 350], dashed: true }),
      circle(center, 125),
      circle(center, 95, { stroke: fine }),
      fig.scale({
        kind: "radial",
        steps,
        major,
        center,
        radius: 103,
        majorLength: 20,
        minorLength: 9,
      }),
      fig.text(String(steps), { at: [205, 154], attrs: { ...halo, "font-size": 36 } }),
      fig.text("ticks", { at: [205, 191], attrs: halo }),
      fig.path("M415 164H705"),
      fig.scale({
        kind: "linear",
        from: [415, 164],
        length: 290,
        steps,
        major,
        majorLength: 23,
        minorLength: 10,
      }),
      fig.dimension([415, 164], { to: [705, 164], offset: -58, label: steps + " intervals" }),
      fig.text(steps + 1 + " ticks", { at: [560, 224] }),
    ],
  )
}
export const Scales: StoryObj<{ steps: number; major: number }> = {
  args: { steps: 60, major: 5 },
  argTypes: {
    steps: { control: { type: "range", min: 8, max: 144 } },
    major: { control: { type: "range", min: 2, max: 12 } },
  },
  render: ({ steps, major }) =>
    plate({
      number: "05",
      title: "Linear and radial scales",
      caption:
        "A straight scale includes both endpoints. On a dial the final tick coincides with the first, so Figure draws it once.",
      control: "Intervals",
      range: [8, 144, 1],
      arg: "steps",
      value: steps,
      draw: (value) => scales(value, major),
    }),
}

const face = (points: readonly fig.Point[], color: string) =>
  fig.element("polygon", { attrs: { points: points.join(" "), fill: color, "fill-opacity": 0.88 } })
function cube(angle: number, height: number): fig.Mark {
  const a = (angle * fig.turn) / 360
  const project = fig.projection({
    origin: [340, 231],
    x: [Math.cos(a), -Math.sin(a) * 0.52],
    y: [Math.sin(a), Math.cos(a) * 0.52],
  })
  const plane = (z: number) =>
    [
      project([-108, -108, z]),
      project([108, -108, z]),
      project([108, 108, z]),
      project([-108, 108, z]),
    ] as const
  const [a0, b0, c0, d0] = plane(0)
  const top = plane(height)
  const [a1, , c1, d1] = top
  const axis = (point: fig.Point, name: string) =>
    fig.group(
      [
        fig.arrow(project([0, 0, 0]), { to: point }),
        fig.text(name, { at: [point[0] + 10, point[1] - 10], attrs: halo }),
      ],
      { color: accent, stroke: accent },
    )
  return fig.drawing(
    { label: "Parallel projection rotated " + angle + " degrees", viewBox: [0, 0, 760, 405] },
    [
      ...Array.from({ length: 17 }, (_, i) => {
        const t = (i - 8) * 36
        return fig.group([
          fig.guide(project([-288, t, 0]), { to: project([288, t, 0]) }),
          fig.guide(project([t, -288, 0]), { to: project([t, 288, 0]) }),
        ])
      }),
      fig.path("M" + a0 + "L" + b0 + "L" + c0 + "M" + b0 + "L" + top[1], {
        "stroke-dasharray": "3 5",
      }),
      face([a0, d0, d1, a1], paper),
      face([d0, c0, c1, d1], fine),
      face(top, paper),
      axis(project([220, 0, 0]), "x"),
      axis(project([0, 220, 0]), "y"),
      axis(project([0, 0, 190]), "z"),
      fig.leader(c1, { to: [590, 121], label: "Vertex" }),
    ],
  )
}
export const Projection: StoryObj<{ angle: number; height: number }> = {
  args: { angle: 32, height: 111 },
  argTypes: {
    angle: { control: { type: "range", min: 0, max: 90 } },
    height: { control: { type: "range", min: 50, max: 140 } },
  },
  render: ({ angle, height }) =>
    plate({
      number: "06",
      title: "Parallel projection",
      caption:
        "Rotate the two ground axes. The grid, vertices and leader all use one projection from model coordinates to the page.",
      control: "Azimuth",
      unit: "°",
      range: [0, 90, 1],
      arg: "angle",
      value: angle,
      draw: (value) => cube(value, height),
    }),
}
