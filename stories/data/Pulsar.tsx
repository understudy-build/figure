import { dimension, path, scale, text, type Mark } from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { line, phase } from "../animation/drawing"
import type { Turn } from "../animation/sheet"
import { clamp, degrees, each } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { hue, linear, ticks } from "./chart"
import { period, pulses } from "./sets/pulsar"

/** Milliseconds the samples of one pulse span. */
const window = 92
const times = ticks([0, window])
const steps = window / 2
const samples = pulses[0]!.length
const last = pulses.length - 1
const ms = (sample: number) => (sample / (samples - 1)) * window

// The model: time runs along x, pulses stand one behind the other along y, intensity rises in z.
const width = 360,
  pitch = 4.6,
  rise = 1.24
const across = linear([0, window], [-width / 2, width / 2])
const back = (pulse: number) => (last / 2 - pulse) * pitch
const floor = (Math.min(...pulses.flat()) - 1) * rise
const front = back(last) - 2 * pitch,
  left = -width / 2 - 8

type Peak = { pulse: number; value: number; ms: number; at: Fig.Point3 }
const peaks = pulses.map((pulse, i): Peak => {
  const sample = pulse.indexOf(Math.max(...pulse))
  const value = pulse[sample]!
  return { pulse: i, value, ms: ms(sample), at: [across(ms(sample)), back(i), value * rise] }
})
const ranked = peaks.toSorted((a, b) => a.value - b.value)
const weakest = ranked[0]!,
  strongest = ranked[last]!
const mean = each(samples).map(
  (sample) => pulses.reduce((sum, pulse) => sum + pulse[sample]!, 0) / pulses.length,
)
const crest = mean.indexOf(Math.max(...mean))
const arrivals = peaks.map((peak) => peak.ms)
const meanTime = arrivals.reduce((sum, time) => sum + time, 0) / arrivals.length
const latest = peaks[arrivals.indexOf(Math.max(...arrivals))]!
const total = pulses.length * period

/** Drop the samples a straight line between their neighbors already shows. */
function thin(points: readonly Fig.Point[], slack: number): Fig.Point[] {
  const peak = points.reduce((top, [, z], i) => (z > points[top]![1] ? i : top), 0)
  const keep = new Set([0, peak, points.length - 1])
  const split = (from: number, to: number) => {
    const [ax, ay] = points[from]!,
      [bx, by] = points[to]!
    const length = Math.hypot(bx - ax, by - ay)
    let far = 0,
      at = -1
    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i]!
      const off = Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / length
      if (off > far) [far, at] = [off, i]
    }
    if (far <= slack) return
    keep.add(at)
    split(from, at)
    split(at, to)
  }
  split(0, peak)
  split(peak, points.length - 1)
  return points.filter((_, i) => keep.has(i))
}
const ridge = (values: readonly number[], y: number) =>
  thin(
    values.map((value, sample): Fig.Point => [across(ms(sample)), value * rise]),
    0.65,
  ).map(([x, z]): Fig.Point3 => [x, y, z])

const ridges = pulses.map((pulse, i) => ridge(pulse, back(i)))
// Each pulse is a sheet that hides what stands behind it. Only its top line is drawn.
const sheets: space.Part[] = ridges.map((top) => ({
  solid: space.sheet([...top, [width / 2, top[0]![1], floor], [-width / 2, top[0]![1], floor]]),
  edges: false,
}))
const average = ridge(mean, front)
const track = peaks.map((peak) => peak.at)

const fine = { strokeWidth: 0.7 }
type Lettering = { at: Fig.Point; anchor?: "end" | "middle"; unit: number }
const lettered = (value: string, { at, anchor = "middle", unit }: Lettering) =>
  text(value, {
    at,
    attrs: { "font-size": 10 * unit, "letter-spacing": "0", "text-anchor": anchor },
  })

/**
 * The time scale, drawn from the first sample toward +y of whatever plane it is put on. A unit is
 * the model length of one unit of the page, so ticks and letters keep their size as the zoom moves.
 */
const time = (unit: number): Mark[] => [
  scale({
    kind: "linear",
    from: [-width / 2, 0],
    length: width,
    steps,
    majorLength: 9 * unit,
    minorLength: 4 * unit,
    ...fine,
  }),
  ...times.map((at) => lettered(`${at}`, { at: [across(at), 19 * unit], unit })),
  lettered("ms", { at: [across(window), 19 * unit], unit }),
]
const tens = each(pulses.length).filter((i) => i === 0 || (i + 1) % 10 === 0)
// Each pulse stands at the centre of one period. The outside edges span all 80 periods.
const elapsed = `${pulses.length} × ${period} s ≈ ${total.toFixed(0)} s`
/**
 * Pulse numbers with the time the stack spans beside them. On the ground they run down the left
 * edge, and on the wall beside the stack they run along its foot, first pulse at the left.
 */
function count(unit: number, plane: "ground" | "wall"): Mark[] {
  const lay = (pulse: number, off: number): Fig.Point =>
    plane === "ground" ? [-off * unit, -back(pulse)] : [-back(pulse), off * unit]
  return [
    path(
      each(pulses.length)
        .map((i) => `M${lay(i, 0).join(" ")}L${lay(i, tens.includes(i) ? 8 : 4).join(" ")}`)
        .join(""),
      fine,
    ),
    ...tens.map((i) =>
      plane === "ground"
        ? lettered(`${i + 1}`, { at: lay(i, 12), anchor: "end", unit })
        : lettered(`${i + 1}`, { at: lay(i, 17), unit }),
    ),
    dimension(lay(-0.5, 30), {
      to: lay(last + 0.5, 30),
      offset: 14 * unit,
      label: elapsed,
      ...fine,
      attrs: { "font-size": 10 * unit, "letter-spacing": "0" },
    }),
  ]
}

const smooth = (value: number, [from, to]: [number, number]) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

// The inset in the margin: one pulse as a plain profile.
const inset = { x: 704, y: 232, width: 214, height: 140 }
const along = linear([0, window], [inset.x, inset.x + inset.width])
const up = linear([0, strongest.value], [inset.y, inset.y - inset.height])
const profile = (values: readonly number[]) =>
  line(values.map((value, sample): Fig.Point => [along(ms(sample)), up(value)]))
const profiles = pulses.map(profile)
const meanProfile = profile(mean)

function Caption({ title, detail, weight }: { title: string; detail: string; weight: number }) {
  const opacity = clamp(2 * weight - 1)
  if (opacity <= 0.01) return null
  return (
    <g opacity={opacity}>
      <Label at={[42, 64]}>{title}</Label>
      <Label at={[42, 79]} size={9.5} tone="muted">
        {detail}
      </Label>
    </g>
  )
}

const faded = (opacity: number) => ({ opacity: Math.round(opacity * 100) / 100 })

export function Pulsar({ progress, turn }: { progress: number; turn: Turn }) {
  const rising = phase(progress, [0.08, 0.24])
  const lifting = phase(progress, [0.4, 0.5]) - phase(progress, [0.6, 0.72])
  const swinging = phase(progress, [0.6, 0.72]) - phase(progress, [0.82, 0.95])
  const azimuth = -Fig.turn / 4 - 85 * degrees * swinging + turn.azimuth
  const elevation = (60 * rising + 30 * lifting - 52 * swinging) * degrees + turn.elevation
  const {
    out: [outX, outY, outZ],
    right,
    up: vertical,
  } = space.camera({ azimuth, elevation })
  // Only show scales when the reader can see their plane and read the numbers upright.
  const facing = smooth(right[0], [0.95, 0.998])
  const rows = smooth(outZ, [0.68, 0.84]) * facing * smooth(vertical[2], [-0.12, 0])
  const above = smooth(outZ, [0.97, 0.999]) * rows
  const fore = smooth(-outY, [0.88, 0.995]) * facing
  const headOn = smooth(-outY, [0.948, 0.999]) * facing
  const flank = smooth(-outX, [0.94, 0.985]) * smooth(vertical[2], [0.7, 0.9])

  // Fit the projected stack between the caption and the scale, even while the viewer turns it.
  const span = ([x, y]: Fig.Point3) => width * Math.abs(x) + last * pitch * Math.abs(y)
  const half = span(vertical) / 2
  let top = half,
    bottom = -half
  for (const row of ridges) {
    for (const [x, y, z] of row) {
      const height = x * vertical[0] + y * vertical[1] + z * vertical[2]
      top = Math.max(top, height)
      bottom = Math.min(bottom, height)
    }
  }
  const zoom = Math.min(558 / span(right), 354 / (top - bottom))
  const camera = space.camera({
    origin: [350 - 32 * rows, 277 - 18 * flank + ((top + bottom) * zoom) / 2],
    azimuth,
    elevation,
    zoom,
  })
  const at = camera.project
  const scan = Math.round(progress * last)
  const special = new Set([scan, strongest.pulse, weakest.pulse])
  const unit = 1 / zoom
  const background = ridges.filter((_, i) => !special.has(i))
  const parts: space.Part[] = [
    ...[[strongest, hue.orange] as const, [weakest, hue.blue] as const].flatMap(
      ([{ pulse }, color]) =>
        pulse === scan ? [] : [{ wires: [ridges[pulse]!], weight: 1.5, attrs: { color } }],
    ),
    { wires: [ridges[scan]!], tone: "accent", weight: 2.2, hidden: true },
  ]
  if (fore > 0)
    parts.push(
      { wires: [average], weight: 2, attrs: { color: hue.green, ...faded(fore) } },
      space.surface(time(unit), {
        at: [0, front, floor],
        rotate: { x: Fig.turn / 4 },
        attrs: faded(fore),
      }),
    )
  if (rows > 0)
    parts.push(
      space.surface(time(unit), { at: [0, front, floor], attrs: faded(rows) }),
      space.surface(count(unit, "ground"), { at: [left, 0, floor], attrs: faded(rows) }),
    )
  if (flank > 0)
    parts.push(
      space.surface(count(unit, "wall"), {
        at: [left, 0, floor],
        rotate: { x: Fig.turn / 4, z: -Fig.turn / 4 },
        attrs: faded(flank),
      }),
    )
  const traced = Math.max(above, flank)
  if (traced > 0)
    parts.push({ wires: [track], weight: 1.65, attrs: { color: hue.gold, ...faded(traced) } })
  // Start with all profiles superimposed. Add the sheets from back to front as the rows separate.
  const stack = space.view(camera, [
    ...sheets.slice(0, Math.round((1 - headOn) * sheets.length)),
    { wires: background, attrs: faded(1 - 0.72 * headOn - 0.58 * above - 0.2 * flank) },
    ...parts,
  ])

  const shown = peaks[scan]!
  const tip: Fig.Point = [along(shown.ms), up(shown.value)]
  const gauge = inset.x + 10
  const strongEnd = at(ridges[strongest.pulse]!.at(-1)!)
  const weakEnd = at(ridges[weakest.pulse]!.at(-1)!)
  const latePeak = at(latest.at)
  const [sx, sy] = at(strongest.at)
  const [wx, wy] = at(weakest.at)
  const [mx, my] = at([across(ms(crest)), front, mean[crest]! * rise])
  const low = 1 - smooth(Math.abs(outZ), [0.2, 0.4])
  const frontNotes = smooth(headOn, [0.95, 1])
  const column = 538
  const notes = rows * smooth(column - Math.max(strongEnd[0], weakEnd[0]), [14, 23])
  const strong = {
    title: `Strongest, no. ${strongest.pulse + 1}`,
    detail: `peak ${strongest.value.toFixed(1)} a.u.`,
  }
  const weak = {
    title: `Weakest, no. ${weakest.pulse + 1}`,
    detail: `peak ${weakest.value.toFixed(1)} a.u.`,
  }
  return (
    <>
      <Fig.Mark of={stack.mark} />
      <Note at={strongEnd} to={[column, strongEnd[1] - 12]} {...strong} opacity={notes} />
      <Note at={weakEnd} to={[column, weakEnd[1] + 12]} {...weak} opacity={notes} />
      <Note
        at={[sx, sy]}
        to={[sx - 44, sy - 32]}
        {...strong}
        opacity={stack.sees(strongest.at) ? frontNotes + low * flank : 0}
      />
      <Note
        at={[wx, wy]}
        to={[wx + 42, sy + 8]}
        {...weak}
        opacity={stack.sees(weakest.at) ? low * flank : 0}
      />
      <Note
        at={[mx, my]}
        to={[Math.max(146, mx - 108), my - 34]}
        title="Mean profile"
        detail={`peaks at ${ms(crest).toFixed(1)} ms`}
        opacity={frontNotes}
      />
      <Note
        at={latePeak}
        to={[column, latePeak[1] - 12]}
        title={`Latest, no. ${latest.pulse + 1}`}
        detail={`peak at ${latest.ms.toFixed(1)} ms`}
        opacity={above}
      />

      <Heading at={[42, 42]}>CP 1919, {pulses.length} PULSES</Heading>
      <Caption
        title="From the front"
        detail={`All ${pulses.length} profiles overlap. Green follows the mean intensity at each instant.`}
        weight={frontNotes}
      />
      <Caption
        title="One ridge per pulse"
        detail={`Each ridge spans ${window} ms. The first is at the back. Dashes mark hidden parts of the scan.`}
        weight={rows * (1 - above)}
      />
      <Caption
        title="Peak times"
        detail={`The gold line joins the peaks. They fall between ${Math.min(...arrivals).toFixed(1)} and ${latest.ms.toFixed(1)} ms in the ${window} ms window.`}
        weight={above}
      />
      <Caption
        title="Peak intensity"
        detail={`The gold line follows the peaks. The strongest is ${(strongest.value / weakest.value).toFixed(1)} times as high as the weakest.`}
        weight={flank}
      />

      <Fig.Guide from={[684, 60]} to={[684, 480]} />
      <Heading at={[inset.x, 70]}>PULSE {scan + 1}, PROFILE</Heading>
      <Fig.Path d={meanProfile} strokeWidth={0.9} attrs={{ color: hue.green }} />
      <Fig.Path d={profiles[scan]!} tone="accent" strokeWidth={1.5} />
      <Fig.Scale
        kind="linear"
        from={[inset.x, inset.y]}
        length={inset.width}
        steps={steps}
        minorLength={3}
        majorLength={7}
        strokeWidth={0.7}
      />
      {times.map((tick) => (
        <Label key={tick} at={[along(tick), inset.y + 16]} anchor="middle" size={9.5} tone="muted">
          {tick}
        </Label>
      ))}
      <Label at={[along(window), inset.y + 16]} anchor="end" size={9.5} tone="muted">
        ms
      </Label>
      <Fig.Dimension
        from={[inset.x, inset.y]}
        to={[tip[0], inset.y]}
        offset={38}
        label={`${shown.ms.toFixed(1)} ms`}
        strokeWidth={0.7}
        attrs={{ "font-size": 10 }}
      />
      <Fig.Guide from={tip} to={[gauge - 5, tip[1]]} />
      <Fig.Guide from={tip} to={[tip[0], inset.y]} dashed />
      <Fig.Arrow from={[gauge, (tip[1] + inset.y) / 2]} to={[gauge, tip[1]]} strokeWidth={0.7} />
      <Fig.Arrow from={[gauge, (tip[1] + inset.y) / 2]} to={[gauge, inset.y]} strokeWidth={0.7} />
      <Label at={[gauge + 6, (tip[1] + inset.y) / 2]} size={10}>
        {shown.value.toFixed(1)}
      </Label>
      <Fig.Point at={tip} radius={2.4} tone="accent" open />
      <Fig.Path
        d={`M${inset.x + inset.width - 84} 96h16`}
        strokeWidth={0.9}
        attrs={{ color: hue.green }}
      />
      <Label at={[inset.x + inset.width, 96]} anchor="end" size={9.5} tone="muted">
        mean of {pulses.length}
      </Label>
      <Readout
        at={[inset.x, 326]}
        width={inset.width}
        title="Scan"
        rows={[
          ["Pulse", `${scan + 1} of ${pulses.length}`, true],
          ["Since pulse 1", `${(scan * period).toFixed(1)} s`, true],
          ["Peak intensity", `${shown.value.toFixed(1)} a.u.`, true],
          ["Peak at", `${shown.ms.toFixed(1)} ms`, true],
          ["Period", `${period} s`],
          ["Mean peak time", `${meanTime.toFixed(1)} ms`],
          ["Mean profile peak", `${ms(crest).toFixed(1)} ms`],
        ]}
      />
    </>
  )
}
