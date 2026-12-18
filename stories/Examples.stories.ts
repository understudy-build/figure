import type { Meta, StoryObj } from "@storybook/html-vite"

import * as fig from "../src/index.ts"
import { accent, circle, fine, halo, paper, plate } from "./plate.ts"

export default { title: "Examples" } satisfies Meta

const center: fig.Point = [281, 190]
function radial(angle: number, radius: number): fig.Point {
  return fig.polar(center, { angle: (angle * fig.turn) / 360 - fig.turn / 4, radius })
}
function dial(angle: number, { steps, zoom }: { steps: number; zoom: number }): fig.Mark {
  const needle = radial(angle, 157)
  const body = [
    fig.guide([0, 190], { to: [760, 190], dashed: true }),
    fig.guide([281, 0], { to: [281, 380], dashed: true }),
    ...[174, 171, 149, 111, 85, 81, 27].map((r) =>
      circle(center, r, { stroke: r === 171 || r === 85 ? "currentColor" : fine }),
    ),
    fig.scale({
      kind: "radial",
      center,
      radius: 150,
      steps,
      major: 10,
      majorLength: 17,
      minorLength: 7,
    }),
    ...Array.from({ length: 12 }, (_, i) =>
      fig.text(String(30 * i).padStart(3, "0"), { at: radial(30 * i, 124), attrs: halo }),
    ),
    ...Array.from({ length: 12 }, (_, i) =>
      fig.guide(radial(i * 30, 29), { to: radial(i * 30, 111) }),
    ),
    ...Array.from({ length: 6 }, (_, i) => circle(radial(i * 60 + 30, 66), 6)),
    fig.path(
      "M" +
        radial(angle - 90, 7) +
        "L" +
        needle +
        "L" +
        radial(angle + 90, 7) +
        "L" +
        radial(angle + 180, 51) +
        "Z",
      { fill: accent, stroke: accent },
    ),
    circle(center, 14, { fill: paper }),
    fig.point(center, { radius: 4 }),
  ]
  return fig.drawing(
    { label: "Rotary encoder at " + angle + " degrees", viewBox: [0, 0, 760, 380] },
    [
      ...body,
      fig.detail(
        { id: "graduations", at: radial(62, 159), center: [603, 114], radius: 82, zoom },
        body,
      ),
      fig.text(zoom + "×", { at: [708, 54] }),
      fig.text(String(angle).padStart(3, "0") + "°", {
        at: [603, 260],
        attrs: { "font-size": 54, "letter-spacing": -4 },
      }),
      fig.path("M521 302H685"),
      fig.scale({ kind: "linear", from: [521, 302], length: 164, steps: 40, major: 10 }),
      fig.text(steps + " divisions", { at: [603, 343] }),
    ],
  )
}

export const RotaryEncoder: StoryObj<{ angle: number; steps: number; zoom: number }> = {
  args: { angle: 62, steps: 180, zoom: 4 },
  argTypes: {
    angle: { control: { type: "range", min: 0, max: 359 } },
    steps: { control: { type: "range", min: 60, max: 360, step: 60 } },
    zoom: { control: { type: "range", min: 2, max: 6, step: 0.5 } },
  },
  render: ({ angle, steps, zoom }) =>
    plate({
      number: "01",
      title: "Rotary encoder",
      caption:
        "The lens stays on the 62° graduation. Turn the pointer through that mark and watch the same needle cross both views.",
      control: "Rotation",
      unit: "°",
      range: [0, 359, 1],
      arg: "angle",
      value: angle,
      draw: (value) => dial(value, { steps, zoom }),
    }),
}

function stack(spread: number, { level, tilt }: { level: number; tilt: number }): fig.Mark {
  const project = fig.projection({ origin: [302, 261], x: [1, -tilt], y: [1, tilt], z: [0, -1] })
  const layers = Array.from({ length: 5 }, (_, i) => {
    const w = 143 / 2 ** i,
      h = (w * 9) / 16,
      z = spread * [0, 1.8, 3, 3.8, 4.4][i]!
    const a = project([-w, -h, z]),
      b = project([w, -h, z]),
      c = project([w, h, z]),
      d = project([-w, h, z])
    const selected = i === level
    const grid: fig.Mark[] = []
    for (let n = 1; n < 16; n++) {
      const x = w * (n / 8 - 1)
      grid.push(fig.guide(project([x, -h, z]), { to: project([x, h, z]) }))
    }
    for (let n = 1; n < 9; n++) {
      const y = h * ((n * 2) / 9 - 1)
      grid.push(fig.guide(project([-w, y, z]), { to: project([w, y, z]) }))
    }
    const row = 294 - i * 61
    return fig.group(
      [
        fig.element("polygon", {
          attrs: { points: [a, b, c, d].join(" "), fill: paper, "stroke-width": selected ? 2 : 1 },
        }),
        ...grid,
        fig.path("M" + a + "L" + c + "M" + b + "L" + d, {
          opacity: 0.55,
          attrs: { "stroke-dasharray": "3 5" },
        }),
        fig.point(c, { radius: selected ? 3.5 : 2 }),
        fig.path("M" + c + "L552 " + row + "H576"),
        fig.text("L" + i, { at: [597, row] }),
        fig.text((1920 >> i) + " × " + (1080 >> i), {
          at: [730, row],
          attrs: { "text-anchor": "end" },
        }),
      ],
      selected ? { color: accent, stroke: accent } : {},
    )
  })
  return fig.drawing(
    { label: "Five mip levels. Level " + level + " selected.", viewBox: [0, 0, 760, 400] },
    [
      fig.guide([302, 5], { to: [302, 390], dashed: true }),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((y) =>
          fig.guide(project([143 * x, 80 * y, 0]), {
            to: project([(143 * x) / 16, (80 * y) / 16, 4.4 * spread]),
            dashed: true,
          }),
        ),
      ),
      ...layers,
    ],
  )
}
export const MipPyramid: StoryObj<{ spread: number; level: number; tilt: number }> = {
  args: { spread: 50, level: 1, tilt: 0.38 },
  argTypes: {
    spread: { control: { type: "range", min: 0, max: 54 } },
    level: { control: { type: "range", min: 0, max: 4 } },
    tilt: { control: { type: "range", min: 0.2, max: 0.5, step: 0.01 } },
  },
  render: ({ spread, level, tilt }) =>
    plate({
      number: "02",
      title: "Mip pyramid",
      caption:
        "Each texture halves the width and height of the one below it. Pull the levels apart to see how they share a center.",
      control: "Separation",
      arg: "spread",
      value: spread,
      range: [0, 54, 1],
      draw: (value) => stack(value, { level, tilt }),
    }),
}
