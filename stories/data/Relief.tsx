import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { line as path, phase } from "../animation/drawing"
import type { Turn } from "../animation/sheet"
import { clamp, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { ticks } from "./chart"
import { cell, heights } from "./sets/relief"

const rows = heights.length,
  columns = heights[0]!.length
const south = rows - 1,
  west = columns - 1
/** Heights are drawn this many times taller than distances. */
const lift = 2
const all = heights.flat()
const low = Math.min(...all),
  high = Math.max(...all)
const base = Math.floor((low - 1) / 10) * 10
const east = (west * cell) / 2,
  north = (south * cell) / 2
type Place = { row: number; column: number; height: number }
const at = (row: number, column: number): Place => ({ row, column, height: heights[row]![column]! })
const spot = ({ row, column, height }: Place): Fig.Point3 => [
  east - column * cell,
  north - row * cell,
  (height - base) * lift,
]
const peakOf = (line: readonly number[]) => line.indexOf(Math.max(...line))
const summitIndex = all.indexOf(high)
const summit = at(Math.floor(summitIndex / columns), summitIndex % columns)
const corner = [at(0, 0), at(0, west), at(south, 0), at(south, west)].reduce((best, point) =>
  point.height < best.height ? point : best,
)

/** The heights along a plane that runs east to west, between two rows of the grid. */
function profile(row: number): number[] {
  const whole = Math.min(south - 1, Math.floor(row))
  return heights[whole]!.map((height, column) =>
    lerp(height, heights[whole + 1]![column]!, row - whole),
  )
}
/** Where a profile crosses a level between two neighbors, as a column. */
const crossing = (line: readonly number[], { column, level }: { column: number; level: number }) =>
  column + (level - line[column]!) / (line[column + 1]! - line[column]!)

/** The deepest hollow along a profile: its floor, the lower of its two rims, and where that level meets the walls. */
function hollow(line: readonly number[]) {
  const left: number[] = [],
    right: number[] = []
  line.forEach((height, i) => {
    left[i] = Math.max(height, left[i - 1] ?? -Infinity)
    const k = line.length - 1 - i
    right[k] = Math.max(line[k]!, right[k + 1] ?? -Infinity)
  })
  const depth = (i: number) => Math.min(left[i]!, right[i]!) - line[i]!
  let floor = 0
  line.forEach((_, i) => {
    if (depth(i) > depth(floor)) floor = i
  })
  const rim = line[floor]! + depth(floor)
  let from = floor,
    to = floor
  while (from > 0 && line[from]! < rim) from--
  while (to < line.length - 1 && line[to]! < rim) to++
  return {
    floor,
    rim,
    depth: depth(floor),
    from: from < floor ? crossing(line, { column: from, level: rim }) : floor,
    to: to > floor ? crossing(line, { column: to - 1, level: rim }) : floor,
  }
}

/** The outermost columns where a profile stands at or above a level. */
function span(line: readonly number[], level: number) {
  const first = line.findIndex((height) => height >= level)
  if (first < 0) return undefined
  const last = line.findLastIndex((height) => height >= level)
  return {
    from: first > 0 ? crossing(line, { column: first - 1, level }) : 0,
    to: last < line.length - 1 ? crossing(line, { column: last, level }) : line.length - 1,
  }
}

// Of equally deep east–west cuts, choose the one with the lowest floor.
const crater = heights
  .map((line, row) => {
    const { floor, depth, from, to } = hollow(line)
    return { row, column: floor, height: line[floor]!, depth, from, to }
  })
  .reduce((best, cut) =>
    cut.depth > best.depth || (cut.depth === best.depth && cut.height < best.height) ? cut : best,
  )

// Keep the summit and floor at their measured positions even on the coarser display mesh.
const kept = (count: number, must: readonly number[]) =>
  Array.from({ length: count }, (_, i) => i).filter(
    (i) => i % 3 === 0 || i === count - 1 || must.includes(i),
  )
const sampledRows = kept(rows, [summit.row, crater.row])
const sampledColumns = kept(columns, [
  summit.column,
  crater.column,
  Math.floor(crater.from),
  Math.ceil(crater.to),
])
const grid = sampledRows.map((row) => sampledColumns.map((column) => spot(at(row, column))))
const triangles: Fig.Point3[][] = []
for (const [i, line] of grid.entries()) {
  const next = grid[i + 1]
  if (!next) break
  for (let j = 0; j + 1 < line.length; j++) {
    const a = line[j]!,
      b = line[j + 1]!,
      c = next[j + 1]!,
      d = next[j]!
    triangles.push([a, b, c], [a, c, d])
  }
}
const foot = ([x, y]: Fig.Point3): Fig.Point3 => [x, y, 0]
const side = (edge: readonly Fig.Point3[]): space.Polygon => ({
  loops: [[...edge, foot(edge.at(-1)!), foot(edge[0]!)]],
})
const block = space.mesh(
  [
    ...triangles.map((face) => ({ loops: [face] })),
    side(grid.at(-1)!),
    side(grid[0]!.toReversed()),
    side(grid.map((line) => line[0]!)),
    side(grid.map((line) => line.at(-1)!).toReversed()),
    {
      loops: [
        [
          [east, north, 0],
          [east, -north, 0],
          [-east, -north, 0],
          [-east, north, 0],
        ],
      ],
    },
  ],
  { crease: Math.PI },
)

// Trace each level across the same diagonals as the terrain. A level terrace counts as land.
type Segment = readonly [Fig.Point3, Fig.Point3]
function contour(level: number) {
  const z = (level - base) * lift
  const lines: Segment[] = []
  for (const face of triangles) {
    const ends: Fig.Point3[] = []
    for (const [i, a] of face.entries()) {
      const b = face.at(i - 1)!
      if (Math.min(a[2], b[2]) >= z || Math.max(a[2], b[2]) < z) continue
      const t = (z - a[2]) / (b[2] - a[2])
      ends.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), z])
    }
    if (ends.length === 2) lines.push([ends[0]!, ends[1]!])
  }
  return lines
}
const step = 10,
  heavy = 50
const levels = ticks([low, high], (high - low) / step)
const fine = levels.filter((level) => level % heavy !== 0).flatMap(contour)
const bold = levels.filter((level) => level % heavy === 0).flatMap(contour)

function behind(lines: readonly Segment[], y: number) {
  const visible: Segment[] = []
  for (const segment of lines) {
    const [a, b] = segment
    if (a[1] >= y && b[1] >= y) visible.push(segment)
    else if (a[1] > y || b[1] > y) {
      const t = (y - a[1]) / (b[1] - a[1])
      visible.push([a[1] > y ? a : b, [lerp(a[0], b[0], t), y, a[2]]])
    }
  }
  return visible
}

// Follow the actual folds where a facet turns away. Smoothing across a sharp rim
// would lift the silhouette off the terrain and break the line at the crater.
function edges(solid: space.Solid, camera: space.Camera): space.Wire[] {
  const outline: Fig.Point3[][] = [],
    section: Fig.Point3[][] = []
  const [x, y, z] = camera.out
  const front = solid.faces.map(({ normal: [a, b, c] }) => a * x + b * y + c * z > 0)
  for (const { ends, faces } of solid.edges) {
    const a = faces[0]!,
      b = faces[1]!
    if (!front[a] && !front[b]) continue
    const left = solid.faces[a]!,
      right = solid.faces[b]!
    const cut = (left.section && front[a]) || (right.section && front[b])
    if (!cut && front[a] === front[b] && left.normal[2] > 0 && right.normal[2] > 0) continue
    const lines = cut ? section : outline
    lines.push([solid.points[ends[0]]!, solid.points[ends[1]]!])
  }
  return [
    { wires: outline, weight: 1.15 },
    { wires: section, weight: 1.8, tone: "accent" },
  ]
}

const plot = { left: 640, right: 912, base: 237 }
const meter = (plot.right - plot.left) / (west * cell)
/** Section A–A looks north, so west is on the left. */
const across = (column: number) => plot.right - column * cell * meter
const up = (height: number) => plot.base - (height - base) * lift * meter
const ceiling = Math.ceil(high / 20) * 20
const datum = Math.round(lerp(low, high, 0.25) / step) * step

export function Relief({ progress, turn }: { progress: number; turn: Turn }) {
  const sweep = phase(progress, [0.12, 0.65])
  const back = phase(progress, [0.73, 0.91])
  const row = lerp(lerp(south, summit.row, sweep), crater.row, back)
  const y = north - row * cell
  const solid = row === south ? block : space.cut(block, { normal: [0, -1, 0], offset: -y })
  const reach = east + 28
  const top = (high - base) * lift + 24
  const plane: Fig.Point3[] = [
    [-reach, y, top],
    [reach, y, top],
    [reach, y, -16],
    [-reach, y, -16],
    [-reach, y, top],
  ]
  const view = {
    azimuth: -Fig.turn / 4 + lerp(0.65, 0.32, phase(progress, [0, 0.88])) + turn.azimuth,
    elevation: lerp(0.72, 0.55, sweep) + turn.elevation,
  }
  // Fit the uncut part and the plane together, including after the viewer turns the sheet.
  const lens = space.camera(view)
  const points = [...plane, ...solid.points].map(lens.project)
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys)
  const zoom = Math.min(524 / (x1 - x0), 354 / (y1 - y0))
  const camera = space.camera({
    ...view,
    zoom,
    origin: [316 - (zoom * (x1 + x0)) / 2, 295 - (zoom * (y1 + y0)) / 2],
  })
  const { mark, sees } = space.view(camera, [
    { solid, pitch: 8, edges: false },
    { wires: behind(fine, y), weight: 0.75, tone: "muted" },
    { wires: behind(bold, y), weight: 1.1 },
    ...edges(solid, camera),
    { wires: [plane], tone: "accent", dashed: true, weight: 1.3 },
  ])
  const project = camera.project
  const shown = (place: Place) => {
    const [px, py, pz] = spot(place)
    const clear = [1, 3, 5, 7].filter((rise) => sees([px, py, pz + rise])).length / 4
    return clear * clamp((py - y) / 30 + 1)
  }

  const heightsHere = profile(row)
  const peak = peakOf(heightsHere)
  const dip = hollow(heightsHere)
  const wide = span(heightsHere, datum)
  const width = wide ? Math.round((wide.to - wide.from) * cell) : 0
  const outline = heightsHere.map((height, column): Fig.Point => [across(column), up(height)])
  const shape = path([[plot.right, plot.base], ...outline, [plot.left, plot.base]]) + "Z"
  const deep = clamp((dip.depth - 12) / 6)
  // Leave room between the arrowheads for the dimension text.
  const spanOpacity = clamp((width * meter - 54) / 14)
  return (
    <>
      <Fig.Mark of={mark} />
      {plane.slice(0, 2).map((point, i) => (
        <Label key={i} at={project(point)} tone="accent" anchor={i === 0 ? "end" : "start"}>
          A
        </Label>
      ))}
      <Note
        at={project(spot(summit))}
        to={[418, 80]}
        title={`Summit ${summit.height} m`}
        detail={`${summit.row * cell} m from north edge`}
        opacity={shown(summit)}
      />
      <Note
        at={project(spot(crater))}
        to={[207, 80]}
        title={`Crater floor ${crater.height} m`}
        detail={`${crater.depth} m below lower E–W rim`}
        opacity={shown(crater)}
      />
      <Note
        at={project(spot(corner))}
        to={[280, 481]}
        title={`Lowest corner ${corner.height} m`}
        detail={`${summit.height - corner.height} m below summit`}
        opacity={shown(corner)}
      />
      <Heading at={[42, 42]}>MAUNGAWHAU IN SECTION</Heading>

      <Heading at={[plot.left - 28, 70]}>SECTION A–A</Heading>
      <Label at={[plot.right, 70]} anchor="end" size={9} tone="muted">
        looking north · elevation (m)
      </Label>
      {ticks([base, ceiling], 6).map((level) => (
        <g key={level}>
          <Fig.Guide
            from={[plot.left, up(level)]}
            to={[plot.right, up(level)]}
            dashed={level % heavy !== 0}
            opacity={level % heavy === 0 ? 0.7 : 0.35}
          />
          <Label at={[plot.left - 6, up(level) + 3]} anchor="end" size={9} tone="muted">
            {level}
          </Label>
        </g>
      ))}
      <Fig.Hatch d={shape} pitch={4} strokeWidth={0.5} opacity={0.75} />
      <Fig.Path d={shape} strokeWidth={1} />
      <Fig.Path d={path(outline)} tone="accent" strokeWidth={1.7} />
      <Fig.Scale
        kind="linear"
        from={[plot.left, plot.base]}
        length={plot.right - plot.left}
        steps={west}
        major={10}
        majorLength={7}
        minorLength={3.5}
        strokeWidth={0.7}
      />
      <Label at={[plot.left, plot.base + 21]} anchor="middle" size={9} tone="muted">
        W
      </Label>
      <Label at={[plot.right, plot.base + 21]} anchor="middle" size={9} tone="muted">
        E
      </Label>
      {wide && spanOpacity > 0 ? (
        <Fig.Dimension
          from={[across(wide.to), up(datum)]}
          to={[across(wide.from), up(datum)]}
          offset={plot.base - up(datum) + 39}
          label={`${width} m`}
          opacity={spanOpacity}
          strokeWidth={0.7}
          tone="muted"
          attrs={{ "font-size": 10 }}
        />
      ) : null}
      {deep > 0 ? (
        <g opacity={deep}>
          <Fig.Dimension
            from={[across(dip.to), up(dip.rim)]}
            to={[across(dip.from), up(dip.rim)]}
            offset={up(ceiling) - up(dip.rim) - 23}
            label={`${Math.round((dip.to - dip.from) * cell)} m`}
            strokeWidth={0.7}
            tone="accent"
            attrs={{ "font-size": 10 }}
          />
          <Fig.Guide
            from={[across(dip.to), up(dip.rim)]}
            to={[across(dip.from), up(dip.rim)]}
            dashed
            tone="accent"
          />
          <Fig.Arrow
            from={[across(dip.floor), up(dip.rim)]}
            to={[across(dip.floor), up(heightsHere[dip.floor]!)]}
            tone="accent"
            strokeWidth={0.8}
          />
          <Label at={[across(dip.floor), up(dip.rim) - 6]} anchor="middle" tone="accent" size={10}>
            {`${Math.round(dip.depth)} m`}
          </Label>
        </g>
      ) : null}
      <Fig.Point at={[across(peak), up(heightsHere[peak]!)]} radius={2} />
      <Readout
        at={[plot.left - 28, 330]}
        width={plot.right - plot.left + 28}
        title="Section measurements"
        rows={[
          ["Plane, from the north edge", `${Math.round(row * cell)} m`, true],
          ["Highest point on the section", `${Math.round(heightsHere[peak]!)} m`, true],
          [`Span at ${datum} m`, wide ? `${width} m` : "Below this level", true],
          ["Vertical exaggeration", `×${lift}`],
          ["Grid", `${rows} × ${columns} heights, ${cell} m apart`],
          ["Contours", `every ${step} m, bold every ${heavy} m`],
        ]}
      />
    </>
  )
}
