import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { line } from "../animation/drawing"
import type { Turn } from "../animation/player"
import { degrees, ring } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const slots = 6
const distance = 130
const half = Math.PI / slots
const crank = distance * Math.sin(half)
const rim = distance * Math.cos(half)
const pinRadius = 7.5
const lock = crank - pinRadius - 8

// One sector of the wheel: down one side of a slot, round its end, back up, then along the arc
// that rides on the locking disc.
const sector = (() => {
  const depth = distance - crank - 3
  const points: Fig.Point[] = []
  const w = pinRadius + 0.6
  points.push([rim - 1, -w], [depth, -w])
  for (let i = 1; i < 8; i++)
    points.push(
      Fig.polar([depth, 0], { angle: -Fig.turn / 4 - (i / 8) * (Fig.turn / 2), radius: w }),
    )
  points.push([depth, w], [rim - 1, w])
  const center = Fig.polar([0, 0], { angle: half, radius: distance })
  const reach = lock + 1
  // Where the locking arc meets the rim.
  const spread = Math.acos((distance ** 2 + reach ** 2 - rim ** 2) / (2 * distance * reach))
  for (let i = 0; i <= 14; i++)
    points.push(
      Fig.polar(center, {
        angle: half + Math.PI + spread - (i / 14) * 2 * spread,
        radius: reach,
      }),
    )
  return points
})()
const wheel = space.extrude(
  Array.from({ length: slots }, (_, i) =>
    sector.map(([x, y]): Fig.Point => {
      const c = Math.cos(i * 2 * half),
        s = Math.sin(i * 2 * half)
      return [x * c - y * s, x * s + y * c]
    }),
  ).flat(),
  { depth: 14, holes: [ring(13, { steps: 28 })] },
)
// The disc is bitten away where the wheel has to pass while the pin drives it.
const disc = (() => {
  const bite = rim + 4
  const edge = Math.acos((distance ** 2 + lock ** 2 - bite ** 2) / (2 * distance * lock))
  const inner = Math.acos((distance ** 2 + bite ** 2 - lock ** 2) / (2 * distance * bite))
  return space.extrude(
    [
      ...Array.from({ length: 49 }, (_, i) =>
        Fig.polar([0, 0], { angle: edge + (i / 48) * (Fig.turn - 2 * edge), radius: lock }),
      ),
      ...Array.from({ length: 13 }, (_, i) =>
        Fig.polar([distance, 0], {
          angle: Math.PI + inner - ((i + 1) / 14) * 2 * inner,
          radius: bite,
        }),
      ),
    ],
    { depth: 14 },
  )
})()
const arm = space.extrude(
  [
    ...Array.from({ length: 17 }, (_, i) =>
      Fig.polar([0, 0], { angle: Fig.turn / 4 + (i / 16) * (Fig.turn / 2), radius: 26 }),
    ),
    ...Array.from({ length: 13 }, (_, i) =>
      Fig.polar([crank, 0], { angle: -Fig.turn / 4 + (i / 12) * (Fig.turn / 2), radius: 13 }),
    ),
  ],
  { depth: 12 },
)
const rod = (radius: number, low: number, high: number) =>
  space.lathe(
    [
      [0, low],
      [radius, low],
      [radius, high - 1.5],
      [radius - 1.5, high],
      [0, high],
    ],
    { steps: 28 },
  )
const pin = space.place(rod(pinRadius, -2, 24), { at: [crank, 0, 0] })
const hub = rod(13, -60, 32)
const axle = rod(12.5, -60, 32)
const plate = space.extrude(
  [
    [-92, -92],
    [224, -128],
    [248, -104],
    [248, 104],
    [224, 128],
    [-92, 92],
    [-104, 78],
    [-104, -78],
  ],
  { depth: 10 },
)

/** Wheel angle while the crank turns by angle from the line of centers. */
function follow(angle: number) {
  const turns = Math.round(angle / Fig.turn)
  const local = angle - turns * Fig.turn
  const free = Math.PI / 2 - half
  const engaged = Math.abs(local) < free
  const within = engaged
    ? Math.atan2(crank * Math.sin(local), distance - crank * Math.cos(local))
    : Math.sign(local) * half
  return { wheel: -(turns * 2 * half + within), engaged }
}

export function Geneva({ progress, turn }: { progress: number; turn: Turn }) {
  const angle = progress * 2 * Fig.turn + Math.PI
  const { wheel: index, engaged } = follow(angle)
  const camera = space.camera({
    origin: [356, 306],
    target: [70, 0, 0],
    azimuth: -1.2 + turn.azimuth,
    elevation: 0.78 + turn.elevation,
    zoom: 1.4,
  })
  const driver = { rotate: { z: angle } }
  const { mark } = space.view(
    camera,
    [
      { solid: space.place(plate, { at: [0, 0, -46] }), shade: "cast", pitch: 4 },
      { solid: space.place(arm, { ...driver, at: [0, 0, -14] }), shade: true, pitch: 4 },
      { solid: space.place(disc, driver), shade: true, pitch: 4 },
      { solid: space.place(hub, driver), shade: true, pitch: 4 },
      { solid: space.place(pin, driver), shade: true, pitch: 3, tone: "accent" },
      {
        solid: space.place(wheel, { rotate: { z: index + Math.PI }, at: [distance, 0, 0] }),
        shade: true,
        pitch: 4,
        tone: engaged ? "accent" : "ink",
      },
      { solid: space.place(axle, { at: [distance, 0, 0] }), shade: true, pitch: 4 },
    ],
    { light: [-0.5, -0.55, 1.1] },
  )
  const left = 668,
    width = 240
  const total = 2 * Fig.turn
  const x = (a: number) => left + (a / total) * width
  const y = (value: number) => 216 + (value + half) * 56
  const steps = Array.from({ length: 241 }, (_, i): Fig.Point => {
    const a = (i / 240) * total
    return [x(a), y(follow(a + Math.PI).wheel)]
  })
  const free = Math.PI / 2 - half
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>GENEVA DRIVE</Heading>
      <Note
        at={camera.project([crank * Math.cos(angle), crank * Math.sin(angle), 24])}
        to={[178, 110]}
        title="Pin"
        detail="enters along the slot"
        tone="accent"
      />
      <Note
        at={camera.project([distance, 0, 32])}
        to={[500, 92]}
        title="Wheel"
        detail={engaged ? "indexing 60°" : "locked"}
      />
      <Heading at={[left, 70]}>WHEEL ANGLE / CRANK ANGLE</Heading>
      {[0, 1].map((i) => (
        <rect
          key={i}
          x={x(Math.PI + i * Fig.turn - free)}
          y={92}
          width={((2 * free) / total) * width}
          height={166}
          fill="var(--accent)"
          fillOpacity={0.12}
          stroke="none"
        />
      ))}
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <Fig.Guide
            from={[left, y(-half - i * 2 * half)]}
            to={[left + width, y(-half - i * 2 * half)]}
            dashed
          />
          <Label at={[left - 8, y(-half - i * 2 * half)]} anchor="end" size={9} tone="muted">
            {i * 60}°
          </Label>
        </g>
      ))}
      <Fig.Path d={line(steps)} strokeWidth={1.4} />
      <Fig.Guide from={[x(progress * total), 92]} to={[x(progress * total), 258]} opacity={0.8} />
      <Fig.Point at={[x(progress * total), y(index)]} radius={4} tone="accent" />
      <Fig.Scale
        kind="linear"
        from={[left, 262]}
        length={width}
        steps={24}
        major={6}
        majorLength={9}
        minorLength={4}
      />
      <Readout
        at={[left, 336]}
        width={width}
        title="Six slots"
        rows={[
          ["State", engaged ? "Indexing" : "Dwell", true],
          ["Crank", `${(((angle / degrees) % 360) + 0).toFixed(1)}°`],
          ["Wheel", `${(-index / degrees - 30).toFixed(1)}°`],
          ["Dwell", `${((100 * (Math.PI - free)) / Math.PI).toFixed(1)} % of a turn`],
        ]}
      />
    </>
  )
}
