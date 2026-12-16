import * as Fig from "@understudy-build/figure/react"

import { accent, fine, line, paper, phase } from "./drawing"

// A trefoil wraps twice around the axis and three times through the hole.
const count = 144
const knot = Array.from({ length: count }, (_, i): Fig.Point3 => {
  const t = (i / count) * Fig.turn
  const r = 51 * (2 + Math.cos(3 * t))
  return [r * Math.cos(2 * t), r * Math.sin(2 * t), 64 * Math.sin(3 * t)]
})
const section = Array.from({ length: 9 }, (_, i) => {
  const angle = (i * Fig.turn) / 16
  return [22 * Math.cos(angle), 22 * Math.sin(angle)] as const
})

function tube(spin: number, tilt: number) {
  const c = Math.cos(spin),
    s = Math.sin(spin),
    v = Math.sin(tilt),
    u = Math.cos(tilt)
  const project = Fig.projection({ origin: [248, 220], x: [c, s * u], y: [-s, c * u], z: [0, -v] })
  const axis = knot.map((point) => {
    const [x, y, z] = point
    return { xy: project(point), depth: (s * x + c * y) * v + u * z }
  })
  // Each cross section is perpendicular to the local tangent. Only its near half is visible.
  const rings = axis.map(({ xy: [x, y], depth }, i) => {
    const a = axis[(i + count - 1) % count]!,
      b = axis[(i + 1) % count]!
    const dx = b.xy[0] - a.xy[0],
      dy = b.xy[1] - a.xy[1],
      dz = b.depth - a.depth
    const l = Math.hypot(dx, dy) || 1
    const slope = dz / Math.hypot(l, dz)
    const points = section.map(([across, along]): Fig.Point => [
      x + (-dy * across - dx * along * slope) / l,
      y + (dx * across - dy * along * slope) / l,
    ])
    return { points, depth }
  })
  // Draw the far strips first so the crossings change as the knot turns.
  return rings
    .map(({ points, depth }, i) => {
      const next = rings[(i + 1) % count]!
      const d = line(points) + "L" + line(next.points.toReversed()).slice(1) + "Z"
      const grid = points.map((at, k) => line([at, next.points[k]!])).join("")
      return { i, depth: depth + next.depth, d, grid }
    })
    .toSorted((a, b) => a.depth - b.depth)
}

const plans = [
  { y: 131, label: "PLAN", vertical: 1 },
  { y: 315, label: "FRONT", vertical: 2 },
] as const
const views = plans.map(({ y, label, vertical }) => {
  const points = knot.map(([x, b, z]): Fig.Point => [
    647 + x * 0.49,
    y + (vertical === 1 ? b : -z) * 0.49,
  ])
  return (
    <g key={label}>
      <Fig.Guide from={[535, y]} to={[761, y]} dashed />
      <Fig.Guide from={[647, y - 81]} to={[647, y + 81]} dashed />
      <Fig.Path d={line(points) + "Z"} />
      <Fig.Path d={line(points.slice(0, 8))} tone="accent" strokeWidth={4} />
      <Fig.Text at={[550, y - 77]} tone="muted" attrs={{ "text-anchor": "start" }}>
        {label}
      </Fig.Text>
    </g>
  )
})

export function Projection({ progress }: { progress: number }) {
  const spin = progress * Fig.turn + 0.2
  const tilt = 0.28 + 0.98 * phase(progress, [0.16, 0.56]) - 0.98 * phase(progress, [0.61, 0.97])
  return (
    <>
      <Fig.Guide from={[0, 220]} to={[496, 220]} dashed />
      <Fig.Guide from={[248, 0]} to={[248, 440]} dashed />
      <Fig.Guide from={[497, 22]} to={[497, 418]} />
      <circle cx={248} cy={220} r={190} stroke={fine} strokeDasharray="1 6" />
      {tube(spin, tilt).map(({ i, d, grid }) => (
        <g key={i} stroke={i < 7 ? accent : "currentColor"}>
          <path d={d} fill={i < 7 ? accent : paper} strokeWidth={0.85} />
          <path d={grid} stroke={i < 7 ? paper : "currentColor"} strokeWidth={0.6} opacity={0.74} />
        </g>
      ))}
      {views}
    </>
  )
}
