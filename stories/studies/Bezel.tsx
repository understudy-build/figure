import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, lerp, wave } from "./parts"
import { Heading, Label } from "./sheet"

type V = Fig.Point3
const blurs = [0, 0.7, 1.6, 3.2, 6] as const

/** Filled in space, so a near tick is wider on the page than a far one. */
const bar = (angle: number, inner: number, outer: number, width: number): V[] => {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return (
    [
      [inner, -width],
      [outer, -width],
      [outer, width],
      [inner, width],
    ] as const
  ).map(([r, t]): V => [r * c - t * s, r * s + t * c, 0])
}
const band = (from: number, to: number, radius: number, width: number): V[] => {
  const steps = 5
  const edge = (r: number) =>
    Array.from({ length: steps + 1 }, (_, i): V => {
      const angle = lerp(from, to, i / steps)
      return [r * Math.cos(angle), r * Math.sin(angle), 0]
    })
  return [...edge(radius - width), ...edge(radius + width).toReversed()]
}

type Ink = { points: V[]; opacity: number; tone?: boolean }
const ring = (radius: number, opacity: number, width = 0.35): Ink[] =>
  Array.from({ length: 96 }, (_, i) => ({
    points: band((i / 96) * Fig.turn, ((i + 1.04) / 96) * Fig.turn, radius, width),
    opacity,
  }))
const fixed: Ink[] = [...ring(150, 0.95, 0.5), ...ring(214, 0.5), ...ring(292, 0.3)]
const ticks = (count: number, major: number, inner: number, turned: number, tone = false): Ink[] =>
  Array.from({ length: count }, (_, i) => {
    const large = i % major === 0,
      middle = i % (major / 2) === 0
    return {
      points: bar(
        turned + (i / count) * Fig.turn,
        inner,
        inner + (large ? 26 : middle ? 17 : 10),
        large ? 1.1 : 0.6,
      ),
      opacity: large ? 1 : 0.7,
      tone: tone && large,
    }
  })

const pointer = (radius: number, angle: number, size: number): Ink => ({
  points: (
    [
      [radius, 0],
      [radius - size, size * 0.62],
      [radius - size, -size * 0.62],
    ] as const
  ).map(([r, s]): V => [
    r * Math.cos(angle) - s * Math.sin(angle),
    r * Math.sin(angle) + s * Math.cos(angle),
    0,
  ]),
  opacity: 1,
  tone: true,
})

export function Bezel({ progress, turn }: { progress: number; turn: Turn }) {
  const t = wave(progress)
  // Rings turn at 1 : −2.5 about the axis while the lens racks from the far rim to the near one.
  const slow = progress * 36 * degrees
  const fast = -progress * 90 * degrees
  const camera = space.camera({
    origin: [480, 300],
    target: [lerp(-20, 150, t), lerp(60, -20, t), 0],
    azimuth: lerp(-0.5, 0.1, t) + turn.azimuth,
    elevation: lerp(0.5, 0.3, t) + turn.elevation,
    roll: lerp(-0.1, 0.06, t),
    distance: 420,
    zoom: lerp(2.4, 3.3, t),
  })
  const focus = lerp(1.06, 1.24, t)
  const dashes: Ink[] = Array.from({ length: 60 }, (_, i) => ({
    points: band((i / 60) * Fig.turn, ((i + 0.5) / 60) * Fig.turn, 92, 0.35),
    opacity: 0.6,
  }))
  const gauge = Array.from({ length: 40 }, (_, i) => ({
    points: band(0.5 + slow + i * 0.03, 0.5 + slow + (i + 1.04) * 0.03, 286, 1),
    opacity: 1,
  }))
  const all: Ink[] = [
    ...fixed,
    ...dashes,
    ...gauge,
    ...ticks(120, 10, 160, fast),
    ...ticks(180, 10, 228, slow, true),
    pointer(148, fast + 0.26, 12),
    pointer(212, 0.2, 13),
  ]
  // Sort what is drawn by how far it sits from the focal plane, then blur each group once.
  const groups = blurs.map(() => ({ ink: "", soft: "", tone: "" }))
  for (const { points, opacity, tone } of all) {
    if (points.some((point) => camera.clearance(point) < 8)) continue
    const seen = points.map(camera.see)
    if (seen.every(([x, y]) => x < -60 || x > 1020 || y < -60 || y > 600)) continue
    const nearness = seen.reduce((sum, [, , near]) => sum + near, 0) / seen.length
    const defocus = Math.abs(nearness - focus) * 15
    const group = groups[blurs.findLastIndex((blur) => defocus >= blur)]!
    const d = "M" + seen.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L") + "Z"
    if (tone) group.tone += d
    else if (opacity > 0.8) group.ink += d
    else group.soft += d
  }
  const reading = (((0.2 - slow) / degrees + 360) % 360) / 2
  return (
    <>
      <defs>
        {blurs.slice(1).map((blur, i) => (
          <filter key={blur} id={`soft-${i + 1}`} x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation={blur} />
          </filter>
        ))}
        <radialGradient id="vignette" cx="50%" cy="54%" r="62%">
          <stop offset="0.45" stopColor="var(--fig-paper)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--fig-paper)" />
        </radialGradient>
        <clipPath id="bezel-frame">
          <rect width={960} height={540} />
        </clipPath>
      </defs>
      <g clipPath="url(#bezel-frame)" stroke="none" fill="currentColor">
        {groups
          .map(({ ink, soft, tone }, i) => (
            <g key={i} {...(i ? { filter: `url(#soft-${i})` } : {})}>
              <path d={soft} opacity={0.5} />
              <path d={ink} opacity={0.92} />
              <path d={tone} fill="var(--accent)" />
            </g>
          ))
          .toReversed()}
        <rect width={960} height={540} fill="url(#vignette)" />
      </g>
      <Heading at={[42, 42]}>BEZEL, MACRO</Heading>
      <Label at={[42, 496]} size={10} tone="muted">
        {`focus ${(420 / focus).toFixed(0)} mm`}
      </Label>
      <Label at={[42, 512]} size={10} tone="muted">
        {`outer ring ${reading.toFixed(1)}`}
      </Label>
    </>
  )
}
