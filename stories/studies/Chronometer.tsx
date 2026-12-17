import * as fig from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { clamp, degrees, lerp, wave } from "./parts"
import { Heading, Note, Readout } from "./sheet"

type V = Fig.Point3
const width = 220,
  side = 10,
  height = 120
const pivot: V = [0, 0, 96]
const hinge: V = [0, width / 2, height]

const square = (half: number): Fig.Point[] => [
  [-half, -half],
  [half, -half],
  [half, half],
  [-half, half],
]
const walls = space.extrude(square(width / 2), { depth: height, holes: [square(width / 2 - side)] })
const floor = space.box([width - 2 * side, width - 2 * side, side])
// The lid turns about the x axis, so it is built with its hinge on that axis.
const lid = space.place(space.box([width, width, 12]), { at: [0, -width / 2, 0] })
const ring = space.lathe(
  [
    [84, -4],
    [92, -4],
    [92, 4],
    [84, 4],
  ],
  { ring: true, steps: 72 },
)
// A brass bowl with a bezel that stands 6 above the dial, so low views lose the far rim.
const bowl = space.lathe(
  [
    [0, -44],
    [28, -42],
    [50, -33],
    [64, -20],
    [71, -6],
    [73, 6],
    [74, 12],
    [74, 20],
    [65, 20],
    [65, 14],
    [0, 14],
  ],
  { steps: 96 },
)
const dialHeight = 14
/** A pin along x from one radius to another, for a pivot. */
const pin = (from: number, to: number) =>
  space.place(
    space.lathe(
      [
        [0, from],
        [3.5, from],
        [3.5, to],
        [0, to],
      ],
      { steps: 16 },
    ),
    { rotate: { y: Fig.turn / 4 } },
  )
const ringPins = [pin(92, 100), space.place(pin(92, 100), { rotate: { z: Math.PI } })]
const bowlPins = [Math.PI / 2, -Math.PI / 2].map((z) => space.place(pin(72, 86), { rotate: { z } }))

const turnX = (a: number, [x, y, z]: V): V => [
  x,
  y * Math.cos(a) - z * Math.sin(a),
  y * Math.sin(a) + z * Math.cos(a),
]
const turnY = (b: number, [x, y, z]: V): V => [
  x * Math.cos(b) + z * Math.sin(b),
  y,
  -x * Math.sin(b) + z * Math.cos(b),
]
const plus = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
/** A pose from a rotation of the three axes, with a local origin carried along. */
const frame = (rotate: (v: V) => V, { at, origin = [0, 0, 0] }: { at: V; origin?: V }) => ({
  axes: [rotate([1, 0, 0]), rotate([0, 1, 0]), rotate([0, 0, 1])] as const,
  at: plus(at, rotate(origin)),
})

const roman = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"]
const hours = roman.map((numeral, i) => {
  const [x, y] = Fig.polar([0, 0], { angle: (i / 12) * Fig.turn - Fig.turn / 4, radius: 43 })
  // Each numeral stands on a radius, its foot toward the center.
  return fig.text(numeral, {
    at: [x, y],
    attrs: { "font-size": 7.5, transform: `rotate(${i * 30} ${x} ${y})` },
  })
})
/** Ticks along an arc above a small center, for the hours left to run. */
const reserve = (() => {
  const center: Fig.Point = [0, -20]
  const ticks = Array.from({ length: 15 }, (_, i) => {
    const angle = (-150 + (i / 14) * 120) * degrees
    const at = (radius: number) => Fig.polar(center, { angle, radius }).join(" ")
    return `M${at(12)}L${at(i % 7 === 0 ? 15.5 : 14)}`
  }).join("")
  const [from, to] = [-150, -30].map((angle) =>
    Fig.polar(center, { angle: angle * degrees, radius: 12 }).join(" "),
  )
  return [
    fig.path(`M${from}A12 12 0 0 1 ${to}` + ticks),
    ...[0, 28, 56].map((hour, i) => {
      const at = Fig.polar(center, { angle: (-150 + i * 60) * degrees, radius: 19.5 })
      return fig.text(String(hour), { at, attrs: { "font-size": 3.6 } })
    }),
    fig.text("UP AND DOWN", { at: [0, -14.5], attrs: { "font-size": 2.8 } }),
  ]
})()
const seconds = [
  fig.scale({
    kind: "radial",
    center: [0, 24],
    radius: 12,
    steps: 60,
    major: 5,
    minorLength: 1.4,
    majorLength: 2.6,
  }),
  fig.point([0, 24], { radius: 12, open: true, attrs: { fill: "none" } }),
  ...[60, 20, 40].map((value, i) =>
    fig.text(String(value), {
      at: Fig.polar([0, 24], { angle: -Fig.turn / 4 + (i * Fig.turn) / 3, radius: 7.6 }),
      attrs: { "font-size": 3.2 },
    }),
  ),
]
const dial = [
  fig.point([0, 0], { radius: 58, open: true, attrs: { fill: "none" } }),
  fig.point([0, 0], { radius: 51, open: true, attrs: { fill: "none", opacity: 0.7 } }),
  fig.scale({
    kind: "radial",
    center: [0, 0],
    radius: 51,
    steps: 60,
    minorLength: 3,
    majorLength: 7,
  }),
  ...hours,
  ...reserve,
  ...seconds,
  fig.text("T. ARDEN & SONS", { at: [0, 9.5], attrs: { "font-size": 3.2 } }),
]

/** Hands point to 12 in their own coordinates and turn clockwise by degrees. */
const hand = (d: string, { turn, at = [0, 0] }: { turn: number; at?: Fig.Point }) =>
  fig.path(d, { transform: `translate(${at.join(" ")}) rotate(${turn})` })
// The spade has a pierced eye, which an even-odd fill leaves open.
const spade =
  "M-1.4 7L-1.4 -15C-5.6 -17 -5.6 -23 0 -29C5.6 -23 5.6 -17 1.4 -15L1.4 7Z" +
  "M0 -26C-2.6 -23 -2.6 -19.5 0 -18C2.6 -19.5 2.6 -23 0 -26Z"

const plaque = [
  fig.path("M-34 -16h68v32h-68z"),
  fig.path("M-31 -13h62v26h-62z", { opacity: 0.5 }),
  fig.text("No 412", { at: [0, -3], attrs: { "font-size": 10 } }),
  fig.text("T. ARDEN & SONS", { at: [0, 7.5], attrs: { "font-size": 4.6 } }),
]
// The maker's card pasted inside the lid, read once the lid is up.
const card = [
  fig.path("M-76 -52h152v104h-152z"),
  fig.path("M-72 -48h144v96h-144z", { opacity: 0.5 }),
  fig.text("T. ARDEN & SONS", { at: [0, -34], attrs: { "font-size": 11 } }),
  fig.text("TWO-DAY MARINE CHRONOMETER", { at: [0, -21], attrs: { "font-size": 5.6 } }),
  fig.path("M-56 -12h112", { opacity: 0.5 }),
  ...[
    ["Number", "412"],
    ["Beat", "½ second"],
    ["Rate", "+0.4 s a day"],
    ["Wind", "daily at noon"],
  ].flatMap(([name, value], i) => [
    fig.text(name!, { at: [-56, 1 + i * 11], attrs: { "font-size": 6, "text-anchor": "start" } }),
    fig.text(value!, { at: [56, 1 + i * 11], attrs: { "font-size": 6, "text-anchor": "end" } }),
  ]),
]

const ease = (t: number) => clamp(t) * clamp(t) * (3 - 2 * clamp(t))
const seconds0 = 31,
  film = 16

/** Ten past ten, give or take, to the half second. */
const clock = (value: number) => {
  const whole = Math.floor(value)
  return `10:${String(9 + Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}.${value % 1 ? 5 : 0}`
}

export function Chronometer({ progress, turn }: { progress: number; turn: Turn }) {
  const open = (ease((progress - 0.06) / 0.2) - ease((progress - 0.84) / 0.13)) * 104 * degrees
  const sea = ease((progress - 0.3) / 0.12) - ease((progress - 0.7) / 0.12)
  const time = progress * film
  const roll = sea * 9 * degrees * Math.sin((time / 5.2) * Fig.turn)
  const pitch = sea * 5 * degrees * Math.sin((time / 3.7) * Fig.turn + 1)
  const close = ease((progress - 0.26) / 0.18) - ease((progress - 0.72) / 0.16)
  const camera = space.camera({
    origin: [lerp(330, 345, close), lerp(356, 300, close)],
    target: [0, 0, lerp(70, 110, close)],
    azimuth: -1.02 + 0.24 * wave(progress) + turn.azimuth,
    elevation: lerp(0.64, 1.02, close) + turn.elevation,
    zoom: lerp(0.95, 1.5, close),
  })

  const tilt = (v: V) => turnX(roll, turnY(pitch, v))
  const swing = (v: V) => turnX(roll, v)
  const hinged = (v: V) => turnX(-open, v)
  const face = frame(tilt, { at: pivot, origin: [0, 0, dialHeight] })
  // A marine chronometer beats half seconds, so the hand jumps twice a second.
  const beat = Math.floor((seconds0 + time) * 2) / 2
  const minute = 9 + beat / 60
  const hands = fig.group(
    [
      hand(spade, { turn: ((10 + minute / 60) / 12) * 360 }),
      hand("M-1.2 9L-0.7 -44L0 -50L0.7 -44L1.2 9Z", { turn: minute * 6 }),
      hand("M-0.35 2L0 -11.5L0.35 2Z", { turn: lerp(-60, 60, 38.6 / 56), at: [0, -20] }),
      fig.point([0, -20], { radius: 1.1 }),
      fig.group(
        [
          hand("M-0.3 3.5L0 -11L0.3 3.5Z", { turn: beat * 6, at: [0, 24] }),
          fig.point([0, 24], { radius: 1 }),
        ],
        { tone: "accent" },
      ),
      fig.point([0, 0], { radius: 2.4 }),
    ],
    { fill: "currentColor", stroke: "none" },
  )
  const fine = { "stroke-width": 0.6 }
  const dimension = { "stroke-width": 0.7, "font-size": 8 }
  const right = {
    axes: [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ] as const,
    at: [width / 2, 0, 0] as V,
  }
  const front = {
    axes: [
      [1, 0, 0],
      [0, 0, 1],
      [0, -1, 0],
    ] as const,
    at: [0, -width / 2, 0] as V,
  }

  const { mark, sees } = space.view(
    camera,
    [
      { solid: walls, shade: true, pitch: 4.5 },
      { solid: floor, shade: "cast", pitch: 4.5 },
      ...ringPins.map((solid): space.Part => ({
        solid: space.place(solid, frame(swing, { at: pivot })),
      })),
      { solid: space.place(ring, frame(swing, { at: pivot })), shade: true, pitch: 3.5 },
      ...bowlPins.map((solid): space.Part => ({
        solid: space.place(solid, frame(tilt, { at: pivot })),
      })),
      { solid: space.place(bowl, frame(tilt, { at: pivot })), shade: true, pitch: 3.5 },
      { solid: space.place(lid, frame(hinged, { at: hinge })), shade: true, pitch: 4.5 },
      space.surface([...dial, hands], { ...face, attrs: fine }),
      space.surface(plaque, {
        ...frame(hinged, { at: hinge, origin: [0, -width / 2, 12] }),
        attrs: fine,
      }),
      space.surface(card, {
        axes: [hinged([1, 0, 0]), hinged([0, -1, 0]), hinged([0, 0, -1])],
        at: plus(hinge, hinged([0, -width / 2, 0])),
        attrs: fine,
      }),
      space.surface(
        [
          fig.dimension([-width / 2, 0], { to: [width / 2, 0], label: "220", offset: 20 }),
          fig.dimension([-width / 2, 0], { to: [-width / 2, -height], label: "120", offset: -20 }),
        ],
        {
          ...front,
          // The close view crops the box, so its dimensions step aside.
          attrs: { ...dimension, opacity: 1 - close },
        },
      ),
      ...(open > 2 * degrees
        ? [
            space.surface(
              [
                fig.angle([width / 2, -height], {
                  from: -Math.PI,
                  to: open - Math.PI,
                  radius: 64,
                  label: `${(open / degrees).toFixed(0)}°`,
                }),
              ],
              {
                ...right,
                tone: "accent",
                attrs: dimension,
              },
            ),
          ]
        : []),
    ],
    { light: [-0.45, -0.7, 1] },
  )

  const at = camera.project
  const dialPoint = (x: number, y: number) => space.pose(face)([x, -y, 0])
  const level = Math.acos(tilt([0, 0, 1])[2]) / degrees
  const seen = (point: V) => (sees(point) ? 1 : 0)
  const reserveAt = dialPoint(0, -20)
  const secondsAt = dialPoint(0, 24)
  const cardAt = plus(hinge, hinged([-60, -width / 2 - 30, -1]))
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>MARINE CHRONOMETER</Heading>
      <Note
        at={at(secondsAt)}
        to={[612, 476]}
        title="Small seconds"
        detail="beats half seconds"
        tone="accent"
        opacity={seen(secondsAt)}
      />
      <Note
        at={at(reserveAt)}
        to={[612, 420]}
        title="Up and down"
        detail="hours left to run"
        opacity={seen(reserveAt)}
      />
      <Note
        at={at(cardAt)}
        to={[150, 96]}
        title="Maker's card"
        detail="inside the lid"
        opacity={open > 60 * degrees ? seen(cardAt) * (1 - close) : 0}
      />
      <Readout
        at={[712, 92]}
        width={206}
        title="Movement"
        rows={[
          ["Time", clock(seconds0 + Math.floor(time * 2) / 2), true],
          ["Beat", "½ second"],
          ["Up and down", "38.6 h"],
        ]}
      />
      <Readout
        at={[712, 206]}
        width={206}
        title="Gimbals"
        rows={[
          ["Ring", `${(roll / degrees).toFixed(1)}°`, true],
          ["Bowl", `${(pitch / degrees).toFixed(1)}°`, true],
          ["Dial off level", `${level.toFixed(1)}°`, true],
        ]}
      />
      <Readout
        at={[712, 320]}
        width={206}
        title="Box"
        rows={[
          ["Lid", `${(open / degrees).toFixed(0)}°`, true],
          ["Outside", "220 × 220 × 132"],
          ["Bezel", "Ø 148"],
        ]}
      />
    </>
  )
}
