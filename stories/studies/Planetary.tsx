import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { clamp, degrees, gear, lerp, ring } from "./parts"
import { Heading, Note, Readout } from "./sheet"

// Teeth only assemble when sun and ring together divide by the number of planets.
const teeth = { sun: 18, planet: 15, ring: 48 }
const module = 5
const spacing = ((teeth.sun + teeth.planet) * module) / 2
const depth = 26

const sun = space.extrude(gear(teeth.sun, { module }), {
  depth,
  holes: [ring(15, { steps: 40 })],
})
const shaft = space.lathe(
  [
    [0, -70],
    [12, -70],
    [14, -68],
    [14, 78],
    [12, 80],
    [0, 80],
  ],
  { steps: 40 },
)
const planet = space.extrude(gear(teeth.planet, { module }), {
  depth,
  holes: [ring(11, { steps: 32 })],
})
const annulus = space.extrude(ring(142, { steps: 120 }), {
  depth,
  holes: [
    gear(teeth.ring, { module, addendum: 1.25, dedendum: 1, slack: -0.02 }),
    ...Array.from({ length: 6 }, (_, i) =>
      ring(3.6, {
        steps: 14,
        at: Fig.polar([0, 0], { angle: (i + 0.5) * 60 * degrees, radius: 133 }),
      }),
    ),
  ],
})
const spider = Array.from({ length: 72 }, (_, i): Fig.Point => {
  const angle = (i / 72) * Fig.turn
  return Fig.polar([0, 0], { angle, radius: 74 + 30 * Math.cos(3 * angle) })
})
const carrier = space.extrude(spider, { depth: 9, holes: [ring(24, { steps: 40 })] })
const pin = space.lathe(
  [
    [0, 0],
    [9.5, 0],
    [9.5, 44],
    [8, 46],
    [0, 46],
  ],
  { steps: 28 },
)

const seat = (angle: number, z: number): Fig.Point3 => [
  spacing * Math.cos(angle),
  spacing * Math.sin(angle),
  z,
]
const turns = (angle: number) => `${(((angle / Fig.turn) * 360) % 360).toFixed(1)}°`

export function Planetary({ progress, turn }: { progress: number; turn: Turn }) {
  const spread = clamp(Math.sin(progress * Fig.turn - 0.6) * 2.2)
  const ease = spread * spread * (3 - 2 * spread)
  const orbit = progress * Fig.turn
  const drive = orbit * (1 + teeth.ring / teeth.sun)
  const camera = space.camera({
    origin: [380, 290],
    azimuth: 0.6 + turn.azimuth,
    elevation: 0.72 + turn.elevation,
    zoom: 1.18 - 0.1 * ease,
  })
  const lift = {
    ring: -lerp(0, 92, ease),
    carrier: -lerp(12, 66, ease) - 14,
    sun: lerp(0, 96, ease),
  }
  const seats = [0, 1, 2].map((i) => orbit + (i / 3) * Fig.turn)
  const { mark } = space.view(
    camera,
    [
      { solid: space.place(annulus, { at: [0, 0, lift.ring] }), shade: true, pitch: 4.6 },
      {
        solid: space.place(carrier, { rotate: { z: orbit }, at: [0, 0, lift.carrier] }),
        shade: true,
        pitch: 4.6,
      },
      ...seats.flatMap((angle, i): space.Part[] => [
        { solid: space.place(pin, { at: seat(angle, lift.carrier) }) },
        {
          solid: space.place(planet, {
            rotate: { z: (-angle * (teeth.ring - teeth.planet)) / teeth.planet },
            at: seat(angle, 0),
          }),
          shade: true,
          pitch: 4.6,
          tone: i === 0 ? "accent" : "ink",
        },
      ]),
      { solid: space.place(shaft, { at: [0, 0, lift.sun] }), shade: true, pitch: 4.6 },
      {
        solid: space.place(sun, { rotate: { z: drive }, at: [0, 0, lift.sun] }),
        shade: true,
        pitch: 4.6,
      },
      {
        wires: [
          [
            [0, 0, -230],
            [0, 0, 240],
          ],
        ],
        dashed: true,
        attrs: { opacity: 0.5 },
      },
    ],
    { light: [0.35, -0.75, 1.05] },
  )
  const at = (point: Fig.Point3) => camera.project(point)
  return (
    <>
      <Fig.Mark of={mark} />
      <Note at={at([0, 0, lift.sun + 80])} to={[560, 62]} title="Sun" detail="18 teeth, driven" />
      <Note
        at={at(seat(seats[0]!, depth))}
        to={[620, 130]}
        title="Planet"
        detail="15 teeth, × 3"
        tone="accent"
      />
      <Note
        at={at([-142 * camera.right[0], -142 * camera.right[1], lift.ring + depth])}
        to={[132, 120]}
        title="Ring"
        detail="48 teeth, fixed"
      />
      <Note
        at={at(seat(seats[1]!, lift.carrier + 9))}
        to={[132, 470]}
        title="Carrier"
        detail="output"
        opacity={clamp(ease * 3 - 1)}
      />
      <Readout
        at={[760, 300]}
        title="Ratio 3.667 : 1"
        width={150}
        rows={[
          ["Sun", turns(drive), true],
          ["Carrier", turns(orbit)],
          ["Planet", turns(-(orbit * (teeth.ring - teeth.planet)) / teeth.planet)],
          ["Module", "5 mm"],
          ["Pressure angle", "20°"],
        ]}
      />
      <Heading at={[42, 42]}>EPICYCLIC GEAR TRAIN</Heading>
    </>
  )
}
