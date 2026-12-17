import * as Fig from "@understudy-build/figure/react"

import { line } from "../animation/drawing"
import { degrees } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const teeth = 30
const periods = 6
const pitch = Fig.turn / teeth
const radius = 148
const wheelAt: Fig.Point = [300, 356]
// Pallets that span seven and a half teeth touch the wheel where a tangent meets the pivot.
const pivot: Fig.Point = [300, 356 - radius * Math.SQRT2]
const swing = 4.6 * degrees
const thickness = 13
const inner = radius - thickness / 2,
  outer = radius + thickness / 2
const lift = 3 * degrees
const rest = -0.7 * degrees

/**
 * Both locking faces are arcs about the pivot, so the wheel rests while the anchor swings on.
 * The end of each pallet is slanted by the lift angle, and that slope is what gives the push.
 */
const pallet = (side: -1 | 1, anchor: number): Fig.Point[] => {
  const reach = 45 * degrees - rest
  const point = (r: number, angle: number) =>
    Fig.polar(pivot, { angle: Fig.turn / 4 - side * angle + anchor, radius: r })
  const tip = (r: number) => {
    const deep = side === -1 ? (outer - r) / thickness : (r - inner) / thickness
    return 45 * degrees - (rest + lift * deep)
  }
  const arc = (r: number, from: number, to: number) =>
    Array.from({ length: 7 }, (_, i) => point(r, from + ((to - from) * i) / 6))
  return [...arc(inner, tip(inner), reach + 0.2), ...arc(outer, reach + 0.2, tip(outer))]
}
const contains = (polygon: readonly Fig.Point[], [x, y]: Fig.Point) => {
  let inside = false
  polygon.forEach(([bx, by], i) => {
    const [ax, ay] = polygon.at(i - 1)!
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside
  })
  return inside
}
const tips = (wheel: number) =>
  Array.from({ length: teeth }, (_, i) => Fig.polar(wheelAt, { angle: wheel + i * pitch, radius }))
const stopped = (wheel: number, anchor: number) =>
  ([-1, 1] as const).findLast((side) => {
    const shape = pallet(side, anchor)
    return tips(wheel).some((tip) => contains(shape, tip))
  })

// Push the wheel forward until a tooth meets a pallet, moment by moment, for one full period.
const frames = 480
const motion = (() => {
  const creep = 0.02 * degrees
  let wheel = 0
  const run = (record: boolean) =>
    Array.from({ length: frames }, (_, i) => {
      const anchor = swing * Math.cos((i / frames) * Fig.turn)
      // A pallet that swings into a tooth pushes it back, which a deadbeat anchor never does.
      for (let k = 0; k < 40 && stopped(wheel, anchor) !== undefined; k++) wheel -= creep
      let free = 0
      while (free < 400 && stopped(wheel + creep, anchor) === undefined) {
        wheel += creep
        free++
      }
      return record ? { anchor, wheel, side: stopped(wheel + creep, anchor), free } : undefined
    })
  run(false)
  const start = wheel
  const frame = run(true).flatMap((entry) =>
    entry ? [{ ...entry, wheel: entry.wheel, turned: entry.wheel - start }] : [],
  )
  return frame
})()
const first = motion[0]!.turned
const advance = motion.at(-1)!.turned - first

const rim = radius - 30
// Each tooth leans into the turn, so only its tip ever touches a pallet.
const tooth = [
  [rim, -0.135],
  [radius - 1, -0.014],
  [radius, 0],
  [rim, -0.045],
] as const
const wheelPath =
  line(
    Array.from({ length: teeth }, (_, i) =>
      tooth.map(([r, angle]) => Fig.polar([0, 0], { angle: angle + i * pitch, radius: r })),
    ).flat(),
  ) + "Z"
const arc = (r: number, from: number, to: number) =>
  Array.from({ length: 13 }, (_, k) =>
    Fig.polar([0, 0], { angle: from + ((to - from) * k) / 12, radius: r }),
  )
const spokes = Array.from({ length: 5 }, (_, i) => {
  const a = (i / 5) * Fig.turn,
    b = ((i + 1) / 5) * Fig.turn
  return line([...arc(rim - 13, a + 0.08, b - 0.08), ...arc(30, b - 0.3, a + 0.3)]) + "Z"
}).join("")

/** Round every corner but the ends. */
const soft = (points: Fig.Point[]) =>
  points
    .slice(1, -1)
    .map((p, i) => {
      const next = points[i + 2]!
      const end = i === points.length - 3 ? next : [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2]
      return `Q${p.join(" ")} ${end.join(" ")}`
    })
    .join("")

const body = (anchor: number) => {
  const at = (side: number, r: number, angle: number) =>
    Fig.polar(pivot, { angle: Fig.turn / 4 - side * angle + anchor, radius: r })
  const shoulder = 45 * degrees + 0.2
  const mirror = (half: [number, number][]) => [
    ...half.map(([r, angle]) => at(-1, r, angle)),
    ...half.toReversed().map(([r, angle]) => at(1, r, angle)),
  ]
  const under = mirror([
    [inner, shoulder],
    [inner - 20, shoulder + 0.2],
    [64, shoulder + 0.36],
    [30, 0.9],
  ])
  const over = mirror([
    [outer, shoulder],
    [outer + 10, shoulder + 0.2],
    [outer - 24, shoulder + 0.5],
    [58, 1.9],
    [24, 2.5],
  ]).toReversed()
  return `M${under[0]!.join(" ")}${soft(under)}L${over[0]!.join(" ")}${soft(over)}Z`
}

function Movement({
  anchor,
  wheel,
  side,
  weight = 1,
}: {
  anchor: number
  wheel: number
  side: number | undefined
  weight?: number
}) {
  return (
    <>
      <g transform={`translate(${wheelAt.join(" ")}) rotate(${wheel / degrees})`}>
        <Fig.Path d={wheelPath} fill="var(--fig-paper)" strokeWidth={1.3 * weight} />
        <Fig.Path d={spokes} strokeWidth={0.8 * weight} />
        <Fig.Point at={[0, 0]} radius={16} open />
        <Fig.Point at={[0, 0]} radius={5} open />
      </g>
      <Fig.Path d={body(anchor)} fill="var(--fig-paper)" strokeWidth={1.3 * weight} />
      {([-1, 1] as const).map((each) => (
        <Fig.Path
          key={each}
          d={line(pallet(each, anchor)) + "Z"}
          tone={side === each ? "accent" : "ink"}
          fill={side === each ? "var(--accent)" : "var(--fig-paper)"}
          strokeWidth={1.3 * weight}
        />
      ))}
      <Fig.Point at={pivot} radius={9} open />
      <Fig.Point at={pivot} radius={2.5} />
    </>
  )
}

const tall = (angle: number) => 360 - (angle / swing) * 30
const steps = (angle: number) => 478 - ((angle - first) / pitch) * 52

export function Escapement({ progress }: { progress: number }) {
  // Six periods move the wheel by one spoke, which looks the same as where it began.
  const beat = progress * periods
  const index = Math.min(frames - 1, Math.floor((beat % 1) * frames))
  const { anchor, turned, side, free } = motion[index]!
  const base = motion[0]!.wheel - first
  const wheel = base + turned + Math.floor(Math.min(beat, periods - 0.001)) * pitch
  const entry = Fig.polar(pivot, { angle: Fig.turn / 4 + 45 * degrees, radius })
  const exit = Fig.polar(pivot, { angle: Fig.turn / 4 - 45 * degrees, radius })
  const pose = { anchor, wheel, side }
  const left = 640,
    width = 276
  const x = (i: number) => left + (i / frames) * width
  const plot = (value: (frame: (typeof motion)[number]) => number) =>
    line(motion.map((frame, i): Fig.Point => [x(i), value(frame)]))
  return (
    <>
      <Fig.Guide from={[300, 60]} to={[300, 526]} dashed />
      <Fig.Guide from={pivot} to={entry} dashed />
      <Fig.Guide from={pivot} to={exit} dashed />
      <Fig.Guide from={wheelAt} to={entry} dashed />
      <Fig.Guide from={wheelAt} to={exit} dashed />
      <circle cx={wheelAt[0]} cy={wheelAt[1]} r={radius} strokeDasharray="2 6" opacity={0.4} />
      <Movement {...pose} />
      <Fig.Path
        d={line(
          [0, 1].map((k) =>
            Fig.polar(pivot, { angle: Fig.turn / 4 + anchor, radius: 24 + k * 392 }),
          ),
        )}
        strokeWidth={0.8}
        opacity={0.4}
      />
      <Heading at={[42, 42]}>DEADBEAT ESCAPEMENT</Heading>
      <Note at={pivot} to={[180, 96]} title="Anchor" detail="swings ± 4.6°" />
      <Note
        at={Fig.polar(wheelAt, { angle: 2.6, radius: rim })}
        to={[120, 470]}
        title="Wheel"
        detail="30 teeth"
      />
      <Fig.Detail
        id="pallet-lens"
        at={exit}
        center={[740, 190]}
        radius={104}
        zoom={4.4}
        strokeWidth={1}
      >
        <Movement {...pose} weight={0.3} />
      </Fig.Detail>
      <Label at={[858, 106]} size={10} tone="muted">
        4.4×
      </Label>
      <Heading at={[left, 320]}>ANCHOR</Heading>
      <Fig.Guide from={[left, tall(0)]} to={[left + width, tall(0)]} dashed />
      <Fig.Path d={plot((frame) => tall(frame.anchor))} strokeWidth={1.1} />
      <Heading at={[left, 412]}>WHEEL</Heading>
      <Fig.Path d={plot((frame) => steps(frame.turned))} tone="accent" strokeWidth={1.4} />
      <Fig.Guide from={[x(index), 326]} to={[x(index), 490]} opacity={0.8} />
      <Fig.Point at={[x(index), tall(anchor)]} radius={3.4} />
      <Fig.Point at={[x(index), steps(turned)]} radius={3.4} tone="accent" />
      <Fig.Scale
        kind="linear"
        from={[left, 494]}
        length={width}
        steps={40}
        major={10}
        majorLength={8}
        minorLength={4}
      />
      <Readout
        at={[440, 440]}
        width={150}
        title="Beat"
        rows={[
          [
            "State",
            free > 2
              ? "Drop"
              : side === undefined
                ? "Free"
                : Math.abs(motion[(index + 4) % frames]!.turned - turned) > 1e-3
                  ? "Impulse"
                  : "Locked",
            true,
          ],
          ["Anchor", `${(anchor / degrees).toFixed(2)}°`],
          ["Per period", `${(advance / degrees).toFixed(1)}°`],
        ]}
      />
    </>
  )
}
