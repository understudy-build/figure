import * as Fig from "@understudy-build/figure/react"

import { line, paper, phase } from "../animation/drawing"
import { clamp, degrees, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { count, linear, ticks } from "./chart"
import { cities, frost, troops } from "./sets/troops"

type Position = (typeof troops)[number]
const longitudes = troops.map(({ at }) => at[0])
const west = Math.min(...longitudes)
const east = Math.max(...longitudes)
const latitudes = troops.map(({ at }) => at[1])
const north = Math.max(...latitudes)
const latitude = (north + Math.min(...latitudes)) / 2
const x = linear([west, east], [110, 882])
const unit = (x(east) - x(west)) / ((east - west) * Math.cos(latitude * degrees))
const project = ([lon, lat]: Fig.Point): Fig.Point => [x(lon), 135 + (north - lat) * unit]
const menPerUnit = 5000

function road(points: readonly Position[]) {
  let distance = 0
  const legs = points.slice(1).map((end, i) => {
    const start = points[i]!
    const from = project(start.at)
    const to = project(end.at)
    const dx = to[0] - from[0],
      dy = to[1] - from[1]
    const length = Math.hypot(dx, dy)
    const begin = distance
    distance += length
    return {
      from,
      to,
      length,
      begin,
      finish: distance,
      normal: [-dy / length, dx / length] as Fig.Point,
      survivors: start.survivors,
      loss: start.survivors - end.survivors,
    }
  })
  return { legs, distance, start: points[0]!, end: points.at(-1)! }
}

type Road = ReturnType<typeof road>
const roads = Array.from(Map.groupBy(troops, (p) => p.direction + p.group).values(), road)
const advances = roads.filter((r) => r.start.direction === "advance")
const retreats = roads.filter((r) => r.start.direction === "retreat").toReversed()
const advance = advances.find((r) => r.start.group === 1)!
const retreat = retreats.find((r) => r.start.group === 1)!
const opening = advances.reduce((sum, r) => sum + r.start.survivors, 0)
const moscow = advance.end.survivors
// One detached column's record ends at the Berezina. Count only those at the western terminus.
const returned = retreats.filter((r) => r.end.at[0] === retreat.end.at[0])
const closing = returned.reduce((sum, r) => sum + r.end.survivors, 0)
const detachment = returned.find((r) => r !== retreat)!
const worst = roads.flatMap((r) => r.legs).reduce((a, b) => (a.loss > b.loss ? a : b))
const percent = (n: number) => ((n / opening) * 100).toFixed(1) + "%"

function along(r: Road, distance: number) {
  const leg = r.legs.find((l) => l.finish > distance) ?? r.legs.at(-1)!
  const t = clamp((distance - leg.begin) / leg.length)
  const at: Fig.Point = [lerp(leg.from[0], leg.to[0], t), lerp(leg.from[1], leg.to[1], t)]
  return { leg, at, survivors: distance >= r.distance ? r.end.survivors : leg.survivors }
}

// The main retreat runs west throughout. Longitude links its profile to the thermometer.
function crossing(px: number) {
  const leg = retreat.legs.find((l) => l.to[0] <= px)!
  return lerp(leg.from[1], leg.to[1], (px - leg.from[0]) / (leg.to[0] - leg.from[0]))
}

function section(at: Fig.Point, { normal, survivors }: { normal: Fig.Point; survivors: number }) {
  const edge = (r: number): Fig.Point => [at[0] + normal[0] * r, at[1] + normal[1] * r]
  const half = survivors / (2 * menPerUnit)
  return [edge(-half), edge(half)] as const
}

// Meet the two offset edges on the angle bisector. At a change in strength, step
// along that bisector, keeping each straight run parallel and exactly to scale.
function outline(route: Road, head: ReturnType<typeof along>) {
  const left: Fig.Point[] = [],
    right: Fig.Point[] = []
  const add = ([a, b]: readonly [Fig.Point, Fig.Point]) => {
    left.push(a)
    right.push(b)
  }
  for (const [i, leg] of route.legs.entries()) {
    const previous = route.legs[i - 1]
    if (previous) {
      const [a, b] = previous.normal,
        [c, d] = leg.normal
      const scale = 1 + a * c + b * d
      const normal: Fig.Point = [(a + c) / scale, (b + d) / scale]
      add(section(leg.from, { normal, survivors: previous.survivors }))
      if (previous.survivors !== leg.survivors)
        add(section(leg.from, { normal, survivors: leg.survivors }))
    } else add(section(leg.from, leg))
    if (leg === head.leg) break
  }
  // Just after a turn, the inside end of the moving cross-section can still
  // lie in the preceding band. Stop the new edge where it meets the bisector,
  // otherwise the outline folds back and the hatch cuts a hole in the bend.
  const cap = section(head.at, head.leg)
  const [nx, ny] = head.leg.normal
  const forward = ([px, py]: Fig.Point) => (px - head.at[0]) * ny - (py - head.at[1]) * nx
  const l = forward(left.at(-1)!),
    r = forward(right.at(-1)!)
  const meet = (): Fig.Point => [
    lerp(cap[0][0], cap[1][0], l / (l - r)),
    lerp(cap[0][1], cap[1][1], l / (l - r)),
  ]
  add([l > 0 && r <= 0 ? meet() : cap[0], r > 0 && l <= 0 ? meet() : cap[1]])
  return line([...left, ...right.toReversed()]) + "Z"
}

function Band({ d, direction }: { d: string; direction: Position["direction"] }) {
  const back = direction === "retreat"
  const tone = back ? "accent" : "ink"
  return (
    <>
      <Fig.Path d={d} stroke={paper} fill={paper} strokeWidth={back ? 3.2 : 2} />
      <Fig.Hatch
        d={d}
        angle={((back ? 1 : -1) * Fig.turn) / 8}
        pitch={back ? 2 : 3.6}
        strokeWidth={back ? 0.9 : 0.75}
        tone={tone}
      />
      <Fig.Path d={d} strokeWidth={back ? 1 : 0.75} tone={tone} />
    </>
  )
}

const cold = frost.reduce((a, b) => (a.degrees < b.degrees ? a : b))
const celsius = (value: number) => value * 1.25
const formatDate = (value: string | null) =>
  value ? value.slice(0, 3) + " " + Number(value.slice(3)) : "undated"
const y = linear([0, cold.degrees], [370, 464])
const readings = frost.map(({ longitude, degrees: temperature, date }) => ({
  temperature,
  date,
  at: [x(longitude), y(temperature)] as Fig.Point,
}))
const levels = ticks([cold.degrees, 0], 3)

function Temperature({ position }: { position: number }) {
  const curve = readings.filter((f) => f.at[0] >= position).map((f) => f.at)
  const next = readings[curve.length]
  const last = curve.at(-1)
  if (next && last)
    curve.push([position, lerp(last[1], next.at[1], (last[0] - position) / (last[0] - next.at[0]))])
  return (
    <>
      <Heading at={[42, 337]}>RETREAT / RÉAUMUR TO CELSIUS</Heading>
      <Label at={[78, 355]} anchor="end" tone="muted" size={10}>
        °Ré
      </Label>
      <Label at={[888, 355]} tone="muted" size={10}>
        °C
      </Label>
      {levels.map((value) => (
        <g key={value}>
          <Fig.Guide
            from={[94, y(value)]}
            to={[882, y(value)]}
            dashed={value !== 0}
            strokeWidth={0.65}
          />
          <Label at={[78, y(value)]} anchor="end" size={10}>
            {value}
          </Label>
          <Label at={[888, y(value)]} size={10}>
            {celsius(value)}
          </Label>
        </g>
      ))}
      <Fig.Scale
        kind="linear"
        from={[0, 0]}
        length={y(cold.degrees) - y(0)}
        steps={-cold.degrees}
        major={10}
        majorLength={8}
        minorLength={3}
        strokeWidth={0.7}
        attrs={{ transform: `translate(94 ${y(0)}) rotate(90)` }}
      />
      <Fig.Path
        d={line(readings.map((f) => f.at))}
        strokeWidth={0.8}
        opacity={0.35}
        attrs={{ "stroke-dasharray": "3 5" }}
      />
      {curve.length > 1 ? <Fig.Path d={line(curve)} strokeWidth={1.5} tone="accent" /> : null}
      {readings.map(({ at, temperature, date: when }) => (
        <g key={at[0]} opacity={clamp((at[0] - position) / 10)}>
          <Fig.Guide from={[at[0], crossing(at[0])]} to={at} strokeWidth={0.7} />
          <Fig.Point at={at} radius={2.7} tone="accent" open />
          {temperature !== cold.degrees ? (
            <Label at={[at[0], at[1] + (when ? 14 : 22)]} anchor="middle" size={10}>
              {formatDate(when)}
            </Label>
          ) : null}
        </g>
      ))}
      <Note
        at={[x(cold.longitude), y(cold.degrees)]}
        to={[360, 480]}
        title={`Coldest · ${formatDate(cold.date)}`}
        detail={`${cold.degrees} °Ré / ${celsius(cold.degrees)} °C`}
        opacity={clamp((x(cold.longitude) - position) / 18)}
        tone="accent"
      />
    </>
  )
}

const places: Record<string, Fig.Point> = {
  Kowno: [-37, -5],
  Wilna: [0, -20],
  Polotzk: [0, -15],
  Witebsk: [0, -38],
  Smolensk: [0, -36],
  Moscou: [0, -28],
  Studienska: [0, 40],
  Mojaisk: [0, -32],
  Orscha: [0, 37],
  Chjat: [0, -32],
}

export function March({ progress }: { progress: number }) {
  const departure = 0.51
  const back = progress >= departure
  const out = clamp(progress / 0.43) * advance.distance
  const home = clamp((progress - departure) / (0.97 - departure)) * retreat.distance
  const head = back ? along(retreat, home) : along(advance, out)
  const [a, b] = section(head.at, { normal: head.leg.normal, survivors: head.survivors })
  const position = back ? head.at[0] : x(east)
  const reading = readings.findLast((f) => f.at[0] >= position)
  // On narrow sections keep the arrows at scale and put their label below the band.
  const wide = head.survivors / menPerUnit >= 64
  const tag: Fig.Point = [head.at[0], Math.max(a[1], b[1]) + 17]
  function visibility([cx, cy]: Fig.Point, name: string) {
    if (wide) return clamp((Math.hypot(cx - head.at[0], cy - head.at[1]) - 45) / 10)
    const gap = Math.hypot(
      Math.max(0, Math.abs(cx - tag[0]) - 25 - name.length * 3.2),
      Math.max(0, Math.abs(cy - tag[1]) - 15),
    )
    return clamp(gap / 9)
  }

  return (
    <>
      <Heading at={[42, 42]}>MINARD’S MARCH, LINED</Heading>
      <Label at={[42, 62]} size={11}>
        Napoleon’s Russian campaign
      </Label>
      <Label
        at={[42, 79]}
        size={10}
        tone="muted"
      >{`1 unit of width = ${count(menPerUnit)} men`}</Label>
      {(["advance", "retreat"] as const).map((direction, i) => (
        <g key={direction}>
          <Band d={`M242 ${44 + 22 * i}h30v12h-30Z`} direction={direction} />
          <Label
            at={[281, 50 + 22 * i]}
            size={10}
            tone={direction === "advance" ? "ink" : "accent"}
          >
            {direction === "advance" ? "Advance" : "Retreat"}
          </Label>
        </g>
      ))}
      {(
        [
          ["Departed", count(opening)],
          ["At Moscou", count(moscow)],
          ["Returned", count(closing)],
          ["Strength lost", percent(opening - closing)],
        ] as const
      ).map(([label, value], i) => (
        <g key={label}>
          <Heading at={[386 + 143 * i, 42]}>{label.toUpperCase()}</Heading>
          <Label at={[386 + 143 * i, 68]} size={23} tone={i > 1 ? "accent" : "ink"}>
            {value}
          </Label>
        </g>
      ))}
      {roads.map((r) => (
        <Fig.Path
          key={r.start.direction + r.start.group}
          d={line([r.legs[0]!.from, ...r.legs.map((l) => l.to)])}
          strokeWidth={1}
          opacity={0.45}
          tone={r.start.direction === "advance" ? "ink" : "accent"}
          attrs={{ "stroke-dasharray": "4 4" }}
        />
      ))}
      <Temperature position={position} />
      {advances.map((route) =>
        out > 0 ? (
          <Band key={route.start.group} d={outline(route, along(route, out))} direction="advance" />
        ) : null,
      )}
      {retreats.map((route) => {
        // Detached columns have no dates. Pace each by the main column's passage
        // between its departure and arrival longitudes.
        const start = route.legs[0]!.from[0]
        const end = route.legs.at(-1)!.to[0]
        const distance =
          route === retreat ? home : route.distance * clamp((start - position) / (start - end))
        return distance > 0 ? (
          <Band
            key={route.start.group}
            d={outline(route, along(route, distance))}
            direction="retreat"
          />
        ) : null
      })}
      <g opacity={phase(progress, [0.966, 0.985])}>
        <Fig.Leader
          at={along(detachment, detachment.distance - 24).at}
          to={[94, 250]}
          tone="accent"
          label={count(detachment.end.survivors)}
          strokeWidth={0.75}
          attrs={{ "font-size": 12 }}
        />
      </g>
      <Note
        at={worst.to}
        to={[300, 115]}
        title={`Largest drop · ${count(worst.loss)}`}
        detail={`${count(worst.survivors)} to ${count(worst.survivors - worst.loss)} men`}
        opacity={phase(out, [worst.finish, worst.finish + 44])}
      />
      {cities.map(({ at, name }) => {
        const offset = places[name]
        if (!offset) return null
        const text = name === "Studienska" ? name + " · Berezina" : name
        const pt = project(at)
        const label: Fig.Point = [pt[0] + offset[0], pt[1] + offset[1]]
        return (
          <g key={name}>
            <Fig.Point at={pt} radius={2.8} open strokeWidth={1.3} />
            <Label at={label} anchor="middle" size={10.5} opacity={visibility(label, text)}>
              {text}
            </Label>
          </g>
        )
      })}
      <Readout
        at={[644, 271]}
        width={131}
        title="Main column"
        rows={[
          ["Direction", back ? "Retreat" : "Advance"],
          ["Survivors", count(head.survivors), true],
          ["Of initial army", percent(head.survivors)],
          ["Last temp.", reading ? `${celsius(reading.temperature)} °C` : "—"],
        ]}
      />
      <Fig.Path d={line([a, b])} stroke={paper} strokeWidth={3} />
      <Fig.Dimension
        from={a}
        to={b}
        label={wide ? count(head.survivors) : ""}
        offset={0}
        tone="accent"
        strokeWidth={1.2}
        attrs={{ "font-size": 11 }}
      />
      {!wide ? (
        <>
          <Fig.Path d={line([head.at, [tag[0], tag[1] - 9]])} tone="accent" strokeWidth={0.75} />
          <Label at={tag} tone="accent" anchor="middle" size={12}>
            {count(head.survivors)}
          </Label>
        </>
      ) : null}
    </>
  )
}
