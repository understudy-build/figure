import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"
import { useState } from "react"

import { line, phase } from "../animation/drawing"
import { still, type Turn } from "../animation/sheet"
import { clamp, each, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { linear, month, ticks } from "./chart"
import { first, level } from "./sets/tides"

type Tide = { hour: number; level: number }

const hours = level.length
const days = hours / 24
const middle = hours / 2
const top = Math.max(...level)
// The mean lunar day of the textbooks, in hours. Everything else on the sheet is measured.
const textbook = 24 + 50.5 / 60

/** The level between two hourly samples, on a cubic through the four nearest. */
function between(hour: number): number {
  const i = Math.min(hours - 2, Math.floor(hour))
  const u = hour - i
  const at = (k: number) => level[Math.max(0, Math.min(hours - 1, k))]!
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
}

/** Refine each local maximum with a parabola through it and its two neighbors. */
function peaks(samples: Tide[]): Tide[] {
  return samples.flatMap(({ hour, level: b }, i) => {
    const before = samples[i - 1],
      after = samples[i + 1]
    if (!before || !after || b <= before.level || b < after.level) return []
    const a = before.level,
      c = after.level
    const shift = (a - c) / (2 * (a - 2 * b + c))
    return [
      { hour: hour + (shift * (after.hour - before.hour)) / 2, level: b - ((a - c) * shift) / 4 },
    ]
  })
}
const highs = peaks(level.map((value, hour) => ({ hour, level: value })))
const peak = highs.reduce((a, b) => (a.level > b.level ? a : b))

/**
 * How the high waters sit around a drum of one period. Two a turn, so angles are doubled:
 * `straight` is 1 when both stripes run along the axis, and `angle` is where the first one lies.
 */
function stripes(period: number) {
  let x = 0,
    y = 0
  for (const { hour } of highs) {
    const angle = (2 * Fig.turn * (hour - middle)) / period
    x += Math.cos(angle)
    y += Math.sin(angle)
  }
  return { period, straight: Math.hypot(x, y) / highs.length, angle: Math.atan2(y, x) / 2 }
}

// Test the same whole minutes the reader can try on the bench.
const shortest = 23.5 * 60,
  longest = 25.5 * 60
const best = each(longest - shortest + 1)
  .map((i) => stripes((shortest + i) / 60))
  .reduce((a, b) => (a.straight > b.straight ? a : b))
const moon = best.period

// A triangular window smooths the alternation between the two daily highs.
// Spring tides are the crests of this envelope, spaced in hours.
const weights = [1, 2, 3, 4, 3, 2, 1]
const total = weights.reduce((sum, weight) => sum + weight, 0)
const swell = highs.slice(3, -3).map(({ hour }, i) => ({
  hour,
  level: weights.reduce((sum, weight, j) => sum + weight * highs[i + j]!.level, 0) / total,
}))
const springs = peaks(swell).map(({ hour }) => hour)
const fortnight = (springs.at(-1)! - springs[0]!) / (springs.length - 1) / 24

const daily = each(days).map((day) => {
  const samples = level.slice(day * 24, day * 24 + 24)
  return { day, low: Math.min(...samples), high: Math.max(...samples) }
})
const span = (day: { low: number; high: number }) => day.high - day.low
const widest = daily.reduce((a, b) => (span(b) > span(a) ? b : a))
const narrowest = daily.reduce((a, b) => (span(b) < span(a) ? b : a))

function date(hour: number): string {
  const at = new Date(Date.UTC(first[0], first[1] - 1, first[2]) + hour * 3_600_000)
  return `${at.getUTCDate()} ${month(at.getUTCMonth() + 1)}`
}
function clock(period: number): string {
  const minutes = Math.round(period * 60)
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`
}

// The drum, in sheet units. Time runs along x, and the record stands off the surface by its level.
const length = 800,
  radius = 58,
  relief = 34,
  gap = 1.5,
  flange = radius + 8
const along = linear([0, hours], [-length / 2, length / 2])
const half = length / 2
const drum = space.place(
  space.lathe(
    [
      [0, -half - 38],
      [4.5, -half - 38],
      [4.5, -half - 5],
      [flange, -half - 5],
      [flange, -half],
      [radius, -half],
      [radius, half],
      [flange, half],
      [flange, half + 5],
      [4.5, half + 5],
      [4.5, half + 38],
      [0, half + 38],
    ],
    { steps: 48 },
  ),
  { rotate: { y: Fig.turn / 4 } },
)
const samplesPerHour = 3
const sample = (hour: number): Tide => ({ hour, level: between(hour) })
const record = each((hours - 1) * samplesPerHour + 1).map((i) => sample(i / samplesPerHour))

// Both drawings highlight the thirteenth turn, including its fractional endpoints.
function revolution(period: number) {
  const start = 12 * period,
    end = start + period
  return [
    sample(start),
    ...record.slice(Math.floor(start * samplesPerHour) + 1, Math.ceil(end * samplesPerHour)),
    sample(end),
  ]
}

type Winding = { period: number; spin: number }
/** Where the pen stood: once around per period, pivoting on the middle of the record. */
function wind({ hour, level: height }: Tide, { period, spin }: Winding): Fig.Point3 {
  const angle = spin + (Fig.turn * (hour - middle)) / period
  const reach = radius + gap + (relief * height) / top
  return [along(hour), -reach * Math.cos(angle), reach * Math.sin(angle)]
}

// How far a mean high water stands from the axis.
const crest =
  radius + gap + (relief * highs.reduce((sum, high) => sum + high.level, 0)) / highs.length / top
// Where the stripes lie once they are straight, and how far each high water sits from its stripe.
const lie = best.angle
const strays = highs.map((high) => {
  const off = (Fig.turn * (high.hour - middle)) / moon - lie
  const stripe = Math.round(off / (Fig.turn / 2))
  return { high, stripe, minutes: ((off - (stripe * Fig.turn) / 2) / Fig.turn) * moon * 60 }
})
const farthest = strays.reduce((a, b) => (Math.abs(b.minutes) > Math.abs(a.minutes) ? b : a))
// The stripe that holds it is the one the last frame turns to the reader.
const finalSpin = 0.9 - lie - (farthest.stripe * Fig.turn) / 2

// The flat chart of the same record.
const [, step = top] = ticks([0, top], 4)
const ceiling = Math.ceil(top / step) * step
const strip = {
  x: linear([0, hours], [96, 640]),
  y: linear([0, ceiling], [478, 402]),
}
const chart = line(level.map((value, hour) => [strip.x(hour), strip.y(value)]))
const dots = highs
  .map(({ hour, level: height }) => `M${strip.x(hour).toFixed(2)} ${strip.y(height).toFixed(2)}h0`)
  .join("")
const weeks = each(Math.floor(days / 7) + 1).map((week) => week * 7)
const small = { "font-size": 9, "letter-spacing": "0" }

/** A callout that rises straight from the chart to a line of the margin above it. */
function Rise({
  at: [x, y],
  to,
  side,
  title,
  detail,
}: {
  at: Fig.Point
  to: number
  side: 1 | -1
  title: string
  detail: string
}) {
  const anchor = side === 1 ? "start" : "end"
  return (
    <g>
      <Fig.Path d={`M${x} ${y}V${to}`} strokeWidth={0.6} opacity={0.7} />
      <Label at={[x + side * 6, to + 2]} anchor={anchor}>
        {title}
      </Label>
      <Label at={[x + side * 6, to + 15]} anchor={anchor} size={9.5} tone="muted">
        {detail}
      </Label>
    </g>
  )
}

function Strip({ lit }: { lit: Tide[] }) {
  const left = strip.x(lit[0]!.hour),
    right = strip.x(lit.at(-1)!.hour)
  const stretch = lit.map(({ hour, level: height }): Fig.Point => [strip.x(hour), strip.y(height)])
  const bar = (day: { day: number; low: number; high: number }) =>
    `M${strip.x(day.day * 24 + 12)} ${strip.y(day.low)}V${strip.y(day.high)}m-3 0h6M${strip.x(day.day * 24 + 12) - 3} ${strip.y(day.low)}h6`
  return (
    <g>
      <Heading at={[96, 338]}>THE SAME RECORD, FLAT</Heading>
      <Fig.Path d={chart} strokeWidth={0.75} />
      <Fig.Path d={dots} strokeWidth={2.2} tone="accent" attrs={{ "stroke-linecap": "round" }} />
      <Fig.Scale
        kind="linear"
        from={[96, 480]}
        length={strip.x(hours) - 96}
        steps={days}
        major={7}
        minorLength={3}
        majorLength={6}
        strokeWidth={0.7}
      />
      {weeks.map((day) => (
        <Fig.Text key={day} at={[strip.x(day * 24), 493]} tone="muted" attrs={small}>
          {date(day * 24)}
        </Fig.Text>
      ))}
      <Fig.Path
        d={ticks([0, ceiling], 4)
          .map((value) => `M92 ${strip.y(value)}h-4`)
          .join("")}
        strokeWidth={0.7}
      />
      {[0, ceiling / 2, ceiling].map((value) => (
        <Fig.Text
          key={value}
          at={[84, strip.y(value)]}
          tone="muted"
          attrs={{ ...small, "text-anchor": "end" }}
        >
          {value === ceiling ? `${value} cm` : value}
        </Fig.Text>
      ))}
      <Fig.Path d={bar(widest) + bar(narrowest)} strokeWidth={1.1} />
      <Rise
        at={[strip.x(narrowest.day * 24 + 12), strip.y(narrowest.high)]}
        to={350}
        side={-1}
        title="Smallest daily range"
        detail={`${span(narrowest).toFixed(0)} cm, ${date(narrowest.day * 24)}`}
      />
      <Rise
        at={[strip.x(widest.day * 24 + 12), strip.y(widest.high)]}
        to={350}
        side={1}
        title="Largest daily range"
        detail={`${span(widest).toFixed(0)} cm, ${date(widest.day * 24)}`}
      />
      <Rise
        at={[strip.x(peak.hour), strip.y(peak.level)]}
        to={374}
        side={1}
        title="Highest tide (est.)"
        detail={`${peak.level.toFixed(0)} cm, ${date(peak.hour)}`}
      />
      <Fig.Path d={line(stretch)} tone="accent" strokeWidth={1.5} />
      <Fig.Path d={`M${left} 396v-5H${right}v5`} tone="accent" strokeWidth={0.9} />
      <Label at={[(left + right) / 2, 381]} anchor="middle" size={9.5} tone="accent">
        one turn of the drum
      </Label>
    </g>
  )
}

function drift(period: number) {
  return Math.round(moon * 60) - Math.round(period * 60)
}

type Shown = {
  turn: Turn
  /** How far the notes on the period have come in, and those on the fortnight. */
  found: number
  beat: number
}

function Plate({ period, spin, turn, found, beat }: Winding & Shown) {
  const winding = { period, spin }
  const azimuth = -Fig.turn / 4 + 0.3 + turn.azimuth
  // Keep the ends clear of the strip chart when the reader tilts the axis.
  const tilt = Math.abs(Math.sin(turn.elevation) * Math.cos(azimuth))
  const zoom = Math.min(1, 114 / (radius + gap + relief + half * tilt))
  const camera = space.camera({ origin: [480, 198], azimuth, elevation: turn.elevation, zoom })
  // Fade the leaders and dimensions before an oblique view crowds their labels.
  const broadside =
    clamp((-Math.sin(azimuth) - 0.88) * 20) * clamp(1 - Math.abs(turn.elevation) * 10)
  const lit = revolution(period)
  const place = (tide: Tide) => wind(tide, winding)
  const edge = (angle: number): Fig.Point3[] =>
    [-half, half].map((x) => [x, -crest * Math.cos(angle), crest * Math.sin(angle)])
  const { mark, sees } = space.view(camera, [
    { solid: drum },
    {
      wires: [edge(spin + lie), edge(spin + lie + Fig.turn / 2)],
      tone: "accent",
      dashed: true,
      weight: 0.8,
    },
    { wires: [record.map(place)], weight: 0.75 },
    { wires: [lit.map(place)], tone: "accent", weight: 1.6 },
  ])
  const slip = drift(period)
  const stray = place(farthest.high)
  const target = camera.project(stray)
  const strayed = sees(stray) ? found * broadside * clamp((160 - target[1]) / 36) : 0
  const below = (hour: number): Fig.Point => [
    camera.project([along(hour), 0, 0])[0],
    198 + radius + relief + gap,
  ]
  return (
    <>
      <Fig.Mark of={mark} />
      {highs.map((high) => {
        const at = place(high)
        return sees(at) ? (
          <Fig.Point key={high.hour} at={camera.project(at)} radius={2.3} tone="accent" />
        ) : null
      })}
      {broadside > 0 && beat > 0 && (
        <g opacity={beat * broadside}>
          {springs.slice(1).map((spring, i) => (
            <Fig.Dimension
              key={spring}
              from={below(springs[i]!)}
              to={below(spring)}
              offset={14}
              label={`${((spring - springs[i]!) / 24).toFixed(1)} d`}
              strokeWidth={0.7}
              attrs={{ "font-size": 10 }}
            />
          ))}
          <Label
            at={[below(springs[0]!)[0] - 10, below(springs[0]!)[1] + 14]}
            anchor="end"
            size={10}
            tone="muted"
          >
            Spring to spring
          </Label>
          <Label
            at={[below(springs.at(-1)!)[0] + 10, below(springs.at(-1)!)[1] + 14]}
            size={10}
            tone="muted"
          >
            {`mean ${fortnight.toFixed(1)} d`}
          </Label>
        </g>
      )}
      <g opacity={clamp(1 - found * 2) * broadside}>
        <Fig.Point at={[160, 76]} radius={2.3} tone="accent" />
        <Label at={[170, 76]}>Each dot marks a high tide</Label>
        <Label at={[170, 90]} size={9.5} tone="muted">
          The stripes line up when two tides fit one turn.
        </Label>
      </g>
      <Note
        at={camera.project([-half - 5, 0, flange])}
        to={[160, 76]}
        title={`Best fit to ${highs.length} high waters · ${clock(moon)} per turn`}
        detail={`Mean lunar day (textbook) · ${Math.floor(textbook)} h ${((textbook % 1) * 60).toFixed(1)} min`}
        opacity={clamp(found * 2 - 1) * broadside}
      />
      <Note
        at={target}
        to={[716, 76]}
        title={`Largest offset · ${Math.abs(farthest.minutes).toFixed(0)} min`}
        detail={`${date(farthest.high.hour)}, ${farthest.minutes > 0 ? "late" : "early"} high water`}
        opacity={strayed}
      />
      <Strip lit={lit} />
      <Heading at={[42, 42]}>TIDES ON A DRUM</Heading>
      <Label at={[42, 57]} size={9.5} tone="muted">
        {`Brest, sea level hourly (UTC), ${date(0)} to ${date(hours - 1)} ${first[0]}`}
      </Label>
      <Readout
        at={[700, 402]}
        width={218}
        title="Winding"
        rows={[
          ["One turn", clock(period), true],
          ["Turns on the drum", (hours / period).toFixed(1)],
          [
            "Drift per turn",
            slip === 0 ? "0 min" : `${Math.abs(slip)} min ${slip > 0 ? "later" : "earlier"}`,
            true,
          ],
          ["High waters", String(highs.length)],
        ]}
      />
    </>
  )
}

export function Drum({ progress, turn }: { progress: number; turn: Turn }) {
  const period = lerp(24, moon, phase(progress, [0.16, 0.62]))
  // The last frame holds the stripes on the skyline. Before that, the other stripe faces the reader.
  const spin =
    finalSpin -
    0.3 * Fig.turn * (1 - phase(progress, [0, 0.2])) -
    (0.78 + Fig.turn / 2) * (1 - phase(progress, [0.66, 1]))
  return (
    <Plate
      period={period}
      spin={spin}
      turn={turn}
      found={phase(progress, [0.62, 0.72])}
      beat={phase(progress, [0.82, 0.94])}
    />
  )
}

export function DrumBench({ poster }: { poster: boolean }) {
  const [minutes, setMinutes] = useState(24 * 60)
  const period = poster ? moon : minutes / 60
  const slip = drift(period)
  const straight = slip === 0
  return (
    <figure>
      <Fig.Figure
        viewBox={[0, 0, 960, 540]}
        label={`Tides at Brest, ${clock(period)} per turn`}
        theme={{ accent: "var(--accent)" }}
        attrs={{ style: "background:transparent" }}
      >
        <Plate
          period={period}
          spin={finalSpin}
          turn={still}
          found={Number(straight)}
          beat={Number(straight)}
        />
      </Fig.Figure>
      {!poster && (
        <>
          <div className="adjust">
            <label>
              Hours per turn
              <input
                type="range"
                min={shortest}
                max={longest}
                step={1}
                value={minutes}
                style={{ accentColor: "var(--accent)" }}
                aria-valuetext={clock(period)}
                onChange={(event) => setMinutes(event.currentTarget.valueAsNumber)}
              />
            </label>
            <span>{clock(period)}</span>
          </div>
          <p role="status" style={{ padding: "0 20px 16px" }}>
            {straight
              ? "The stripes run straightest here. Estimated drift is 0 min per turn."
              : `High water comes about ${Math.abs(slip)} min ${slip > 0 ? "later" : "earlier"} each turn. The stripes slope.`}
          </p>
        </>
      )}
    </figure>
  )
}
