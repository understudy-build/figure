import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, lerp } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

type V = Fig.Point3
const radius = 108
const tilt = 23.44 * degrees
const globe = space.sphere(radius, { steps: 72 })
const latitudes = [-60, -30, 0, 30, 60]
const on = (latitude: number, longitude: number, r = radius * 1.002): V => [
  r * Math.cos(latitude * degrees) * Math.cos(longitude * degrees),
  r * Math.cos(latitude * degrees) * Math.sin(longitude * degrees),
  r * Math.sin(latitude * degrees),
]
const arc = (count: number, at: (t: number) => V) =>
  Array.from({ length: count + 1 }, (_, i) => at(i / count))
const parallels = latitudes.map((latitude) => arc(72, (t) => on(latitude, t * 360)))
const meridians = Array.from({ length: 12 }, (_, i) =>
  arc(36, (t) => on(lerp(i % 3 ? -60 : -90, i % 3 ? 60 : 90, t), i * 30)),
)
const places = [
  { name: "San Francisco", at: [37.77, -122.42] },
  { name: "Helsinki", at: [60.17, 24.94] },
] as const

const unit = (v: V): V => {
  const length = Math.hypot(...v)
  return [v[0] / length, v[1] / length, v[2] / length]
}
// The shortest way over a sphere between the two cities.
const route = (() => {
  const [from, to] = places.map(({ at: [latitude, longitude] }) => unit(on(latitude, longitude)))
  const a = from!,
    b = to!
  const angle = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2])
  const points = arc(48, (t): V => {
    const p = Math.sin((1 - t) * angle) / Math.sin(angle),
      q = Math.sin(t * angle) / Math.sin(angle)
    const lift = radius * (1.004 + 0.1 * Math.sin(t * Math.PI))
    return [
      (a[0] * p + b[0] * q) * lift,
      (a[1] * p + b[1] * q) * lift,
      (a[2] * p + b[2] * q) * lift,
    ]
  })
  return { points, kilometers: 6371 * angle }
})()
// A dipole's lines follow r = L cos² of magnetic latitude. Its axis leans 9.4° from the spin axis.
const dipole = space.pose({ rotate: { x: 9.4 * degrees } })
const shells = [1.35, 1.8, 2.5, 3.6].flatMap((shell) => {
  const edge = Math.acos(Math.sqrt(1 / shell))
  return Array.from({ length: 8 }, (_, i) =>
    arc(40, (t) => {
      const latitude = lerp(-edge, edge, t)
      const r = radius * shell * Math.cos(latitude) ** 2
      const longitude = (i / 8) * Fig.turn
      return dipole([
        r * Math.cos(latitude) * Math.cos(longitude),
        r * Math.cos(latitude) * Math.sin(longitude),
        r * Math.sin(latitude),
      ])
    }),
  )
})

const middle: Fig.Point = [452, 282]

export function Field({ progress, turn }: { progress: number; turn: Turn }) {
  const spin = progress * Fig.turn
  const camera = space.camera({
    origin: middle,
    azimuth: -0.6 + turn.azimuth,
    elevation: 0.34 + turn.elevation,
    zoom: 1.28,
  })
  const lean = space.pose({ rotate: { y: tilt } })
  const earth = space.pose({ rotate: { z: spin } })
  const set = (point: V) => lean(earth(point))
  const all = (wires: readonly V[][]) => wires.map((wire) => wire.map(set))
  const cities = places.map(({ name, at }) => ({
    name,
    coordinates: at,
    at: set(on(at[0], at[1])),
  }))
  const runner = route.points[Math.floor(((progress * 4) % 1) * route.points.length)]!
  const { mark, sees } = space.view(camera, [
    { solid: globe, shade: true, pitch: 6, attrs: { opacity: 1 } },
    { wires: all([...parallels, ...meridians]), hidden: true, attrs: { opacity: 0.7 } },
    { wires: all(shells), dashed: true, attrs: { opacity: 0.42 } },
    { wires: all([route.points]), tone: "accent", hidden: true, attrs: { "stroke-width": 2 } },
    {
      wires: [
        [lean([0, 0, -radius * 1.7]), lean([0, 0, -radius])],
        [lean([0, 0, radius]), lean([0, 0, radius * 1.7])],
      ],
    },
    {
      wires: [
        [
          [0, 0, radius],
          [0, 0, radius * 1.62],
        ],
        arc(16, (t): V => [
          Math.sin(tilt * t) * radius * 1.55,
          0,
          Math.cos(tilt * t) * radius * 1.55,
        ]),
        arc(40, (t) => {
          const angle = t * 5.2 + 0.6
          return lean([Math.cos(angle) * 20, Math.sin(angle) * 20, radius * 1.22])
        }),
      ],
      attrs: { opacity: 0.8 },
    },
  ])
  const head = [5.6, 5.8].map((angle) =>
    camera.project(lean([Math.cos(angle) * 20, Math.sin(angle) * 20, radius * 1.22])),
  )
  return (
    <>
      <Fig.Mark of={mark} />
      <Fig.Arrow from={head[0]!} to={head[1]!} />
      <Heading at={[42, 42]}>DIPOLE FIELD</Heading>
      <Label at={camera.project([radius * 0.36, 0, radius * 1.62])}>{"tilt 23.44°"}</Label>
      {cities.map(({ name, coordinates: [latitude, longitude], at }, i) => {
        const [x, y] = camera.project(at)
        const visible = sees([at[0] * 1.01, at[1] * 1.01, at[2] * 1.01])
        // Each note hangs outside the globe on its city's side, and follows it around.
        const side = x >= middle[0] ? 1 : -1
        const note: Fig.Point = [
          middle[0] + side * 262,
          middle[1] + Math.max(-190, Math.min(150, (y - middle[1]) * 1.3)) + (i ? -26 : 26),
        ]
        return (
          <g key={name}>
            <circle cx={x} cy={y} r={6} strokeWidth={0.8} opacity={visible ? 1 : 0.35} />
            <Note
              at={[x, y]}
              to={note}
              title={name}
              detail={`${latitude.toFixed(2)}° N  ${Math.abs(longitude).toFixed(2)}° ${longitude < 0 ? "W" : "E"}`}
              opacity={visible ? 1 : 0.35}
            />
            <Label
              at={[note[0] + side * 8, note[1] + 27]}
              anchor={side === 1 ? "start" : "end"}
              size={9.5}
              tone={visible ? "accent" : "muted"}
            >
              {visible ? "in view" : "behind the limb"}
            </Label>
          </g>
        )
      })}
      {sees(set(runner)) ? (
        <Fig.Point at={camera.project(set(runner))} radius={3.6} tone="accent" />
      ) : null}
      <Readout
        at={[748, 386]}
        width={168}
        title="Great circle"
        rows={[
          ["Distance", `${Math.round(route.kilometers).toLocaleString("en-US")} km`],
          ["Rotation", `${(progress * 360).toFixed(1)}°`, true],
          ["Dipole axis", "9.4° off"],
          ["Shells", "L 1.35 to 3.6"],
        ]}
      />
    </>
  )
}
