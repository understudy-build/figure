import * as Fig from "@understudy-build/figure/react"

import { line } from "../animation/drawing"
import { degrees } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const index = 1.49
const focal = 250
const face = 372
const middle = 270
const half = 168
const zones = 14
const base = 7

/** Slope of the facet that sends a ray from the focus out level, by Snell's law. */
function facet(height: number) {
  const inside = Math.asin(Math.sin(Math.atan2(height, focal)) / index)
  return Math.atan2(index * Math.sin(inside), index * Math.cos(inside) - 1)
}
const width = half / zones
const teeth = Array.from({ length: zones }, (_, i) => {
  const low = i * width
  const tilt = facet(low + width / 2)
  return { low, high: low + width, tilt, rise: width * Math.tan(tilt) }
})
const profile: Fig.Point[] = [
  ...teeth.toReversed().flatMap(({ low, high, rise }): Fig.Point[] => [
    [face + base, middle - high],
    [face + base + rise, middle - low],
  ]),
  ...teeth.flatMap(({ low, high, rise }): Fig.Point[] => [
    [face + base + rise, middle + low],
    [face + base, middle + high],
  ]),
  [face, middle + half],
  [face, middle - half],
]
// The same slopes without the steps give the lens this one replaces.
const thick = (() => {
  const heights = Array.from({ length: 61 }, (_, i) => (i / 60) * half)
  let x = 0
  const curve = heights.map((height, i): Fig.Point => {
    if (i) x -= (half / 60) * Math.tan(facet(height - half / 120))
    return [x, height]
  })
  const edge = face + base - x
  const solid = [
    ...curve.toReversed().map(([dx, h]): Fig.Point => [edge + dx, middle - h]),
    ...curve.map(([dx, h]): Fig.Point => [edge + dx, middle + h]),
  ]
  const glass = curve.reduce(
    (sum, [dx], i) => (i ? sum + (dx - x) * (heights[i]! ** 2 - heights[i - 1]! ** 2) : 0),
    base * half * half,
  )
  return { solid, glass }
})()
const thin = teeth.reduce((sum, { low, high, rise }) => {
  const area = high ** 2 - low ** 2
  // A facet's mean thickness over its ring, weighted toward the rim.
  return sum + base * area + rise * (area - ((2 / 3) * (high ** 3 - low ** 3) - low * area) / width)
}, 0)

/** Follow one ray through both faces. Returns where it bends and the direction it leaves in. */
function trace(source: Fig.Point, height: number) {
  const [sx, sy] = source
  const way = Math.atan2(height - sy, face - sx)
  const inside = Math.asin(Math.sin(way) / index)
  const sign = Math.sign(height) || 1
  for (const { low, high, tilt, rise } of teeth) {
    // Meet the facet line x = base + rise * (high - |y|) / width.
    const slope = Math.tan(inside)
    const y0 = Math.abs(height),
      along = slope * sign
    const x = (base + (rise * (high - y0)) / width) / (1 + (rise * along) / width)
    const y = y0 + along * x
    if (y < low || y > high) continue
    const normal = tilt * sign
    const bent = index * Math.sin(inside - normal)
    if (Math.abs(bent) > 1) return undefined
    return {
      enter: [face, height] as Fig.Point,
      leave: [face + x, y * sign] as Fig.Point,
      out: Math.asin(bent) + normal,
    }
  }
  return undefined
}

export function Fresnel({ progress }: { progress: number }) {
  // Slide the lamp through the focus and back, then lift it off the axis.
  const slide = Math.sin(progress * Fig.turn * 2) * (progress < 0.5 ? 1 : 0)
  const raise = Math.sin((progress - 0.5) * Fig.turn * 2) * (progress < 0.5 ? 0 : 1)
  const source: Fig.Point = [face - focal + slide * 66, raise * 34]
  const rays = teeth
    .flatMap(({ low }) => [low + width / 2, -(low + width / 2)])
    .flatMap((height) => {
      const ray = trace(source, height)
      return ray ? [ray] : []
    })
  const end = 640
  const at = ([x, y]: Fig.Point): Fig.Point => [x, middle + y]
  const spread = Math.max(...rays.map(({ out }) => out)) - Math.min(...rays.map(({ out }) => out))
  const mean = rays.reduce((sum, { out }) => sum + out, 0) / rays.length
  const front: Fig.Point = [800, 190]
  const focused = spread / degrees < 0.6
  return (
    <>
      <defs>
        <pattern
          id="glass"
          width={6}
          height={6}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <path d="M0 0V6" stroke="currentColor" strokeWidth={0.7} />
        </pattern>
      </defs>
      <Heading at={[42, 42]}>FRESNEL LENS</Heading>
      <Fig.Guide from={[42, middle]} to={[end + 12, middle]} dashed />
      <Fig.Path
        d={line(thick.solid)}
        attrs={{ "stroke-dasharray": "10 3 2 3 2 3" }}
        strokeWidth={0.8}
        opacity={0.65}
      />
      {rays.map(({ enter, leave, out }, i) => {
        const far: Fig.Point = [end, leave[1] + (end - leave[0]) * Math.tan(out)]
        return (
          <Fig.Path
            key={i}
            d={line([source, enter, leave, far].map(at))}
            tone="accent"
            strokeWidth={0.9}
            opacity={0.85}
          />
        )
      })}
      <Fig.Path d={line(profile) + "Z"} fill="var(--fig-paper)" stroke="none" opacity={0.6} />
      <Fig.Path d={line(profile) + "Z"} fill="url(#glass)" strokeWidth={1.3} />
      {Array.from({ length: 5 }, (_, i) => {
        const r = (i * 46 + progress * 46 * 12) % 230
        const reach = Math.atan2(half, focal)
        return r > 12 ? (
          <Fig.Path
            key={i}
            d={line(
              Array.from({ length: 17 }, (__, k) =>
                at(Fig.polar(source, { angle: ((k - 8) / 8) * reach, radius: r })),
              ),
            )}
            strokeWidth={0.6}
            opacity={0.4 * (1 - r / 230)}
          />
        ) : null
      })}
      <Fig.Point at={at(source)} radius={8} open tone="accent" />
      <Fig.Point at={at(source)} radius={3.4} tone="accent" />
      <Fig.Point at={at([face - focal, 0])} radius={2} />
      <Fig.Dimension
        from={[face - focal, 452]}
        to={[face, 452]}
        offset={22}
        label={String(focal)}
        strokeWidth={0.7}
        attrs={{ "font-size": 10 }}
      />
      <Note
        at={at(source)}
        to={[150, 120]}
        title="Lamp"
        detail={focused ? "at the focus" : "off the focus"}
        tone="accent"
      />
      <Note
        at={[thick.solid[84]![0], thick.solid[84]![1]]}
        to={[470, 494]}
        title="Plain lens"
        detail="same slopes, unbroken"
      />
      <Heading at={[690, 70]}>FRONT</Heading>
      {teeth.map(({ high }, i) => (
        <circle
          key={i}
          cx={front[0]}
          cy={front[1]}
          r={high * 0.56}
          strokeWidth={i === zones - 1 ? 1.3 : 0.7}
        />
      ))}
      <Fig.Guide from={[front[0] - 108, front[1]]} to={[front[0] + 108, front[1]]} dashed />
      <Fig.Guide from={[front[0], front[1] - 108]} to={[front[0], front[1] + 108]} dashed />
      <Readout
        at={[690, 336]}
        width={226}
        title="Beam"
        rows={[
          ["Divergence", `${(spread / degrees).toFixed(1)}°`, true],
          ["Aim", `${(-mean / degrees).toFixed(1)}°`, true],
          ["Refractive index", index.toFixed(2)],
          ["Rings", String(zones)],
          ["Glass saved", `${Math.round(100 * (1 - thin / thick.glass))} %`],
        ]}
      />
      <Label at={[690, 462]} size={9.5} tone="muted">
        Every ray is refracted twice.
      </Label>
    </>
  )
}
