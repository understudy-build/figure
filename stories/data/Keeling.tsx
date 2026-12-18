import * as Fig from "@understudy-build/figure/react"

import { line, phase } from "../animation/drawing"
import { clamp, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { linear, month, ticks } from "./chart"
import { first, ppm } from "./sets/co2"

const last = ppm.length - 1
const base = ppm[0]!
const year = 12
const decade = year * 10

const index = (y: number, m: number) => (y - first[0]) * year + m - first[1]
function date(i: number) {
  const months = first[1] - 1 + i
  return { year: first[0] + Math.floor(months / year), month: (months % year) + 1 }
}
function named(i: number) {
  const at = date(i)
  return `${month(at.month)} ${at.year}`
}

// Use the nearest complete window at each end of the record.
const start = (i: number, length: number) =>
  Math.max(0, Math.min(ppm.length - length, i - length / 2))

/** Least-squares slope of 120 monthly observations, in ppm per year. */
function slope(from: number) {
  const middle = (decade - 1) / 2
  let across = 0
  let along = 0
  for (let i = 0; i < decade; i++) {
    across += (i - middle) * ppm[from + i]!
    along += (i - middle) ** 2
  }
  return (year * across) / along
}

// Half weight on both end months centers a 12-month mean on an observation.
const head = year / 2
const tail = last - head
const mean = ppm.slice(head, tail + 1).map((_, i) => {
  const run = ppm.slice(i, i + year + 1)
  return (run.reduce((sum, value) => sum + value, 0) - (run[0]! + run[year]!) / 2) / year
})
const months = ppm.map((value, i) => {
  const from = start(i, year)
  const run = ppm.slice(from, from + year)
  const peak = from + run.indexOf(Math.max(...run))
  const trough = from + run.indexOf(Math.min(...run))
  const fit = start(i, decade)
  const rate = slope(fit)
  // Aim the lens along the trend at the ends. Only draw means with a full window.
  const at = Math.max(head, Math.min(tail, i))
  const level = mean[at - head]! + ((i - at) * rate) / year
  return { value, peak, trough, from, fit, rate, level }
})

const crossings = [350, 400].map((mark) => ({ mark, at: ppm.findIndex((value) => value > mark) }))
const highest = ppm.indexOf(Math.max(...ppm))
const opening = first[1] === 1 ? first[0] : first[0] + 1
const finalYear = date(last).year
const closing = date(last).month === year ? finalYear : finalYear - 1
const decades = [opening, closing - 9].map((from) => ({
  from,
  rate: slope(index(from, 1)),
}))
const factor = decades[1]!.rate / decades[0]!.rate

const left = 78,
  right = 652,
  top = 112,
  bottom = 474
const span = [first[0] - 2, finalYear + 1] as const
const x = linear(span, [left, right])
const y = linear([305, 440], [bottom, top])
/** A month's place across the sheet, at the middle of the month. */
const across = (time: number) => x(first[0] + (first[1] - 0.5 + time) / year)
/** How steep one ppm per year draws on this sheet: the lens magnifies both ways alike. */
const pitch = (y(0) - y(1)) / (x(1) - x(0))
const points = ppm.map((value, i): Fig.Point => [across(i), y(value)])
const curve = line(points)
const trend = line(mean.map((value, i): Fig.Point => [across(head + i), y(value)]))
const years = ticks([span[0], finalYear], 8)
const firstTick = years[0]!
const levels = ticks([320, 440], 6)

const zoom = 6,
  radius = 108
const center: Fig.Point = [240, 216]
// Where the lens rests, and when it travels between them.
const stops = [0, index(1964, 6), index(1990, 6), index(2015, 6), last]
const moves: readonly [number, number][] = [
  [0.03, 0.14],
  [0.23, 0.41],
  [0.5, 0.68],
  [0.77, 0.9],
]

const fine = { "font-size": 10 }

export function Keeling({ progress }: { progress: number }) {
  const time = moves.reduce(
    (sum, bounds, k) => sum + (stops[k + 1]! - stops[k]!) * phase(progress, bounds),
    0,
  )
  // 1 while the lens rests, 0 at the middle of a move.
  const rest = moves.reduce(
    (still, [from, to]) =>
      progress <= from || progress >= to
        ? still
        : 1 - Math.sin((Math.PI * (progress - from)) / (to - from)),
    1,
  )
  const now = Math.round(time)
  const { value, peak, trough, from, fit, rate } = months[now]!
  const before = Math.floor(time)
  const aim: Fig.Point = [
    across(time),
    y(lerp(months[before]!.level, months[Math.ceil(time)]!.level, time - before)),
  ]
  const dot = points[now]!
  const lens = ([px, py]: Fig.Point): Fig.Point => [
    center[0] + zoom * (px - aim[0]),
    center[1] + zoom * (py - aim[1]),
  ]

  const high = lens(points[peak]!)
  const low = lens(points[trough]!)
  const swing = `${(ppm[peak]! - ppm[trough]!).toFixed(2)} ppm`
  const gauge = center[0] - radius - 16

  const pace = `${rate.toFixed(2)} ppm/yr`
  const tilt = Math.atan(rate * pitch)
  const exit = Fig.polar(center, { angle: -tilt, radius })
  const total = value - base
  const change = `${total > 0 ? "+" : ""}${total.toFixed(2)} ppm`
  const datum = y(base)
  const drop = datum - dot[1]
  const seen = (at: number) => clamp((time - at - year) / year)

  const side = 690,
    width = 226
  const hinge: Fig.Point = [side + 4, 454]
  return (
    <>
      <Heading at={[42, 42]}>A LENS ON THE KEELING CURVE</Heading>
      <Label at={[42, 58]} size={9.5} tone="muted">
        {`Monthly mean CO₂ at Mauna Loa, ${named(0)} to ${named(last)}`}
      </Label>

      <Fig.Path d={`M${left} ${top}V${bottom}H${right}`} strokeWidth={0.7} opacity={0.6} />
      <Fig.Scale
        kind="linear"
        from={[x(firstTick), bottom]}
        length={x(finalYear) - x(firstTick)}
        steps={finalYear - firstTick}
        major={10}
        majorLength={8}
        minorLength={4}
        strokeWidth={0.7}
        opacity={0.6}
      />
      {years.map((tick) => (
        <Label key={tick} at={[x(tick), bottom + 20]} anchor="middle" size={9.5} tone="muted">
          {tick}
        </Label>
      ))}
      <g transform={`translate(${left} ${top}) rotate(90)`}>
        <Fig.Scale
          kind="linear"
          from={[0, 0]}
          length={y(320) - top}
          steps={12}
          major={2}
          majorLength={8}
          minorLength={4}
          strokeWidth={0.7}
          opacity={0.6}
        />
      </g>
      {levels.map((tick) => (
        <Label key={tick} at={[left - 14, y(tick)]} anchor="end" size={9.5} tone="muted">
          {tick}
        </Label>
      ))}
      <Label at={[left - 14, top - 16]} anchor="end" size={9.5} tone="muted">
        ppm
      </Label>

      <Fig.Guide from={[across(0), datum]} to={[right, datum]} dashed />
      <Label at={[right, datum + 14]} anchor="end" size={9} tone="muted">
        {`${named(0)} level, ${base.toFixed(2)} ppm`}
      </Label>

      <Fig.Path d={curve} strokeWidth={1.5} attrs={{ "stroke-linejoin": "round" }} />

      {drop > 18 ? (
        <Fig.Dimension
          from={[dot[0], datum]}
          to={dot}
          offset={0}
          label={drop > 108 ? change : ""}
          tone="accent"
          strokeWidth={0.7}
          attrs={fine}
        />
      ) : null}

      {crossings.map(({ mark, at }, k) => (
        <Note
          key={mark}
          at={points[at]!}
          to={k ? [510, 346] : [313, 421]}
          title={named(at)}
          detail={`First > ${mark} ppm`}
          opacity={seen(at)}
        />
      ))}
      <Note
        at={points[highest]!}
        to={[610, 82]}
        title={`Peak, ${ppm[highest]!.toFixed(2)} ppm`}
        detail={named(highest)}
      />

      <Fig.Detail
        id="keeling-lens"
        at={aim}
        center={center}
        radius={radius}
        zoom={zoom}
        strokeWidth={1.2}
      >
        <Fig.Path d={trend} tone="muted" strokeWidth={1 / zoom} />
        <Fig.Path d={curve} strokeWidth={1.8 / zoom} attrs={{ "stroke-linejoin": "round" }} />
      </Fig.Detail>
      <Label at={[175, 92]} size={9.5} tone="muted">
        {`${zoom}×`}
      </Label>
      <Fig.Path d="M200 92H221" tone="muted" strokeWidth={1} />
      <Label at={[228, 92]} size={9.5} tone="muted">
        12-month mean
      </Label>

      <g opacity={lerp(0.25, 1, rest)}>
        <Fig.Path
          d={`M${high[0]} ${high[1]}H${gauge - 5}M${low[0]} ${low[1]}H${gauge - 5}`}
          tone="accent"
          strokeWidth={0.6}
          opacity={0.7}
        />
        <Fig.Point at={high} radius={2.4} tone="accent" open />
        <Fig.Point at={low} radius={2.4} tone="accent" open />
        <Fig.Dimension
          from={[gauge, low[1]]}
          to={[gauge, high[1]]}
          offset={0}
          label={swing}
          tone="accent"
          strokeWidth={0.7}
          attrs={fine}
        />
      </g>

      <Fig.Path
        d={line([center, Fig.polar(center, { angle: -tilt, radius: radius + 122 })])}
        tone="accent"
        strokeWidth={0.7}
      />
      <Fig.Guide from={exit} to={[exit[0] + 122, exit[1]]} tone="accent" dashed />
      <Fig.Angle
        at={exit}
        from={0}
        to={-tilt}
        radius={104}
        label={pace}
        tone="accent"
        strokeWidth={0.7}
        attrs={fine}
      />

      {[0, last].map((i) => {
        const [px, py] = lens(points[i]!)
        const direction = i === 0 ? -1 : 1
        return (
          <Note
            key={i}
            at={[px, py]}
            to={[px + direction * 22, py]}
            title={named(i)}
            detail={`${ppm[i]!.toFixed(2)} ppm`}
            opacity={clamp(1 - Math.abs(time - i) / 4)}
          />
        )
      })}
      <Fig.Point at={dot} radius={2.6} tone="accent" />
      <Fig.Point at={lens(dot)} radius={4} tone="accent" />

      <Readout
        at={[side, 74]}
        width={width}
        title="Under the lens"
        rows={[
          ["Month", named(now), true],
          ["CO₂", `${value.toFixed(2)} ppm`, true],
          [`Change since ${named(0)}`, change, true],
          ["12-month swing", swing, true],
          ["Swing period", `${named(from)} – ${named(from + year - 1)}`],
          ["10-year rate", pace, true],
          ["Fit period", `${named(fit)} – ${named(fit + decade - 1)}`],
        ]}
      />

      <Heading at={[side, 242]}>RATE OF RISE</Heading>
      <Fig.Guide from={[side, 254]} to={[side + width, 254]} />
      <Fig.Guide from={hinge} to={[side + width, hinge[1]]} />
      {decades.map(({ from: since, rate: per }, k) => {
        const lean = Math.atan(per * pitch)
        const end = Fig.polar(hinge, { angle: -lean, radius: 200 })
        return (
          <g key={since}>
            <Fig.Path d={line([hinge, end])} strokeWidth={0.9} />
            <Fig.Angle
              at={hinge}
              from={0}
              to={-lean}
              radius={k ? 126 : 184}
              label={`${per.toFixed(2)} ppm/yr`}
              strokeWidth={0.7}
              attrs={fine}
            />
            <Label
              at={[end[0] + (k ? 6 : 22), end[1] - (k ? 2 : 12)]}
              anchor={k ? "start" : "end"}
              size={9.5}
              tone="muted"
            >
              {`${since}–${since + 9}`}
            </Label>
          </g>
        )
      })}
      <Label at={[side, 280]} size={21}>
        {`${factor.toFixed(1)}×`}
      </Label>
      <Label at={[side + 64, 273]} size={10}>
        Last full decade
      </Label>
      <Label at={[side + 64, 287]} size={10} tone="muted">
        vs. first full decade
      </Label>
    </>
  )
}
