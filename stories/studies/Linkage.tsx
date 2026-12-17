import * as Fig from "@understudy-build/figure/react"

import { line } from "../animation/drawing"
import { degrees } from "./parts"
import { Heading, Label, Readout } from "./sheet"

// Theo Jansen's eleven lengths for a leg that walks on one crank.
const bars = {
  a: 38,
  b: 41.5,
  c: 39.3,
  d: 40.1,
  e: 55.8,
  f: 39.4,
  g: 36.7,
  h: 65.7,
  i: 49,
  j: 50,
  k: 61.9,
  l: 7.8,
  m: 15,
}
const scale = 2.5

/** Where circles about p and q cross, on the left going from p to q. */
function meet(p: Fig.Point, q: Fig.Point, { near, far }: { near: number; far: number }): Fig.Point {
  const dx = q[0] - p[0],
    dy = q[1] - p[1]
  const gap = Math.hypot(dx, dy)
  const along = (near * near - far * far + gap * gap) / (2 * gap)
  const up = Math.sqrt(near * near - along * along)
  return [p[0] + (along * dx - up * dy) / gap, p[1] + (along * dy + up * dx) / gap]
}

/** Joints in the crank's frame with y up. The crank pin leads the pose. */
function leg(angle: number) {
  const crank: Fig.Point = [bars.m * Math.cos(angle), bars.m * Math.sin(angle)]
  const pivot: Fig.Point = [-bars.a, -bars.l]
  const top = meet(pivot, crank, { near: bars.b, far: bars.j })
  const bottom = meet(crank, pivot, { near: bars.k, far: bars.c })
  const back = meet(pivot, top, { near: bars.d, far: bars.e })
  const knee = meet(bottom, back, { near: bars.g, far: bars.f })
  const foot = meet(bottom, knee, { near: bars.i, far: bars.h })
  return { crank, pivot, top, bottom, back, knee, foot }
}
type Leg = ReturnType<typeof leg>

const samples = 120
const walk = Array.from({ length: samples }, (_, i) => leg((-i / samples) * Fig.turn).foot)
const floor = Math.min(...walk.map(([, y]) => y))
const grounded = walk.map(([, y]) => y - floor < 1.6)
const stride = Math.max(...walk.map(([x]) => x)) - Math.min(...walk.map(([x]) => x))
const height = Math.max(...walk.map(([, y]) => y)) - floor

const draw = (
  { crank, pivot, top, bottom, back, knee, foot }: Leg,
  put: (p: Fig.Point) => Fig.Point,
) => ({
  plates: [line([pivot, top, back].map(put)) + "Z", line([bottom, knee, foot].map(put)) + "Z"],
  rods:
    line([crank, top].map(put)) +
    line([crank, bottom].map(put)) +
    line([pivot, bottom].map(put)) +
    line([back, knee].map(put)),
  joints: [pivot, top, bottom, back, knee].map(put),
  foot: put(foot),
  crank: put(crank),
})

export function Linkage({ progress }: { progress: number }) {
  const angle = -progress * Fig.turn
  const hub: Fig.Point = [340, 200]
  const place =
    (mirror: 1 | -1) =>
    ([x, y]: Fig.Point): Fig.Point => [hub[0] + mirror * x * scale, hub[1] - y * scale]
  const ground = hub[1] - floor * scale
  const legs = [0, 1, 2].flatMap((phase) =>
    ([1, -1] as const).map((mirror) => {
      const turned = angle + (phase * Fig.turn) / 3
      // The far side uses the same pin, seen in a mirror.
      const pose = leg(mirror === 1 ? turned : Math.PI - turned)
      return Object.assign(draw(pose, place(mirror)), { phase, mirror })
    }),
  )
  const index = Math.floor(progress * samples) % samples
  const [fx, fy] = walk[index]!
  const left = 690,
    top = 96
  const plot = ([x, y]: Fig.Point): Fig.Point => [
    left + 190 + (x + 24) * 2.4,
    top + 92 - (y - floor) * 2.4,
  ]
  const travel = progress * stride * 2 * scale
  return (
    <>
      <Heading at={[42, 42]}>WALKING LINKAGE</Heading>
      <Fig.Path d={`M42 ${ground + 3}H640`} strokeWidth={1.3} />
      {Array.from({ length: 40 }, (_, i) => {
        const gap = (stride * 2 * scale) / 12
        const x = 42 + ((((i * gap + travel) % (40 * gap)) + 40 * gap) % (40 * gap))
        return x < 636 ? (
          <Fig.Path key={i} d={`M${x} ${ground + 3}l-9 11`} strokeWidth={0.8} opacity={0.6} />
        ) : null
      })}
      {legs
        .toSorted((a, b) => b.phase - a.phase)
        .map(({ phase, mirror, plates, rods, joints, foot, crank }) => {
          const lead = phase === 0
          return (
            <g key={`${phase},${mirror}`} opacity={lead ? 1 : 0.26}>
              {plates.map((d) => (
                <Fig.Path
                  key={d}
                  d={d}
                  strokeWidth={1.5}
                  fill="currentColor"
                  attrs={{ "fill-opacity": lead ? 0.08 : 0 }}
                />
              ))}
              <Fig.Path d={rods} strokeWidth={1.5} />
              {lead
                ? [...joints, crank].map((at, i) => <Fig.Point key={i} at={at} radius={3.6} open />)
                : null}
              <Fig.Point at={foot} radius={lead ? 4 : 2.6} tone={lead ? "accent" : "ink"} />
            </g>
          )
        })}
      {([1, -1] as const).map((mirror) => (
        <Fig.Path
          key={mirror}
          d={line(walk.map(place(mirror))) + "Z"}
          tone="accent"
          strokeWidth={1.1}
          attrs={{ "stroke-dasharray": "2 4" }}
        />
      ))}
      <circle cx={hub[0]} cy={hub[1]} r={bars.m * scale} strokeDasharray="3 4" opacity={0.7} />
      <Fig.Point at={hub} radius={6} open />
      <Fig.Path d={line([hub, place(1)(leg(angle).crank)])} tone="accent" strokeWidth={2.6} />
      <Fig.Dimension
        from={[Math.min(...walk.map((p) => place(1)(p)[0])), ground + 22]}
        to={[Math.max(...walk.map((p) => place(1)(p)[0])), ground + 22]}
        offset={18}
        label={stride.toFixed(0)}
        strokeWidth={0.7}
        attrs={{ "font-size": 10 }}
      />
      <Heading at={[left, 70]}>FOOT PATH</Heading>
      {walk.map((point, i) => {
        // Spacing between dots is speed: even on the ground, quick through the air.
        return i % 2 ? null : (
          <Fig.Point
            key={i}
            at={plot(point)}
            radius={1.5}
            tone={grounded[i] ? "accent" : "ink"}
            opacity={grounded[i] ? 1 : 0.6}
          />
        )
      })}
      <Fig.Path d={line(walk.map(plot)) + "Z"} strokeWidth={0.6} opacity={0.5} />
      <Fig.Point at={plot([fx, fy])} radius={5} open tone="accent" />
      <Fig.Guide from={[left, top + 92]} to={[left + 226, top + 92]} />
      <Readout
        at={[left, 250]}
        width={226}
        title="Gait"
        rows={[
          ["Crank", `${(progress * 360).toFixed(0)}°`, true],
          ["Foot height", (fy - floor).toFixed(1), true],
          ["Step height", height.toFixed(1)],
          [
            "On the ground",
            `${Math.round((100 * grounded.filter(Boolean).length) / samples)} % of a turn`,
          ],
        ]}
      />
      {Object.entries(bars)
        .filter(([name]) => name !== "l")
        .map(([name, length], i) => (
          <g key={name}>
            <Label at={[left + (i % 3) * 78, 374 + Math.floor(i / 3) * 19]} size={10} tone="muted">
              {name}
            </Label>
            <Label at={[left + 18 + (i % 3) * 78, 374 + Math.floor(i / 3) * 19]} size={10}>
              {length.toFixed(1)}
            </Label>
          </g>
        ))}
      <Label at={[left, 470]} size={9.5} tone="muted">
        {`bar lengths, crank ${((angle / degrees + 360) % 360).toFixed(0)}° from level`}
      </Label>
    </>
  )
}
