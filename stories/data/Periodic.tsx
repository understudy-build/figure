import { text } from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { accent, phase } from "../animation/drawing"
import type { Turn } from "../animation/sheet"
import { lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { hue, ticks } from "./chart"
import { elements, type Element } from "./sets/elements"

type V = Fig.Point3

// The floor plan: eighteen groups across, seven periods deep, the f block set apart in front.
const ends = [2, 10, 18, 36, 54, 86, 118]
const cell = 20
const tile = 1
const tall = 100
// The f block stands this many rows in front of its own period, and the plan is centered.
const gap = 2
const middle = (ends.length + gap) / 2

/** The group of the element at a place in its period, or nothing inside the f block. */
function groupOf(period: number, index: number): number | undefined {
  if (period === 1) return index === 1 ? 1 : 18
  if (period < 4) return index <= 2 ? index : index + 10
  if (period < 6 || index <= 2) return index
  return index <= 17 ? undefined : index - 14
}

const families = [
  {
    name: "Alkali, alkaline earth",
    color: hue.orange,
    blocks: ["Alkali metal", "Alkaline earth metal"],
  },
  {
    name: "Transition, post-transition",
    color: hue.blue,
    blocks: ["Transition metal", "Post-transition metal"],
  },
  {
    name: "Nonmetal, metalloid, halogen",
    color: hue.green,
    blocks: ["Nonmetal", "Metalloid", "Halogen"],
  },
  { name: "Noble gas", color: accent, blocks: ["Noble gas"] },
  { name: "Lanthanide, actinide", color: hue.gold, blocks: ["Lanthanide", "Actinide"] },
].map(({ name, color, blocks }) => ({
  name,
  color,
  blocks,
  count: elements.filter(({ block }) => blocks.includes(block)).length,
}))

function seat(element: Element) {
  const { number, block } = element
  const family = families.find(({ blocks }) => blocks.includes(block))!
  const period = ends.findIndex((end) => number <= end) + 1
  const index = number - (ends[period - 2] ?? 0)
  const group = groupOf(period, index)
  const row = group === undefined ? period + gap : period - 1
  return {
    ...element,
    color: family.color,
    period,
    group,
    x: ((group ?? index) - 9.5) * cell,
    y: (middle - row) * cell,
  }
}

const atoms = elements.map(seat)
type Atom = (typeof atoms)[number]

type Key = "density" | "melts" | "ionization" | "electronegativity"
type Valued = Atom & { value: number }

function property({
  key,
  view,
  name,
  unit,
  show,
  pattern,
}: {
  key: Key
  view: { azimuth: number; elevation: number }
  name: string
  unit: string
  show: (value: number) => string
  pattern: (facts: { ranked: Valued[]; rows: Valued[][] }) => string
}) {
  const ranked = atoms
    .flatMap((atom): Valued[] => {
      const value = atom[key]
      return value === null ? [] : [{ ...atom, value }]
    })
    .toSorted((a, b) => b.value - a.value)
  const peak = ranked[0]!.value
  // Each period's elements from the highest down, for periods with more than one value.
  const rows = ends
    .map((_, i) => ranked.filter(({ period }) => period === i + 1))
    .filter((row) => row.length > 1)
  const marks = ticks([0, peak])
  return {
    name,
    view,
    unit,
    show,
    peak,
    ranked,
    leaders: ranked.slice(0, 3),
    marks,
    columns: atoms.map((atom) => {
      const value = atom[key]
      return value === null
        ? { height: tile, paint: 0 }
        : { height: (value / peak) * tall, paint: 1 }
    }),
    sentence: wrap(pattern({ ranked, rows }), 32),
  }
}

const alkali = ({ block }: Valued) => block === "Alkali metal"
const noble = ({ block }: Valued) => block === "Noble gas"
const properties = [
  property({
    key: "density",
    view: { azimuth: -0.26, elevation: 0.7 },
    name: "Density",
    unit: "g/cm³",
    show: (value) => value.toString(),
    pattern: ({ ranked }) => {
      const highest = ranked.slice(0, 10)
      const period = highest[0]!.period
      const line = highest
        .filter((atom) => atom.period === period)
        .toSorted((a, b) => a.number - b.number)
      return `${line.length} of the ${highest.length} densest elements sit side by side in period ${period}, from ${line[0]!.name.toLowerCase()} to ${line.at(-1)!.name.toLowerCase()}.`
    },
  }),
  property({
    key: "melts",
    view: { azimuth: -0.13, elevation: 0.8 },
    name: "Melting point",
    unit: "K",
    show: (value) => value.toString(),
    pattern: ({ rows }) => {
      const peaks = rows.map((row) => row[0]!)
      const metal = peaks.filter(({ block }) => block === "Transition metal")
      const low = rows.filter((row) => noble(row.at(-1)!))
      return `Transition metals lead periods ${metal.map(({ period }) => period).join(", ")} (${metal.map(({ symbol }) => symbol).join(", ")}). Noble gases have the lowest melting points in ${low.length} of ${rows.length} periods.`
    },
  }),
  property({
    key: "ionization",
    view: { azimuth: 0.42, elevation: 0.6 },
    name: "First ionization energy",
    unit: "eV",
    show: (value) => value.toFixed(2),
    pattern: ({ rows }) => {
      const peaks = rows.filter((row) => noble(row[0]!))
      const drops = rows.map((row) => row.at(-1)!).filter(alkali)
      return `Noble gases lead ${peaks.length} of ${rows.length} periods. All ${drops.length} alkali metals, from ${drops[0]!.name.toLowerCase()} to ${drops.at(-1)!.name.toLowerCase()}, rank lowest in their own period.`
    },
  }),
  property({
    key: "electronegativity",
    view: { azimuth: 0.22, elevation: 0.7 },
    name: "Electronegativity",
    unit: "Pauling",
    show: (value) => value.toFixed(2),
    pattern: ({ ranked, rows }) => {
      const highest = ranked.slice(0, 10)
      const groups = highest.flatMap(({ group }) => group ?? [])
      const low = rows.filter((row) => alkali(row.at(-1)!))
      return `The ${highest.length} highest values cluster in groups ${Math.min(...groups)} to ${Math.max(...groups)}. Alkali metals rank lowest in ${low.length} periods.`
    },
  }),
]

const side = cell - 4
const box = space.box([side, side, 1])
/** A column of any height from one shared box. */
const bar = ({ x, y }: Atom, height: number): space.Solid => ({
  ...box,
  points: box.points.map(([a, b, c]): V => [a + x, b + y, c * height]),
})
const engraved = { "font-size": 9 }
const letters = atoms.map(({ symbol }) => text(symbol, { at: [0, 0], attrs: engraved }))

const left = -9 * cell - 3,
  right = 9 * cell + 3,
  back = (middle + 0.5) * cell + 3
const post = left - 14
const periods = space.surface(
  ends.map((_, i) => text(String(i + 1), { at: [left - 5, (i - middle) * cell], attrs: engraved })),
  { tone: "muted" },
)

// Finish each change before the chapter stop, so seeking lands on the labelled drawing.
const move = 0.07
const center = 376

function wrap(sentence: string, width: number): string[] {
  const lines: string[] = []
  for (const word of sentence.split(" ")) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + word.length < width)
      lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** A name and a value on a line that rises from a column. */
function Flag({
  at: [x, y],
  to: [tx, ty],
  way,
  title,
  detail,
  tone = "ink",
  opacity,
}: {
  at: Fig.Point
  to: Fig.Point
  way: 1 | -1
  title: string
  detail: string
  tone?: Fig.Tone
  opacity: number
}) {
  const anchor = way === 1 ? "start" : "end"
  return (
    <g opacity={opacity} style={{ transition: "opacity 120ms" }}>
      <Fig.Path
        d={`M${x} ${y}L${tx} ${ty + 12}V${ty}`}
        strokeWidth={0.6}
        opacity={0.7}
        tone={tone}
      />
      <Fig.Point at={[x, y]} radius={2} tone={tone} />
      <Label at={[tx + way * 6, ty + 5]} anchor={anchor} tone={tone}>
        {title}
      </Label>
      <Label at={[tx + way * 6, ty + 18]} anchor={anchor} size={9.5} tone="muted">
        {detail}
      </Label>
    </g>
  )
}

export function Periodic({ progress, turn }: { progress: number; turn: Turn }) {
  const chapter = Math.min(Math.floor(progress * properties.length), properties.length - 1)
  const end = (chapter + 1) / properties.length
  const current = properties[chapter]!
  const next = properties[chapter + 1] ?? current
  const change = current === next ? 0 : phase(progress, [end - move, end])
  const now = change < 0.5 ? current : next
  const opacity = 1 - phase(Math.min(change, 1 - change), [0, 0.25])
  const columns = current.columns.map((column, i) => ({
    height: lerp(column.height, next.columns[i]!.height, change),
    paint: lerp(column.paint, next.columns[i]!.paint, change),
  }))
  // Shift the ranks to the margin as the viewer turns the rows under the leaders.
  const orbit = phase(Math.hypot(Math.acos(Math.cos(turn.azimuth)), turn.elevation), [0.25, 0.53])
  const angle =
    lerp(current.view.azimuth, next.view.azimuth, change) + 0.06 * (progress - 0.5) + turn.azimuth
  const elevation = Math.min(
    1.48,
    Math.max(0.2, lerp(current.view.elevation, next.view.elevation, change) + turn.elevation),
  )
  // Leave room for the front row when the viewer turns the long side towards the camera.
  const depth = Math.abs(Math.sin(angle)) * -post + Math.abs(Math.cos(angle)) * back
  const camera = space.camera({
    origin: [center, 304],
    target: [0, 0, 24],
    azimuth: -Fig.turn / 4 + angle,
    elevation,
    zoom: Math.min(1.4, 190 / (depth * Math.sin(elevation) + 24 * Math.cos(elevation))),
  })

  const level = (value: number) => (value / now.peak) * tall
  const { mark, sees } = space.view(camera, [
    {
      wires: [
        [
          [post, back, tall + 6],
          [post, back, 0],
          [right, back, 0],
        ],
      ],
      weight: 0.8,
    },
    {
      wires: now.marks.map((value): V[] => [
        [post - 4, back, level(value)],
        [post, back, level(value)],
      ]),
      weight: 0.8,
      attrs: { opacity },
    },
    {
      wires: now.marks.slice(1).map((value): V[] => [
        [post, back, level(value)],
        [right, back, level(value)],
      ]),
      weight: 0.6,
      attrs: { opacity: opacity * 0.3 },
    },
    periods,
    ...atoms.map((atom, i): space.Part => {
      const { height, paint } = columns[i]!
      const solid = bar(atom, height)
      return paint > 0.02
        ? {
            solid,
            fill: "currentColor",
            shade: now.leaders.some(({ number }) => number === atom.number),
            pitch: 3,
            weight: 0.85,
            attrs: { color: atom.color, "fill-opacity": 0.18 * paint },
          }
        : { solid, tone: "muted", weight: 0.7 }
    }),
    ...atoms.map((atom, i) =>
      space.surface([letters[i]!], {
        at: [atom.x, atom.y, columns[i]!.height],
        ...(columns[i]!.paint > 0.02 ? {} : { tone: "muted" as const }),
      }),
    ),
  ])

  const at = camera.project
  // The middle of a column's far top edge, so a leader leaves the symbol clear.
  const top = (atom: Atom, edge = 1): V => [
    atom.x,
    atom.y + (edge * side) / 2,
    columns[atom.number - 1]!.height,
  ]
  const rx = 714,
    width = 204
  const flags = now.leaders.map((atom, rank) => ({
    atom,
    rank,
    from: at(top(atom)),
    title: `${rank + 1}. ${atom.name}`,
    detail: `${now.show(atom.value)} ${now.unit}`,
  }))
  const way =
    flags.reduce((sum, { from }) => sum + from[0], 0) / flags.length > center + 80 ? -1 : 1
  const ceiling = Math.max(108, Math.min(...flags.map(({ from }) => from[1])) - 44)
  // The label farthest from the open side stands highest, so no leader crosses a label.
  const stair = flags.toSorted((a, b) => way * (a.from[0] - b.from[0]))
  // Leaders that rise from one line of sight fan out, 14 units apart.
  const edges: number[] = []
  for (const { from } of stair)
    edges.push(Math.max((edges.at(-1) ?? -Infinity) + 14, way * from[0]))
  const last = now.ranked.at(-1)!
  const base = top(last, last.period > 4 ? -1 : 1)
  const foot = at(base)
  const inward = foot[0] < center ? 1 : -1
  const label: Fig.Point =
    last.period > 4
      ? [foot[0] + inward * 34, 477]
      : [foot[0] + (foot[0] < rx - 110 ? 18 : -24), foot[1] - 48]
  const hatch = `M${rx} 328h10v10h-10Z`
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>PERIODIC TABLE, RAISED</Heading>
      <g opacity={opacity * phase(Math.cos(elevation), [0.2, 0.45])}>
        {now.marks.map((value) => (
          <Label
            key={value}
            opacity={sees([post, back, level(value)]) ? 1 : 0}
            at={at([post - 7, back, level(value)])}
            anchor="end"
            size={9.5}
            tone="muted"
          >
            {String(value)}
          </Label>
        ))}
        <Label at={at([post, back, tall + 12])} anchor="middle" size={9.5}>
          {now.unit}
        </Label>
      </g>
      <Label
        at={at([left - 5, (middle - ends.length - 0.9) * cell, 0])}
        anchor="middle"
        size={9}
        tone="muted"
        opacity={1 - orbit}
      >
        period
      </Label>
      <g opacity={opacity * (1 - orbit)}>
        {stair.map(({ atom, rank, from, title, detail }, i) => (
          <Flag
            key={atom.symbol}
            at={from}
            to={[way * edges[i]!, ceiling - (flags.length - 1 - i) * 30]}
            way={way}
            title={title}
            detail={detail}
            tone={rank === 0 ? "accent" : "ink"}
            opacity={sees(top(atom)) ? 1 : 0}
          />
        ))}
        <Note
          at={foot}
          to={label}
          title={`Low · ${last.name}`}
          detail={`${now.show(last.value)} ${now.unit}`}
          opacity={sees(base) ? 1 : 0}
        />
      </g>
      <Readout
        at={[rx, 76]}
        width={width}
        title={now.name}
        rows={[
          ["Scale", now.unit],
          ["Highest", `${now.ranked[0]!.symbol} ${now.show(now.peak)}`, true],
          ["Lowest", `${last.symbol} ${now.show(last.value)}`],
          ["With a value", `${now.ranked.length} of ${atoms.length}`],
        ]}
      />
      {now.sentence.map((line, i) => (
        <Label key={line} at={[rx, 184 + i * 14]} size={10} opacity={opacity}>
          {line}
        </Label>
      ))}
      {orbit > 0 && (
        <g opacity={opacity * orbit}>
          {flags.map(({ title, detail, rank }) => (
            <g key={title}>
              <Label at={[rx, 263 + rank * 17]} size={10}>
                {title}
              </Label>
              <Label at={[rx + width, 263 + rank * 17]} anchor="end" size={10}>
                {detail}
              </Label>
            </g>
          ))}
        </g>
      )}
      <Fig.Path d={hatch} tone="muted" strokeWidth={0.9} />
      <Fig.Hatch d={hatch} pitch={3} angle={Fig.turn / 8} tone="muted" strokeWidth={0.6} />
      <Label at={[rx + 17, 333.5]} size={9.5} tone="muted">
        {`Top ${now.leaders.length} values`}
      </Label>
      <Fig.Path d={`M${rx} 345h10v10h-10Z`} tone="muted" strokeWidth={0.9} />
      <Label at={[rx + 17, 350.5]} size={9.5} tone="muted">
        No reported value
      </Label>
      <Label at={[rx + width, 350.5]} anchor="end" size={9.5} tone="muted">
        {String(atoms.length - now.ranked.length)}
      </Label>
      <Heading at={[rx, 388]}>FAMILIES</Heading>
      <Fig.Guide from={[rx, 399]} to={[rx + width, 399]} />
      {families.map(({ name, color, count }, i) => (
        <g key={name} style={{ color }}>
          <rect
            x={rx}
            y={408 + i * 17}
            width={10}
            height={10}
            fill="currentColor"
            fillOpacity={0.18}
            strokeWidth={0.9}
          />
          <Label at={[rx + 17, 413.5 + i * 17]} size={9.5}>
            {name}
          </Label>
          <Label at={[rx + width, 413.5 + i * 17]} size={9.5} anchor="end">
            {String(count)}
          </Label>
        </g>
      ))}
    </>
  )
}
