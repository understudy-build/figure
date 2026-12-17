import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, ring } from "./parts"
import { Heading, Label, Note } from "./sheet"

type V = Fig.Point3
const cylinders = 5
const crank = 23
const rodLength = 78
const bore = 21
const spread = Fig.turn / cylinders
const direction = (i: number) => i * spread + Fig.turn / 4

// Each part is modeled along z, then laid out along its cylinder.
const outward = (angle: number): readonly [V, V, V] => [
  [-Math.sin(angle), Math.cos(angle), 0],
  [0, 0, 1],
  [Math.cos(angle), Math.sin(angle), 0],
]
const barrel = space.lathe(
  [
    [bore, 52],
    [bore + 5, 52],
    [bore + 5, 66],
    ...Array.from({ length: 5 }, (_, i) => 68 + i * 11).flatMap((z): Fig.Point[] => [
      [bore + 5, z],
      [bore + 14, z],
      [bore + 14, z + 4],
      [bore + 5, z + 4],
    ]),
    [bore + 5, 124],
    [bore + 12, 126],
    [bore + 12, 140],
    [6, 146],
    [6, 134],
    [bore, 130],
  ],
  { ring: true, steps: 28 },
)
const open: space.Plane = { normal: [0, 0, 1], offset: 0.2 }
const barrels = Array.from({ length: cylinders }, (_, i) =>
  space.cut(space.place(barrel, { axes: outward(direction(i)) }), open),
)
const crankcase = space.cut(
  space.lathe(
    [
      [0, -30],
      [52, -30],
      [58, -24],
      [58, 24],
      [52, 24],
      [52, -22],
      [0, -22],
    ],
    { steps: 48 },
  ),
  open,
)
const piston = space.lathe(
  [
    [0, 14],
    [bore - 1, 14],
    [bore - 1, 10],
    [bore - 3, 10],
    [bore - 3, 7],
    [bore - 1, 7],
    [bore - 1, -14],
    [bore - 4, -14],
    [bore - 4, 4],
    [0, 4],
  ],
  { steps: 28 },
)
const link = space.extrude(
  [
    ...Array.from({ length: 13 }, (_, i) =>
      Fig.polar([0, 0], {
        angle: 0.3 + Fig.turn / 4 + (i / 12) * (Fig.turn / 2 - 0.6),
        radius: 11,
      }),
    ),
    ...Array.from({ length: 11 }, (_, i) =>
      Fig.polar([rodLength, 0], {
        angle: -Fig.turn / 4 + (i / 10) * (Fig.turn / 2),
        radius: 6,
      }),
    ),
  ],
  { depth: 5, holes: [ring(3.4, { steps: 16, at: [rodLength, 0] })] },
)
const web = space.extrude(
  [
    ...Array.from({ length: 9 }, (_, i) =>
      Fig.polar([crank, 0], { angle: -1.1 + (i / 8) * 2.2, radius: 12 }),
    ),
    ...Array.from({ length: 15 }, (_, i) =>
      Fig.polar([0, 0], { angle: 1.9 + (i / 14) * (Fig.turn - 3.8), radius: 36 }),
    ),
  ],
  { depth: 7 },
)
const rod = (radius: number, low: number, high: number) =>
  space.lathe(
    [
      [0, low],
      [radius, low],
      [radius, high],
      [0, high],
    ],
    { steps: 24 },
  )
const pin = rod(7.5, -12, 20)
const journal = rod(13, -70, -8)
const strokes = ["Intake", "Compression", "Power", "Exhaust"] as const

export function Radial({ progress, turn }: { progress: number; turn: Turn }) {
  const shaft = progress * 2 * Fig.turn + Fig.turn / 4
  const camera = space.camera({
    origin: [330, 288],
    azimuth: -Fig.turn / 4 + 0.42 + turn.azimuth,
    elevation: 0.96 + turn.elevation,
    zoom: 1.5,
  })
  const pinAt: V = [crank * Math.cos(shaft), crank * Math.sin(shaft), 0]
  const banks = Array.from({ length: cylinders }, (_, i) => {
    const angle = direction(i)
    const lead = shaft - angle
    const height =
      crank * Math.cos(lead) + Math.sqrt(rodLength ** 2 - (crank * Math.sin(lead)) ** 2)
    const wrist: V = [height * Math.cos(angle), height * Math.sin(angle), 0]
    const heading = Math.atan2(wrist[1] - pinAt[1], wrist[0] - pinAt[0])
    // Two turns make a cycle. Firing every second cylinder spaces the pulses evenly.
    const fired = ((i * 3) % cylinders) / cylinders
    const turns = (shaft - Fig.turn / 4) / Fig.turn / 2
    const phase = (((turns - fired) % 1) + 1.5) % 1
    return {
      i,
      angle,
      height,
      heading,
      wrist,
      phase,
      stroke: strokes[Math.floor(phase * 4)]!,
    }
  })
  const { mark } = space.view(
    camera,
    [
      { solid: crankcase, shade: true, pitch: 4 },
      ...barrels.map((solid): space.Part => ({ solid, shade: true, pitch: 5 })),
      ...banks.flatMap(({ angle, height, heading, stroke, i }): space.Part[] => [
        {
          solid: space.place(piston, {
            axes: outward(angle),
            at: [height * Math.cos(angle), height * Math.sin(angle), 0],
          }),
          shade: true,
          pitch: 4,
          tone: stroke === "Power" ? "accent" : "ink",
        },
        {
          solid: space.place(link, {
            rotate: { z: heading },
            at: [pinAt[0], pinAt[1], -10 + i * 5.4],
          }),
          tone: stroke === "Power" ? "accent" : "ink",
        },
      ]),
      { solid: space.place(web, { rotate: { z: shaft }, at: [0, 0, -18] }), shade: true, pitch: 4 },
      { solid: space.place(pin, { at: [pinAt[0], pinAt[1], 0] }), shade: true, pitch: 4 },
      { solid: journal },
    ],
    { light: [-0.5, -0.35, 1.2] },
  )
  const left = 660
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>RADIAL ENGINE</Heading>
      {banks.map(({ angle, i }) => (
        <Label
          key={i}
          at={camera.project([176 * Math.cos(angle), 176 * Math.sin(angle), 0])}
          anchor="middle"
        >
          {i + 1}
        </Label>
      ))}
      <Note
        at={camera.project([crank * Math.cos(shaft), crank * Math.sin(shaft), 20])}
        to={[548, 470]}
        title="Crankpin"
        detail="one throw, five rods"
      />
      <Heading at={[left, 70]}>FOUR-STROKE CYCLE / 720°</Heading>
      {banks.map(({ i, phase, stroke, height }) => {
        const y = 112 + i * 62
        const trace = Array.from({ length: 61 }, (_, k): string => {
          const lead = ((k / 60) * 2 + 1) * Fig.turn
          const h =
            crank * Math.cos(lead) + Math.sqrt(rodLength ** 2 - (crank * Math.sin(lead)) ** 2)
          return `${(left + 16 + k * 3.9).toFixed(1)} ${(y + 12 - (h - rodLength) * 0.55).toFixed(1)}`
        })
        const x = left + 16 + phase * 234
        return (
          <g key={i}>
            <Label at={[left, y + 12]} anchor="middle">
              {i + 1}
            </Label>
            <rect
              x={left + 16 + 117}
              y={y - 5}
              width={58.5}
              height={34}
              fill="var(--accent)"
              fillOpacity={stroke === "Power" ? 0.3 : 0.1}
              stroke="none"
            />
            {[0, 1, 2, 3, 4].map((k) => (
              <Fig.Guide
                key={k}
                from={[left + 16 + k * 58.5, y - 5]}
                to={[left + 16 + k * 58.5, y + 29]}
              />
            ))}
            <Fig.Path d={"M" + trace.join("L")} strokeWidth={0.9} />
            <Fig.Point
              at={[x, y + 12 - (height - rodLength) * 0.55]}
              radius={3.4}
              tone={stroke === "Power" ? "accent" : "ink"}
            />
          </g>
        )
      })}
      {strokes.map((name, k) => (
        <Label
          key={name}
          at={[left + 16 + (k + 0.5) * 58.5, 418]}
          anchor="middle"
          size={8.5}
          tone={name === "Power" ? "accent" : "muted"}
        >
          {name}
        </Label>
      ))}
      <Label at={[left + 16, 462]} size={10} tone="muted">
        {`Firing order 1 3 5 2 4, crank ${((shaft / degrees - 90) % 720).toFixed(0)}°`}
      </Label>
    </>
  )
}
