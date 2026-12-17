import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { phase } from "../animation/drawing"
import type { Turn } from "../animation/player"
import { Heading, Label } from "./sheet"

type V = Fig.Point3
const slab = (size: V, at: V) => space.place(space.box(size), { at })
const round = (width: number, length: number, radius: number): Fig.Point[] =>
  (
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const
  ).flatMap(([x, y], corner) =>
    Array.from({ length: 6 }, (_, i) =>
      Fig.polar([x * (width / 2 - radius), y * (length / 2 - radius)], {
        angle: ((corner + i / 5) * Fig.turn) / 4,
        radius,
      }),
    ),
  )
const grid = (nx: number, ny: number, pitch: number): Fig.Point[] =>
  Array.from({ length: nx * ny }, (_, i) => [
    ((i % nx) - (nx - 1) / 2) * pitch,
    (Math.floor(i / nx) - (ny - 1) / 2) * pitch,
  ])

const lid = space.extrude(round(196, 196, 12), { depth: 10 })
const skirt = space.extrude(round(196, 196, 12), { depth: 22, holes: [round(172, 172, 6)] })
const die = slab([74, 92, 5], [0, 0, 0])
const cores = grid(6, 8, 10.4).map(([x, y]): V[] => [
  [x - 4.2, y - 4.2, 5],
  [x + 4.2, y - 4.2, 5],
  [x + 4.2, y + 4.2, 5],
  [x - 4.2, y + 4.2, 5],
  [x - 4.2, y - 4.2, 5],
])
const stacks = [-1, 1].flatMap((x) =>
  [-1, 1].map((y) =>
    Array.from({ length: 5 }, (_, i) => slab([28, 42, 2.6], [x * 56, y * 24, i * 3.1])),
  ),
)
const interposer = slab([154, 112, 4], [0, 0, 0])
const bumps: V[][] = grid(22, 16, 6.6).map(([x, y]) => [
  [x - 0.9, y, 4],
  [x + 0.9, y, 4],
])
const substrate = space.extrude(round(196, 196, 5), { depth: 9 })
const traces: V[][] = Array.from({ length: 26 }, (_, i) => {
  const t = (i - 12.5) * 4
  return [1, -1].map((side): V[] => [
    [side * 79, t, 9],
    [side * 84, t, 9],
    [side * 92, t * 1.55, 9],
  ])
}).flat()
const ball = space.sphere(7, { steps: 12 })
const balls = grid(9, 9, 20).map(([x, y]) => space.place(ball, { at: [x, y, 0] }))

const layers = [
  { name: "Lid", detail: "nickel-plated copper", z: 190, rest: 31, half: [98, 98] },
  { name: "Memory", detail: "4 stacks, 5 high", z: 100, rest: 13, half: [70, 45] },
  { name: "Compute die", detail: "48 cores", z: 56, rest: 13, half: [37, 46] },
  { name: "Interposer", detail: "352 microbumps", z: 4, rest: 9, half: [77, 56] },
  { name: "Substrate", detail: "fan-out to 81 pads", z: -60, rest: 0, half: [98, 98] },
  { name: "Solder balls", detail: "9 × 9, 1.0 mm pitch", z: -118, rest: -7, half: [80, 80] },
] as const
type Layer = (typeof layers)[number]["name"]

export function Package({ progress, turn }: { progress: number; turn: Turn }) {
  const spread = phase(progress, [0.04, 0.42]) - phase(progress, [0.76, 0.98])
  const scan = Math.floor(progress * 160)
  const camera = space.camera({
    origin: [346, 300],
    azimuth: Math.PI / 4 + progress * 0.5 + turn.azimuth,
    elevation: 0.56 + turn.elevation,
    zoom: 1.02,
  })
  const heights = new Map(layers.map(({ name, z, rest }) => [name, rest + (z - rest) * spread]))
  const height = (layer: Layer) => heights.get(layer)!
  const on = (layer: Layer, solid: space.Solid, style: Partial<space.Body> = {}): space.Body => ({
    solid: space.place(solid, { at: [0, 0, height(layer)] }),
    shade: true,
    pitch: 4.2,
    ...style,
  })
  const wire = (layer: Layer, wires: V[][], style: Partial<space.Wire> = {}): space.Wire => ({
    wires: wires.map((points) => points.map(([x, y, z]): V => [x, y, z + height(layer)])),
    ...style,
  })
  const active = cores.filter((_, i) => (i * 7 + scan) % 11 === 0)
  const { mark } = space.view(
    camera,
    [
      on("Lid", lid),
      on("Lid", space.place(skirt, { at: [0, 0, -22] })),
      ...stacks.flat().map((solid) => on("Memory", solid)),
      on("Compute die", die, { tone: "accent" }),
      wire("Compute die", cores, { tone: "accent", attrs: { opacity: 0.45 } }),
      wire("Compute die", active, { tone: "accent", attrs: { "stroke-width": 2 } }),
      on("Interposer", interposer),
      wire("Interposer", bumps, { attrs: { opacity: 0.75 } }),
      on("Substrate", substrate),
      wire("Substrate", traces, { attrs: { opacity: 0.55 } }),
      ...balls.map((solid) => on("Solder balls", solid, { shade: false })),
      {
        wires: [
          [-98, -98],
          [98, -98],
          [98, 98],
          [-98, 98],
        ].map(([x, y]): V[] => [
          [x!, y!, height("Solder balls")],
          [x!, y!, height("Lid")],
        ]),
        dashed: true,
        attrs: { opacity: 0.5 * spread },
      },
    ],
    { light: [0.5, -0.7, 1.1] },
  )
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>2.5D PACKAGE</Heading>
      {layers.map(({ name, detail, half }, i) => {
        // Hold on to the corner of each layer that faces right.
        const start = [1, -1]
          .flatMap((x) =>
            [1, -1].map((y) => camera.project([half[0] * x, half[1] * y, height(name) + 2])),
          )
          .reduce((best, at) => (at[0] > best[0] ? at : best))
        const y = 92 + i * 70
        return (
          <g key={name} opacity={0.25 + 0.75 * spread}>
            <Fig.Path d={`M${start.join(" ")}L590 ${y}H690`} strokeWidth={0.6} opacity={0.7} />
            <Fig.Point at={start} radius={2} tone={name === "Compute die" ? "accent" : "ink"} />
            <Label at={[700, y]} size={9.5} tone="muted">
              {String(i + 1).padStart(2, "0")}
            </Label>
            <Label at={[726, y]} tone={name === "Compute die" ? "accent" : "ink"} size={12}>
              {name}
            </Label>
            <Label at={[726, y + 15]} size={9.5} tone="muted">
              {detail}
            </Label>
          </g>
        )
      })}
    </>
  )
}
