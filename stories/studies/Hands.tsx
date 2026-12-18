import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { clamp, degrees, each, lerp } from "./parts"
import { Heading, Label, Readout } from "./sheet"

const head = { radius: 17, z: 60 }
const neck = 9
// Where the neck meets the head, as an angle up from the bottom of the sphere.
const join = Math.asin(neck / head.radius)
/** A turned pawn: a foot, a waist that narrows to a collar, and a ball. */
const pawn = space.lathe(
  [
    [0, 0],
    [28, 0],
    [28, 5],
    [23, 10],
    ...each(9).map((i): Fig.Point => {
      const t = i / 8
      return [neck + 14 * (1 - Math.sin((t * Fig.turn) / 4)), 10 + 28 * t]
    }),
    [16, 38],
    [16, 42],
    [neck, 42],
    ...each(15).map((i): Fig.Point => {
      const angle = lerp(join, Fig.turn / 2, i / 14)
      return [i < 14 ? head.radius * Math.sin(angle) : 0, head.z - head.radius * Math.cos(angle)]
    }),
  ],
  { steps: 56 },
)
const slab = space.box([92, 92, 6])

const hands = [
  ["Lines", "line"],
  ["Crossed", "cross"],
  ["Stippled", "dot"],
  ["Following the form", "contour"],
] as const satisfies readonly (readonly [string, space.Hatch])[]
const gap = 118
const station = (i: number): Fig.Point => [(i - 1.5) * gap, 0]

const smooth = (t: number) => t * t * (3 - 2 * t)

export function Hands({ progress, turn }: { progress: number; turn: Turn }) {
  const bearing = 85 + progress * 360
  const altitude = 46
  const light: Fig.Point3 = [
    Math.cos(altitude * degrees) * Math.cos(bearing * degrees),
    Math.cos(altitude * degrees) * Math.sin(bearing * degrees),
    Math.sin(altitude * degrees),
  ]
  // Even lines at both ends of the loop, so it closes.
  const fade =
    0.9 * smooth(clamp((progress - 0.08) / 0.17)) * (1 - smooth(clamp((progress - 0.82) / 0.14)))
  const camera = space.camera({
    origin: [486, 322],
    azimuth: 0.92 + turn.azimuth,
    elevation: 0.42 + turn.elevation,
    zoom: 1.62,
    distance: 620,
  })
  const { mark } = space.view(
    camera,
    hands.flatMap(([, hatch], i): space.Part[] => {
      const at: Fig.Point3 = [...station(i), 0]
      return [
        { solid: space.place(slab, { at: [at[0], at[1], -6] }), shade: true, hatch, pitch: 3.4 },
        { solid: space.place(pawn, { at }), shade: true, hatch, pitch: 3.4, weight: 1.15 },
      ]
    }),
    { light, fade },
  )
  return (
    <>
      <Fig.Mark of={mark} />
      {hands.map(([name], i) => {
        const [x, y] = station(i)
        // Whichever corner of the slab is lowest on the page, so the name stays under it.
        const corner = [-46, 46]
          .flatMap((dx) => [-46, 46].map((dy) => camera.project([x + dx, y + dy, -6])))
          .reduce((low, next) => (next[1] > low[1] ? next : low))
        return (
          <Label key={name} at={[corner[0], corner[1] + 18]} anchor="middle" tone="muted">
            {name}
          </Label>
        )
      })}
      <Heading at={[42, 42]}>FOUR HANDS</Heading>
      <Readout
        at={[760, 60]}
        width={158}
        title="One light, four hands"
        rows={[
          ["Light bearing", `${Math.round(bearing % 360)}°`, true],
          ["Light altitude", `${altitude}°`],
          ["Fade with depth", fade.toFixed(2)],
        ]}
      />
    </>
  )
}
