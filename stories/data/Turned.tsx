import { path, scale, text, type Mark } from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { phase } from "../animation/drawing"
import type { Turn } from "../animation/sheet"
import { clamp, each, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { hue, month } from "./chart"
import { first, months } from "./sets/temperature"

type V = Fig.Point3

const annual = months.map((row) => row.reduce((sum, value) => sum + value, 0) / row.length)
const years = annual.length
const last = first + years - 1
/** Model units along the axis for one year. */
const step = 4
const length = years * step
/** The anomaly that turns down to nothing, in °C. Radius counts up from there. */
const floor = -1
const gain = 40
const radius = (anomaly: number) => (anomaly - floor) * gain
/** Where a year starts along the axis. A fraction is a part of the year. */
const along = (index: number) => index * step - length / 2
const sides = 32
const stock = radius(Math.max(...annual)) + 7

const lay = { rotate: { y: Fig.turn / 4 }, at: [-length / 2, 0, 0] } as const
// The quarter toward the viewer and above the axis comes off, so both cut faces show.
const quarter: space.Plane[] = [{ normal: [0, -1, 0] }, { normal: [0, 0, 1] }]
/** A bar turned between two stations along the axis, stepped where its radius changes. */
const turned = (from: number, radii: readonly number[]) =>
  space.cut(
    space.place(
      space.lathe(
        [
          [0, from * step],
          ...radii.flatMap((r, i): Fig.Point[] => [
            [r, (from + i) * step],
            [r, (from + i + 1) * step],
          ]),
          [0, (from + radii.length) * step],
        ],
        { steps: sides },
      ),
      lay,
    ),
    quarter,
  )

// One part per decade, as an assembly drawing would have it: neighbors hatch opposite ways.
const decades = Map.groupBy(each(years), (index) => Math.floor((first + index) / 10))
const parts = [...decades.values()].map((indices) => ({
  from: indices[0]!,
  to: indices.at(-1)! + 1,
  solid: turned(
    indices[0]!,
    indices.map((index) => radius(annual[index]!)),
  ),
}))

// A carbide insert on its shank, tip down at the origin, trailing over the finished work.
const insert = space.place(
  space.extrude(
    [
      [0, 0],
      [-2, 9],
      [-2, 46],
      [-13, 46],
      [-13, 9],
      [-9, 4],
    ],
    { depth: 6 },
  ),
  { rotate: { x: Fig.turn / 4 } },
)

const signed = (value: number, digits = 2) =>
  (value < 0 ? "−" : "+") + Math.abs(value).toFixed(digits) + " °C"
const hottest = annual.indexOf(Math.max(...annual))
const coldest = annual.indexOf(Math.min(...annual))
const below = annual.findLastIndex((value) => value < 0)
/** Least-squares warming over the years from an index on, in °C per decade. */
function trend(from: number) {
  const n = years - from
  const mx = from + (n - 1) / 2
  const my = annual.slice(from).reduce((sum, value) => sum + value, 0) / n
  let top = 0,
    bottom = 0
  for (let i = from; i < years; i++) {
    top += (i - mx) * (annual[i]! - my)
    bottom += (i - mx) ** 2
  }
  return (top / bottom) * 10
}
const since = 1975 - first
const pace = trend(since)
const early = annual.slice(0, 20).reduce((sum, value) => sum + value, 0) / 20
const late = annual.slice(-10).reduce((sum, value) => sum + value, 0) / 10

// The bed's rule and the °C scale stand in the plane of the upright cut, so they read like a chart.
const upright = { rotate: { x: Fig.turn / 4 } } as const
const rule: Mark[] = [
  scale({
    kind: "linear",
    from: [-length / 2, stock + 8],
    length,
    steps: years,
    major: 10,
    majorLength: 3,
    minorLength: 3,
    opacity: 0.5,
  }),
  ...each(years + 1)
    .filter((index) => (first + index) % 10 === 0)
    .flatMap((index) => {
      const x = along(index)
      const score = (first + index) % 20 === 0
      const tick = path(`M${x} ${stock + 8}V${stock + (score ? 19 : 14)}`, { strokeWidth: 0.8 })
      return score
        ? [
            tick,
            text(String(first + index), {
              at: [x, stock + 28],
              attrs: { "font-size": 10 },
            }),
          ]
        : [tick]
    }),
]
const degrees = [-0.5, 0, 0.5, 1]
const gauge: Mark[] = [
  path(`M${-length / 2 - 14} 0V${-radius(1.25)}`, { strokeWidth: 0.8 }),
  ...degrees.flatMap((value) => [
    path(`M${-length / 2 - 14} ${-radius(value)}h-6`, { strokeWidth: 0.8 }),
    text(value === 0 ? "0" : signed(value, 1).replace(" °C", ""), {
      at: [-length / 2 - 24, -radius(value)],
      attrs: { "font-size": 9.5, "text-anchor": "end" },
    }),
  ]),
  text("°C", { at: [-length / 2 - 14, -radius(1.25) - 9], attrs: { "font-size": 9.5 } }),
]
/** The 1951 to 1980 mean, as a line along each cut face. */
const baseline = (to: number) =>
  path(`M${-length / 2} ${-radius(0)}H${along(to)}`, {
    strokeWidth: 0.8,
    attrs: { "stroke-dasharray": "7 3 1.5 3" },
  })

/** One stripe per year on the level cut, blue below the baseline and orange above. */
const stripes = (to: number): Mark[] =>
  each(Math.ceil(to - 1e-9)).map((index) => {
    const value = annual[index]!
    const end = Math.min(index + 1, to)
    return path(`M${along(index)} 0H${along(end)}V${radius(value)}H${along(index)}Z`, {
      fill: value < 0 ? hue.blue : hue.orange,
      stroke: "none",
      attrs: { "fill-opacity": 0.12 + 0.62 * clamp(Math.abs(value) / 1.3) },
    })
  })

const dial = { center: [822, 388] as Fig.Point, gain: 33, reach: 84 }
const around = (index: number, anomaly: number) =>
  Fig.polar(dial.center, {
    angle: ((index + 0.5) / 12 - 0.25) * Fig.turn,
    radius: (anomaly - floor) * dial.gain,
  })
const loop = (row: readonly number[]) =>
  "M" +
  row
    .map((value, index) =>
      around(index, value)
        .map((v) => v.toFixed(2))
        .join(" "),
    )
    .join("L") +
  "Z"

export function Turned({ progress, turn }: { progress: number; turn: Turn }) {
  // The tool crosses the bar, the camera lifts off the elevation, then a year at a time is read.
  const done = years * clamp(progress / 0.3)
  const lift = phase(progress, [0.31, 0.45])
  const read = phase(progress, [0.47, 0.86])
  const settle = phase(progress, [0.88, 0.97])
  const scan = Math.min(years - 1, Math.floor(lerp(0, years, read)))
  const cutting = done < years - 1e-6
  const tool = Math.min(years - 1, Math.floor(done))
  // The year the sheet reads out: under the tool, then under the scan, then the hottest.
  const shown = cutting ? tool : settle > 0 ? hottest : scan

  const camera = space.camera({
    origin: [lerp(388, 360, lift), lerp(232, 252, lift)],
    azimuth: -Fig.turn / 4 - 0.52 * lift + 0.1 * Math.sin(read * Math.PI) + turn.azimuth,
    elevation: 0.44 * lift + turn.elevation,
    zoom: lerp(1.06, 1.09, lift),
  })
  const at = camera.project

  const edge = along(done)
  const work = parts.flatMap(({ from, to, solid }): space.Part[] =>
    to <= done
      ? [{ solid, pitch: 4 }]
      : done - from > 0.02
        ? [{ solid: space.cut(solid, { normal: [1, 0, 0], offset: edge }), pitch: 4 }]
        : [],
  )
  const blank: space.Part[] = cutting
    ? [
        {
          solid: space.cut(
            space.place(
              space.lathe(
                [
                  [0, done * step],
                  [stock, done * step],
                  [stock, length],
                  [0, length],
                ],
                { steps: sides },
              ),
              lay,
            ),
            quarter,
          ),
          tone: "muted",
          pitch: 9,
        },
        {
          solid: space.place(insert, {
            at: [edge, 0, radius(annual[tool]!)],
          }),
          tone: "accent",
          fill: "currentColor",
          attrs: { "fill-opacity": 0.3 },
        },
      ]
    : []
  // The year being read, a hair proud of the work so it takes the accent.
  const reading: space.Part[] =
    !cutting && lift > 0.5
      ? [
          {
            solid: turned(shown, [radius(annual[shown]!) + 0.9]),
            tone: "accent",
            fill: "currentColor",
            pitch: 2.4,
            attrs: { "fill-opacity": 0.55 },
          },
        ]
      : []
  const { mark, sees } = space.view(camera, [
    ...work,
    ...blank,
    ...reading,
    space.surface(stripes(done)),
    space.surface([baseline(done)], { attrs: { opacity: 0.8 } }),
    space.surface([baseline(done)], { ...upright, attrs: { opacity: 0.8 } }),
    space.surface(rule, { ...upright, tone: "muted" }),
    space.surface(gauge, { ...upright, tone: "muted" }),
  ])

  const crest = (index: number): V => [along(index + 0.5), 0, radius(annual[index]!)]
  const row = months[shown]!
  const warm = row.indexOf(Math.max(...row))
  const cool = row.indexOf(Math.min(...row))
  const note = (point: V) => (sees(point) ? settle : settle * 0.25)
  const wall: V = [along(years), 0, radius(early)]
  const top: V = [along(years), 0, radius(late)]

  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>GLOBAL TEMPERATURE, TURNED · {`${first}–${last}`}</Heading>
      <Label at={[42, 58]} tone="muted" size={9.5}>
        {`One disc a year. Radius = mean anomaly + ${-floor} °C. Dash-dot: the 1951–1980 mean.`}
      </Label>
      <g opacity={lift}>
        {(
          [
            [hue.blue, "below the mean"],
            [hue.orange, "above it"],
          ] as const
        ).map(([fill, name], index) => (
          <g key={name}>
            <rect
              x={42 + index * 118}
              y={70}
              width={9}
              height={9}
              fill={fill}
              fillOpacity={0.6}
              stroke="none"
            />
            <Label at={[56 + index * 118, 75]} tone="muted" size={9.5}>
              {name}
            </Label>
          </g>
        ))}
      </g>

      {cutting ? (
        <Label
          at={[at([edge, 0, stock + 20])[0] - 22, at([edge, 0, stock + 20])[1]]}
          anchor="end"
          tone="accent"
        >
          {String(first + tool)}
        </Label>
      ) : null}

      <g opacity={settle}>
        <Fig.Guide from={at([along(10), 0, radius(early)])} to={at(wall)} dashed />
        {settle > 0 ? (
          <Fig.Dimension
            from={at(wall)}
            to={at(top)}
            offset={30}
            label={signed(late - early)}
            strokeWidth={0.7}
            attrs={{ "font-size": 10.5 }}
          />
        ) : null}
      </g>
      <Note
        at={at(crest(coldest))}
        to={[182, 122]}
        title={`${first + coldest}  ${signed(annual[coldest]!)}`}
        detail="coldest in this series"
        opacity={note(crest(coldest))}
      />
      <Note
        at={at(crest(below))}
        to={[362, 104]}
        title={`${first + below}`}
        detail="last year below the mean"
        opacity={note(crest(below))}
      />
      <Note
        at={at(crest(hottest))}
        to={[590, 84]}
        title={`${first + hottest}  ${signed(annual[hottest]!)}`}
        detail={`hottest of ${years} years`}
        tone="accent"
        opacity={note(crest(hottest))}
      />
      <Note
        at={at([along(since + (years - since) / 2), -radius(annual[since + 25]!) * 0.5, 0])}
        to={[250, 452]}
        title={`${signed(pace)} per decade`}
        detail={`least squares, ${first + since} to ${last}`}
        opacity={settle}
      />

      <g>
        <Fig.Scale
          kind="radial"
          center={dial.center}
          radius={dial.reach}
          steps={12}
          major={1}
          majorLength={5}
          tone="muted"
        />
        <circle
          cx={dial.center[0]}
          cy={dial.center[1]}
          r={-floor * dial.gain}
          strokeWidth={0.8}
          strokeDasharray="7 3 1.5 3"
          opacity={0.8}
        />
        <Fig.Path d={loop(months[0]!)} tone="muted" strokeWidth={0.7} opacity={0.7} />
        <Fig.Path
          d={loop(row)}
          tone="accent"
          strokeWidth={1.4}
          fill="currentColor"
          attrs={{ "fill-opacity": 0.14 }}
        />
        {row.map((value, index) => (
          <Fig.Point
            key={index}
            at={around(index, value)}
            radius={1.6}
            tone="accent"
            opacity={index === warm || index === cool ? 1 : 0.5}
          />
        ))}
        {each(12).map((index) => (
          <Label
            key={index}
            at={Fig.polar(dial.center, {
              angle: ((index + 0.5) / 12 - 0.25) * Fig.turn,
              radius: dial.reach + 14,
            })}
            anchor="middle"
            size={9}
            tone="muted"
          >
            {month(index + 1)[0]}
          </Label>
        ))}
        <Label
          at={[dial.center[0] - dial.reach - 22, dial.center[1] - dial.reach - 22]}
          size={9}
          tone="muted"
        >
          {`MONTH BY MONTH · thin line: ${first}`}
        </Label>
      </g>

      <Readout
        at={[722, 68]}
        width={196}
        title={cutting ? "Turning" : "One year, twelve months"}
        rows={
          cutting
            ? [
                ["Year at the tool", String(first + tool), true],
                ["Mean anomaly", signed(annual[tool]!), true],
                [`Highest, ${month(warm + 1)}`, signed(row[warm]!)],
                [`Lowest, ${month(cool + 1)}`, signed(row[cool]!)],
                ["Discs turned", `${Math.floor(done)} of ${years}`],
                ["At the axis", signed(floor, 0)],
              ]
            : [
                ["Year", String(first + shown), settle === 0],
                ["Mean anomaly", signed(annual[shown]!), settle === 0],
                [`Highest, ${month(warm + 1)}`, signed(row[warm]!)],
                [`Lowest, ${month(cool + 1)}`, signed(row[cool]!)],
                [`${first}–${first + 19} mean`, signed(early)],
                [`${last - 9}–${last} mean`, signed(late)],
              ]
        }
      />
    </>
  )
}
