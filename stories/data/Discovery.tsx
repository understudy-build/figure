import { path, text, type Mark } from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { accent, phase } from "../animation/drawing"
import type { Turn } from "../animation/sheet"
import { clamp, each, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { hue, ticks } from "./chart"
import { elements, type Element } from "./sets/elements"

type V = Fig.Point3

// PubChem's ten blocks, in five families a reader can tell apart by color.
const families = [
  { name: "Transition metals", color: hue.blue, blocks: ["Transition metal"] },
  { name: "Lanthanides, actinides", color: accent, blocks: ["Lanthanide", "Actinide"] },
  {
    name: "Nonmetals, noble gases",
    color: hue.green,
    blocks: ["Nonmetal", "Halogen", "Noble gas"],
  },
  {
    name: "Post-transition, metalloids",
    color: hue.gold,
    blocks: ["Post-transition metal", "Metalloid"],
  },
  {
    name: "Alkali, alkaline earth",
    color: hue.orange,
    blocks: ["Alkali metal", "Alkaline earth metal"],
  },
] as const
type Family = (typeof families)[number]
function family({ block, symbol }: Element): Family {
  const found = families.find(({ blocks }) => (blocks as readonly string[]).includes(block))
  if (!found) throw new RangeError(`${symbol} is in a block no family holds: ${block}`)
  return found
}

type Dated = Element & { found: number }
const dated = elements
  .filter((element): element is Dated => element.found !== null)
  .toSorted((a, b) => a.found - b.found || a.number - b.number)
const ancient = elements.filter(({ found }) => found === null)
const total = elements.length

const decade = (year: number) => Math.floor(year / 10) * 10
const first = decade(dated[0]!.found)
const end = decade(dated.at(-1)!.found) + 10
const span = end - first
const decades = each(span / 10).map((i) => {
  const from = first + i * 10
  return { from, found: dated.filter(({ found }) => decade(found) === from) }
})
const busiest = decades.reduce((most, next) =>
  next.found.length > most.found.length ? next : most,
)

// The sheet has room for this many cubes above the rail. A taller decade stands two deep.
const room = 14
const deep = Math.ceil(busiest.found.length / room)

// The plane spends part of the film on the years and the rest on the discoveries, so it slows
// where they crowd. Each discovery spreads over the years around it.
const spread = 12
const even = 0.3
const pace = each(span).map((i) => {
  const near = dated.reduce(
    (sum, { found }) => sum + Math.max(0, 1 - Math.abs(found - first - i) / spread),
    0,
  )
  return even / span + ((1 - even) * near) / (spread * dated.length)
})
const clock = [0]
for (const share of pace) clock.push(clock.at(-1)! + share)
/** The part of the scan that has run when the plane reaches a year. */
function reached(year: number): number {
  const i = Math.min(span - 1, Math.max(0, Math.floor(year - first)))
  return lerp(clock[i]!, clock[i + 1]!, clamp(year - first - i)) / clock[span]!
}
/** The year under the plane, by how much of the scan has run. */
function scanned(part: number): number {
  const at = clamp(part) * clock[span]!
  const i = Math.min(
    span - 1,
    clock.findLastIndex((sum) => sum <= at),
  )
  return first + i + (at - clock[i]!) / (clock[i + 1]! - clock[i]!)
}

// Lengths in model units. A cube is one element.
const side = 10
const pitch = 13
const thick = 10
const front = -16
const back = 9
const wall = 34
const rise = 1.25
const lip = 4
const along = (year: number) => ((year - first) / 10) * pitch
const cube = space.box([side, side, side])

type Stone = {
  element: Element
  family: Family
  at: V
  /** The part of the scan at which the plane reaches it. Before it starts for the undated ones. */
  found: number
}
// The undated ones stand left of a break in the rail, three abreast.
const abreast = 3
const gap = 2 * pitch
const plinth = { from: -gap - abreast * pitch, to: -gap }
const stones: Stone[] = [
  ...ancient.map((element, i): Stone => ({
    element,
    family: family(element),
    at: [plinth.from + ((i % abreast) + 0.5) * pitch, 0, Math.floor(i / abreast) * side],
    found: -1,
  })),
  ...decades.flatMap(({ from, found }) =>
    found.map((element, i): Stone => {
      const year = dated.filter((other) => other.found === element.found)
      return {
        element,
        family: family(element),
        at: [along(from + 5), ((i % deep) - (deep - 1) / 2) * pitch, Math.floor(i / deep) * side],
        // Those of one year come one after the other while the plane crosses it.
        found: lerp(
          reached(element.found),
          reached(element.found + 1),
          year.indexOf(element) / year.length,
        ),
      }
    }),
  ),
]
const placed = stones.map(({ at }) => space.place(cube, { at }))
const letter = (symbol: string): Mark =>
  text(symbol, { at: [0, 0], attrs: { "font-size": 6.2, "letter-spacing": "0" } })
const upright = { x: Fig.turn / 4 } as const
const faced = (symbol: string, { at: [x, y, z], opacity = 1 }: { at: V; opacity?: number }) =>
  space.surface([letter(symbol)], {
    at: [x, y - side / 2, z + side / 2],
    rotate: upright,
    attrs: { opacity },
  })
const lettered = stones.map(({ element, at }) => faced(element.symbol, { at }))

const slab = (from: number, to: number) =>
  space.place(space.box([to - from + 2 * lip, back - front, thick]), {
    at: [(from + to) / 2, (front + back) / 2, -thick],
  })
const rails: space.Part[] = [
  { solid: slab(0, along(end)), fill: "var(--fig-paper)" },
  { solid: slab(plinth.from, plinth.to), fill: "var(--fig-paper)" },
]
// Decades are ticked and centuries lettered on the face of the rail, so they turn with it.
const fascia = space.surface(
  [
    path(
      decades.map(({ from }) => `M${along(from)} 0v${from % 100 === 0 ? thick : 2.6}`).join("") +
        `M${along(end)} 0v${thick}`,
      { strokeWidth: 0.7 },
    ),
    ...decades
      .filter(({ from }) => from % 100 === 0)
      .map(({ from }) =>
        text(String(from), {
          at: [along(from) + 2.4, 5.8],
          attrs: { "font-size": 6.2, "text-anchor": "start", "letter-spacing": "0" },
        }),
      ),
  ],
  { at: [0, front, 0], rotate: upright },
)

// The count of elements known, drawn on the wall behind the rail over the same years.
const steps = [...new Set(dated.map(({ found }) => found))].map((year) => ({
  year,
  known: ancient.length + dated.filter(({ found }) => found <= year).length,
}))
const high = total * rise
const edge = along(end) + lip
const rungs = ticks([0, total], 6).filter((value) => value > 0 && total - value > 8)
const crossed = rungs.map((value) => ({
  value,
  year: steps.find(({ known }) => known >= value)!.year,
}))
const gauge: space.Part[] = [
  {
    wires: [
      [
        [edge, wall, 0],
        [edge, wall, high],
      ],
      ...[...rungs, total].map((value): V[] => [
        [edge, wall, value * rise],
        [edge + 3, wall, value * rise],
      ]),
    ],
    weight: 0.8,
  },
  space.surface(
    rungs.map((value) =>
      text(String(value), {
        at: [5, -value * rise],
        attrs: { "font-size": 6.2, "text-anchor": "start", "letter-spacing": "0" },
      }),
    ),
    { at: [edge, wall, 0], rotate: upright },
  ),
]

// What the data itself shows.
const gaps = dated.slice(1).map((next, i) => ({ from: dated[i]!, to: next }))
const longest = gaps.reduce((most, next) =>
  next.to.found - next.from.found > most.to.found - most.from.found ? next : most,
)
const table = 1869
const tabled = ancient.length + dated.filter(({ found }) => found <= table).length
const latest = dated.at(-1)!

// Keep the full rail and the scale in frame through a turn, including before any cubes fall.
const left = plinth.from - lip
const right = edge + 18
function frame(turn: Turn) {
  const angles = {
    azimuth: -Fig.turn / 4 - 0.36 + turn.azimuth,
    elevation: 0.4 + turn.elevation,
  }
  const axes = space.camera(angles)
  const extent = ([x, y, z]: V) =>
    Math.abs(x) * (right - left) + Math.abs(y) * (wall - front) + Math.abs(z) * (high + thick)
  return space.camera({
    ...angles,
    target: [(left + right) / 2, (front + wall) / 2, (high - thick) / 2],
    origin: [480, 266],
    zoom: Math.min(1.6, 864 / extent(axes.right), 390 / extent(axes.up)),
  })
}

const sizes = new Map<Family, number>(
  families.map((entry) => [entry, stones.filter((stone) => stone.family === entry).length]),
)
const column = { x: 42, width: 236 }
const legend = 201

// The scan runs over this part of the film. A cube takes `fall` of the film to drop into place.
const start = 0.05
const stop = 0.9
const fall = 0.014
const drop = 46

export function Discovery({ progress, turn }: { progress: number; turn: Turn }) {
  const part = clamp((progress - start) / (stop - start))
  const year = scanned(part)
  const x = along(year)
  // Stop the readout at the last full year covered by the rail.
  const dial = Math.min(Math.floor(year), end - 1)
  const here = decade(dial)
  // A callout comes in once the plane has passed its year, and is whole before the scan ends.
  const shown = (since: number) => {
    const from = reached(since)
    return phase(part, [from, Math.min(1, from + 0.016)])
  }

  const camera = frame(turn)
  const cubes: space.Part[] = []
  const symbols: space.Part[] = []
  let known = 0
  let recent: Stone | undefined
  let thisDecade = 0
  const tally = new Map<Family, number>(families.map((entry) => [entry, 0]))
  const curve: V[] = [[0, wall, ancient.length * rise]]
  stones.forEach((stone, i) => {
    if (stone.found > part) return
    known++
    tally.set(stone.family, tally.get(stone.family)! + 1)
    const { found } = stone.element
    if (found !== null) {
      recent = stone
      if (decade(found) === here) thisDecade++
      curve.push([along(found), wall, (known - 1) * rise], [along(found), wall, known * rise])
    }
    const fallen = found === null ? 1 : clamp((progress - lerp(start, stop, stone.found)) / fall)
    const landed = fallen >= 1
    const at: V = [stone.at[0], stone.at[1], stone.at[2] + drop * (1 - fallen * fallen)]
    const seen = Math.min(1, fallen * 3)
    cubes.push({
      solid: landed ? placed[i]! : space.place(cube, { at }),
      fill: "currentColor",
      weight: 0.8,
      attrs: {
        color: stone.family.color,
        "fill-opacity": found !== null && decade(found) === here ? 0.4 : 0.18,
        ...(landed ? {} : { opacity: seen }),
      },
    })
    symbols.push(landed ? lettered[i]! : faced(stone.element.symbol, { at, opacity: seen }))
  })
  const at = camera.project
  const marker: V = [x, wall, known * rise]
  curve.push(marker)

  // Raise the scan above the legend only once the plane clears the margin.
  const height = lerp(4 * side, high, phase(at([x, wall, 0])[0], [column.x + column.width, 420]))
  const { mark, sees } = space.view(camera, [
    ...rails,
    fascia,
    ...cubes,
    ...symbols,
    ...gauge,
    {
      wires: [
        [
          [0, wall, 0],
          [edge, wall, 0],
        ],
      ],
      weight: 0.7,
      hidden: true,
      attrs: { opacity: 0.5 },
    },
    {
      wires: crossed
        .filter((rung) => rung.value <= known)
        .map((rung): V[] => [
          [along(rung.year), wall, rung.value * rise],
          [edge, wall, rung.value * rise],
        ]),
      weight: 0.5,
      attrs: { opacity: 0.35 },
    },
    { wires: [curve], hidden: true, weight: 1.25 },
    {
      wires: [
        [
          [x, front, 0],
          [x, wall, 0],
          [x, wall, height],
          [x, front, height],
          [x, front, 0],
        ],
      ],
      tone: "accent",
      dashed: true,
    },
  ])
  // Leaders are laid out for a readable front elevation. Fade them on the way to an end view.
  const facing = clamp((-camera.out[1] - 0.68) / 0.16) * clamp((camera.up[0] + 0.08) / 0.05)
  const faded = (point: V) => (sees(point) ? facing : 0)

  const stack: V = [along(busiest.from + 5), 0, Math.ceil(busiest.found.length / deep) * side + 0.5]
  const tabledAt: V = [along(table), wall, tabled * rise]
  const waited = longest.to.found - longest.from.found
  const gapFrom = at([along(longest.from.found), front, -thick])
  const gapTo = at([along(longest.to.found), front, -thick])
  const ancientAt = at([left, front, -thick])
  const ancientY = Math.max(ancientAt[1] + 20, gapFrom[1] + 34)
  const last = at([along(decade(latest.found) + 5), front, -thick])
  return (
    <>
      <Fig.Mark of={mark} />
      <Fig.Point at={at(marker)} radius={3} tone="accent" opacity={sees(marker) ? 1 : 0} />
      <Label
        at={[at(marker)[0] - 5, at(marker)[1] - 16]}
        opacity={faded(marker)}
        anchor="end"
        tone="accent"
        size={12}
      >
        {String(known)}
      </Label>

      {year >= longest.to.found && facing > 0 ? (
        <g opacity={shown(longest.to.found) * facing}>
          <Fig.Dimension
            from={gapFrom}
            to={gapTo}
            offset={18}
            label={`${waited} years`}
            strokeWidth={0.7}
            attrs={{ "font-size": 10 }}
          />
          <Label at={[gapTo[0] + 14, gapTo[1] + 21]} size={9.5} tone="muted">
            {`Longest gap between discoveries, ${longest.from.found}–${longest.to.found}`}
          </Label>
        </g>
      ) : null}

      <Note
        at={at(stack)}
        to={[at(stack)[0] - 36, at(stack)[1] + 6]}
        title={`${busiest.found.length} in ${busiest.from}–${busiest.from + 9}`}
        detail="busiest decade"
        opacity={shown(busiest.from + 10) * faded(stack)}
      />
      <Note
        at={at(tabledAt)}
        to={[at(tabledAt)[0] - 22, at(tabledAt)[1] - 94]}
        title={`${tabled} known in ${table}`}
        detail="Mendeleev's table"
        opacity={shown(table) * faded(tabledAt)}
      />
      <Note
        at={last}
        to={[last[0] - 36, Math.min(476, last[1] + 60)]}
        title={`${latest.name}, ${latest.found}`}
        detail={`most recent, no. ${latest.number}`}
        opacity={shown(latest.found + 1) * facing}
      />

      <Label opacity={facing} at={[ancientAt[0], ancientY]} size={10}>
        Known since antiquity
      </Label>
      <Label opacity={facing} at={[ancientAt[0], ancientY + 13]} size={9.5} tone="muted">
        {`${ancient.length} undated elements`}
      </Label>

      <Heading at={[320, 42]}>ONE CUBE PER ELEMENT</Heading>
      <Label at={[320, 66]} size={10}>
        Stacks show discoveries by decade
      </Label>
      <Label at={[320, 83]} size={10}>
        The line tracks the total known
      </Label>
      <Heading at={[42, 42]}>ELEMENTS, AS THEY WERE FOUND</Heading>
      <Readout
        at={[column.x, 66]}
        width={column.width}
        title="Discovery dates from PubChem"
        rows={[
          ["Year", String(dial), true],
          ["Known so far", `${known} of ${total}`, true],
          [`Found in the ${here}s`, String(thisDecade)],
          ["Latest", recent ? `${recent.element.name}, ${recent.element.found}` : "none yet"],
          ["Family", recent?.family.name ?? "none yet"],
        ]}
      />

      <Heading at={[column.x, legend - 14]}>FAMILY, KNOWN SO FAR</Heading>
      {families.map((entry, i) => (
        <g key={entry.name}>
          <rect
            x={column.x}
            y={legend + i * 15}
            width={9}
            height={9}
            color={entry.color}
            fill="currentColor"
            fillOpacity={0.25}
            stroke="currentColor"
            strokeWidth={0.8}
          />
          <Fig.Text
            at={[column.x + 17, legend + 5 + i * 15]}
            attrs={{ "text-anchor": "start", "font-size": 10, "letter-spacing": "0" }}
          >
            {entry.name}
          </Fig.Text>
          <Fig.Text
            at={[column.x + column.width, legend + 5 + i * 15]}
            tone="muted"
            attrs={{
              "text-anchor": "end",
              "font-size": 10,
              style: "font-variant-numeric:tabular-nums",
            }}
          >
            {`${tally.get(entry)} of ${sizes.get(entry)}`}
          </Fig.Text>
        </g>
      ))}
    </>
  )
}
