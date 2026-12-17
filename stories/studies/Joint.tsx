import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { line } from "../animation/drawing"
import type { Turn } from "../animation/player"
import { degrees, lerp, wave } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

type V = Fig.Point3
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (v: V): V => {
  const length = Math.hypot(...v)
  return [v[0] / length, v[1] / length, v[2] / length]
}

// Modeled with the shaft along z, the joint at the origin and the pins along x.
const reach = 46
const fork = space.place(
  space.extrude(
    [
      [-reach - 10, 14],
      [-reach - 10, -44],
      [-reach + 4, -62],
      [reach - 4, -62],
      [reach + 10, -44],
      [reach + 10, 14],
      [reach + 4, 20],
      [reach - 4, 20],
      [reach - 8, 14],
      [reach - 8, -34],
      [reach - 18, -44],
      [-reach + 18, -44],
      [-reach + 8, -34],
      [-reach + 8, 14],
      [-reach + 4, 20],
      [-reach - 4, 20],
    ],
    { depth: 32 },
  ),
  { rotate: { x: Fig.turn / 4 }, at: [0, 16, 0] },
)
const shaft = space.lathe(
  [
    [0, -190],
    [13, -190],
    [15, -188],
    [15, -76],
    [24, -70],
    [24, -62],
    [0, -62],
  ],
  { steps: 36 },
)
const key = space.place(space.box([6, 8, 74]), { at: [0, 15, -184] })
const pin = space.place(
  space.lathe(
    [
      [0, -62],
      [8, -62],
      [9, -61],
      [9, 61],
      [8, 62],
      [0, 62],
    ],
    { steps: 24 },
  ),
  { rotate: { y: Fig.turn / 4 } },
)
const hub = space.place(space.box([30, 30, 24]), { at: [0, 0, -12] })

/** Output speed over input speed for a single joint bent by beta. */
const ratio = (angle: number, beta: number) =>
  Math.cos(beta) / (1 - Math.sin(beta) ** 2 * Math.cos(angle) ** 2)

export function Joint({ progress, turn }: { progress: number; turn: Turn }) {
  const input = progress * 2 * Fig.turn
  const beta = lerp(12, 42, wave(progress)) * degrees
  const camera = space.camera({
    origin: [326, 276],
    azimuth: -0.95 + turn.azimuth,
    elevation: 0.5 + turn.elevation,
    zoom: 1.5,
  })
  // The cross ties the two forks: its arms stay square while each follows its own shaft.
  const inward: V = [1, 0, 0]
  const outward: V = [-Math.cos(beta), Math.sin(beta), 0]
  const arm: V = [0, Math.cos(input), Math.sin(input)]
  const follower = unit(cross(outward, arm))
  const parts = [
    { pins: arm, shaft: inward, tone: "ink" as const },
    { pins: follower, shaft: outward, tone: "accent" as const },
  ].flatMap(({ pins, shaft: z, tone }): space.Part[] => {
    const axes = [pins, cross(z, pins), z] as const
    return [fork, shaft, key].map((solid) => ({
      solid: space.place(solid, { axes }),
      shade: true,
      pitch: 4,
      tone,
    }))
  })
  const frame = [arm, follower, cross(arm, follower)] as const
  const { mark } = space.view(camera, [
    ...parts,
    { solid: space.place(pin, { axes: frame }), shade: true, pitch: 3.4 },
    { solid: space.place(pin, { axes: [follower, frame[2], arm] }), shade: true, pitch: 3.4 },
    { solid: space.place(hub, { axes: frame }), shade: true, pitch: 3.4 },
    {
      wires: [
        [
          [-230, 0, 0],
          [230, 0, 0],
        ],
        [
          [0, 0, 0],
          [230 * Math.cos(beta), -230 * Math.sin(beta), 0],
        ],
      ],
      dashed: true,
      attrs: { opacity: 0.6 },
    },
    {
      wires: [
        Array.from({ length: 25 }, (_, i): V => {
          const angle = (beta * i) / 24
          return [206 * Math.cos(angle), -206 * Math.sin(angle), 0]
        }),
      ],
      tone: "accent",
    },
  ])
  const at = camera.project
  const left = 668,
    width = 240,
    base = 190
  const y = (value: number) => base - (value - 1) * 150
  const curve = Array.from({ length: 121 }, (_, i): Fig.Point => [
    left + (i / 120) * width,
    y(ratio((i / 120) * Fig.turn, beta)),
  ])
  const phase = (progress * 2) % 1
  const speed = ratio(input, beta)
  return (
    <>
      <Fig.Mark of={mark} />
      <Label at={at([214, -107 * Math.sin(beta), 0])} tone="accent">
        {`β ${(beta / degrees).toFixed(1)}°`}
      </Label>
      <Note at={at([-150, 0, 15])} to={[128, 96]} title="Input" detail="constant speed" />
      <Note
        at={at([150 * Math.cos(beta), -150 * Math.sin(beta), 15])}
        to={[520, 110]}
        title="Output"
        detail="surges twice per turn"
        tone="accent"
      />
      <Heading at={[42, 42]}>UNIVERSAL JOINT</Heading>
      <Heading at={[left, 70]}>OUTPUT SPEED / INPUT SPEED</Heading>
      <Fig.Scale
        kind="linear"
        from={[left, 262]}
        length={width}
        steps={24}
        major={6}
        majorLength={9}
        minorLength={4}
      />
      {[0.8, 1, 1.2].map((value) => (
        <g key={value}>
          <Fig.Guide from={[left, y(value)]} to={[left + width, y(value)]} dashed={value !== 1} />
          <Label at={[left - 8, y(value)]} anchor="end" size={9} tone="muted">
            {value.toFixed(1)}
          </Label>
        </g>
      ))}
      <Fig.Path d={line(curve)} tone="accent" strokeWidth={1.4} />
      <Fig.Guide from={[left + phase * width, 90]} to={[left + phase * width, 262]} opacity={0.8} />
      <Fig.Point at={[left + phase * width, y(speed)]} radius={4} tone="accent" />
      {["0°", "180°", "360°"].map((label, i) => (
        <Label key={label} at={[left + (i * width) / 2, 284]} anchor="middle" size={9} tone="muted">
          {label}
        </Label>
      ))}
      <Readout
        at={[left, 336]}
        width={width}
        title="Joint"
        rows={[
          ["Shaft angle", `${(beta / degrees).toFixed(1)}°`, true],
          ["Speed ratio", speed.toFixed(3), true],
          ["Peak", (1 / Math.cos(beta)).toFixed(3)],
          ["Trough", Math.cos(beta).toFixed(3)],
        ]}
      />
    </>
  )
}
