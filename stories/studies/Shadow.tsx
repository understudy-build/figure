import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, hoop, lerp } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const latitude = 48.86 * degrees
const tilt = 23.44 * degrees

/** Toward the sun from Paris, with x east, y north and z up. Hours are solar time. */
function sunAt(hour: number, declination: number): Fig.Point3 {
  const angle = (hour - 12) * 15 * degrees
  const east = -Math.cos(declination) * Math.sin(angle)
  const north =
    Math.cos(latitude) * Math.sin(declination) -
    Math.sin(latitude) * Math.cos(declination) * Math.cos(angle)
  const up =
    Math.sin(latitude) * Math.sin(declination) +
    Math.cos(latitude) * Math.cos(declination) * Math.cos(angle)
  return [east, north, up]
}

const block = (size: Fig.Point3, at: Fig.Point, z = 0) =>
  space.place(space.box(size), { at: [...at, z] })
const tower = space.extrude(
  [
    [-24, -24],
    [24, -24],
    [24, 10],
    [10, 24],
    [-24, 24],
  ],
  { depth: 150 },
)
const town = [
  space.place(tower, { at: [-20, 30, 0] }),
  block([30, 30, 14], [-20, 30], 150),
  block([54, 96, 46], [72, 6]),
  block([54, 34, 24], [72, -25], 46),
  block([96, 34, 26], [-38, -62]),
  block([34, 34, 74], [-96, 4]),
  space.place(
    space.lathe(
      [
        [0, 0],
        [26, 0],
        [26, 34],
        [0, 58],
      ],
      { steps: 48 },
    ),
    { at: [38, -92, 0] },
  ),
  space.place(
    space.lathe(
      [
        [0, 0],
        [22, 0],
        [22, 30],
        ...Array.from({ length: 9 }, (_, i): Fig.Point => {
          const angle = ((i + 1) / 10) * (Fig.turn / 4)
          return [22 * Math.cos(angle), 30 + 22 * Math.sin(angle)]
        }),
        [0, 52],
      ],
      { steps: 48 },
    ),
    { at: [-84, 78, 0] },
  ),
]
const radius = 176
const ground = space.sheet(hoop(radius, { steps: 72 }).slice(1))
const floors = Array.from({ length: 9 }, (_, i): Fig.Point3[] => {
  const z = (i + 1) * 15
  return [
    [-44, 6, z],
    [4, 6, z],
    [4, 40, z],
    [-10, 54, z],
    [-44, 54, z],
    [-44, 6, z],
  ]
})
const path = (declination: number, from: number, to: number) =>
  Array.from({ length: 49 }, (_, i): Fig.Point3 => {
    const [x, y, z] = sunAt(lerp(from, to, i / 48), declination)
    return [x * radius, y * radius, Math.max(0, z) * radius]
  }).filter(([, , z]) => z > 0)

export function Shadow({ progress, turn }: { progress: number; turn: Turn }) {
  const hour = lerp(7.2, 16.8, progress)
  const declination = 0.35 * tilt
  const light = sunAt(hour, declination)
  const camera = space.camera({
    origin: [372, 330],
    azimuth: 2.5 + turn.azimuth,
    elevation: 0.56 + turn.elevation,
    zoom: 1.45,
  })
  const at = camera.project
  const disc: Fig.Point3 = [light[0] * radius, light[1] * radius, light[2] * radius]
  const { mark } = space.view(
    camera,
    [
      { solid: ground, shade: "cast", pitch: 3.2, attrs: { "stroke-width": 1 } },
      ...town.map((solid): space.Part => ({ solid, shade: true, pitch: 4 })),
      { wires: floors, attrs: { opacity: 0.35 } },
      { wires: [path(tilt, 3, 21), path(-tilt, 3, 21)], dashed: true, attrs: { opacity: 0.55 } },
      { wires: [path(declination, 5, 19)], tone: "accent" },
      { wires: [[disc, [0, 0, 0]]], tone: "accent", dashed: true, attrs: { opacity: 0.7 } },
    ],
    { light },
  )
  const altitude = Math.asin(light[2]) / degrees
  const bearing = ((Math.atan2(light[0], light[1]) / degrees + 360) % 360).toFixed(1)
  const clock = `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.floor((hour % 1) * 60)).padStart(2, "0")}`
  return (
    <>
      <Fig.Mark of={mark} />
      {(
        [
          ["N", 0, 1],
          ["E", 1, 0],
          ["S", 0, -1],
          ["W", -1, 0],
        ] as const
      ).map(([name, x, y]) => (
        <Label key={name} at={at([x * 192, y * 192, 0])} anchor="middle" tone="muted">
          {name}
        </Label>
      ))}
      <Fig.Point at={at(disc)} radius={9} open tone="accent" />
      <Fig.Point at={at(disc)} radius={3.5} tone="accent" />
      <Note at={at([-20, 30, 164])} to={[560, 60]} title="Tower" detail="164 m to parapet" />
      <Heading at={[42, 42]}>SHADOW STUDY</Heading>
      <Readout
        at={[752, 330]}
        width={160}
        title="Paris, 20 April"
        rows={[
          ["Solar time", clock, true],
          ["Altitude", `${altitude.toFixed(1)}°`],
          ["Bearing", `${bearing}°`],
          ["Tower shadow", `${Math.round(164 / Math.tan(altitude * degrees))} m`],
          ["Declination", `${(declination / degrees).toFixed(1)}°`],
        ]}
      />
    </>
  )
}
