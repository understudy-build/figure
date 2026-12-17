import * as Fig from "@understudy-build/figure/react"

import { line } from "../animation/drawing"
import { degrees } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const count = 12
const wavelength = 52
const spacing = wavelength / 2
const origin: Fig.Point = [330, 440]
const reach = 360

/** Amplitude of all elements together, from 0 to 1, in one direction off the normal. */
function gain(direction: number, steer: number) {
  const step = (Math.PI * spacing * 2 * (Math.sin(direction) - Math.sin(steer))) / wavelength
  if (Math.abs(Math.sin(step / 2)) < 1e-6) return 1
  return Math.abs(Math.sin((count * step) / 2) / (count * Math.sin(step / 2)))
}

export function Phased({ progress }: { progress: number }) {
  const steer = 38 * degrees * Math.sin(progress * Fig.turn)
  const elements = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing)
  // Each element waits long enough for all the waves to line up in the steered direction.
  const delays = elements.map((x) => x * Math.sin(steer))
  const earliest = Math.min(...delays)
  const time = progress * wavelength * 16
  const pattern = (radius: number, decibels: boolean) =>
    line(
      Array.from({ length: 241 }, (_, i) => {
        const direction = ((i - 120) / 120) * 88 * degrees
        const value = gain(direction, steer)
        const size = decibels ? Math.max(0, 1 + Math.log10(Math.max(value, 1e-4)) / 2) : value
        return Fig.polar([0, 0], { angle: direction - Fig.turn / 4, radius: size * radius })
      }),
    )
  const beam = Fig.polar(origin, { angle: steer - Fig.turn / 4, radius: reach })
  const normal: Fig.Point = [Math.sin(steer), -Math.cos(steer)]
  const fronts = Array.from({ length: 8 }, (_, i) => i * wavelength + (time % wavelength))
  const half = (count * spacing) / 2
  const width =
    2 * Math.asin(Math.min(1, (0.886 * wavelength) / (count * spacing) / 2 / Math.cos(steer)))
  const left = 690
  const plot: Fig.Point = [803, 216]
  return (
    <>
      <defs>
        <clipPath id="field">
          <rect x={42} y={64} width={600} height={376} />
        </clipPath>
        <linearGradient id="fade" x1={0} y1={64} x2={0} y2={440} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#000" />
          <stop offset="0.5" stopColor="#fff" />
        </linearGradient>
        <mask id="field-fade">
          <rect x={42} y={64} width={600} height={380} fill="url(#fade)" />
        </mask>
      </defs>
      <Heading at={[42, 42]}>PHASED ARRAY</Heading>
      <g clipPath="url(#field)" mask="url(#field-fade)">
        {elements.map((x, i) =>
          fronts.map((radius, k) => {
            const r = radius - (delays[i]! - earliest)
            return r > 2 ? (
              <path
                key={`${i},${k}`}
                d={`M${origin[0] + x - r} ${origin[1]}A${r} ${r} 0 0 1 ${origin[0] + x + r} ${origin[1]}`}
                strokeWidth={0.6}
                opacity={0.34}
              />
            ) : null
          }),
        )}
      </g>
      {fronts.map((radius) => {
        // The envelope: a straight front at right angles to the beam.
        const distance = radius + earliest
        const mid: Fig.Point = [origin[0] + normal[0] * distance, origin[1] + normal[1] * distance]
        const a: Fig.Point = [
          mid[0] - normal[1] * half * Math.cos(steer),
          mid[1] + normal[0] * half * Math.cos(steer),
        ]
        const b: Fig.Point = [
          mid[0] + normal[1] * half * Math.cos(steer),
          mid[1] - normal[0] * half * Math.cos(steer),
        ]
        return distance > half * Math.abs(Math.sin(steer)) && distance < reach - 6 ? (
          <Fig.Path
            key={radius}
            d={line([a, b])}
            tone="accent"
            strokeWidth={1.8}
            opacity={1 - distance / reach / 1.3}
          />
        ) : null
      })}
      <Fig.Guide from={origin} to={[origin[0], 78]} dashed />
      <Fig.Arrow from={origin} to={beam} tone="accent" strokeWidth={1.2} />
      {Math.abs(steer) > 0.03 ? (
        <Fig.Angle
          at={origin}
          from={-Fig.turn / 4}
          to={steer - Fig.turn / 4}
          radius={300}
          label={`${Math.abs(steer / degrees).toFixed(1)}°`}
          strokeWidth={0.8}
          attrs={{ "font-size": 10 }}
        />
      ) : null}
      <Fig.Path
        d={`M${origin[0] - half - 12} ${origin[1]}H${origin[0] + half + 12}`}
        strokeWidth={1.3}
      />
      {elements.map((x, i) => {
        const wait = delays[i]! - earliest
        return (
          <g key={x}>
            <path
              d={`M${origin[0] + x} ${origin[1]}l-6 -9h12z`}
              fill="var(--fig-paper)"
              strokeWidth={1.1}
            />
            <rect
              x={origin[0] + x - 5}
              y={origin[1] + 14}
              width={10}
              height={46}
              strokeWidth={0.6}
              opacity={0.6}
            />
            <rect
              x={origin[0] + x - 5}
              y={origin[1] + 60 - wait * 0.22}
              width={10}
              height={Math.max(0.01, wait * 0.22)}
              fill="var(--accent)"
              stroke="none"
            />
            <path d={`M${origin[0] + x} ${origin[1]}v14`} strokeWidth={0.8} />
          </g>
        )
      })}
      <Note
        at={[origin[0] + half - spacing / 2, origin[1] + 37]}
        to={[540, 486]}
        title="Delay line"
        detail="one per element"
      />
      <Note
        at={[origin[0] - half + spacing / 2, origin[1] - 9]}
        to={[130, 486]}
        title="Element"
        detail="half a wave apart"
      />
      <Heading at={[left, 70]}>RADIATION PATTERN, 40 DB</Heading>
      <g transform={`translate(${plot.join(" ")})`}>
        {[1, 0.75, 0.5, 0.25].map((r) => (
          <path
            key={r}
            d={`M${-r * 113} 0A${r * 113} ${r * 113} 0 0 1 ${r * 113} 0`}
            strokeWidth={0.6}
            opacity={0.4}
          />
        ))}
        {[-60, -30, 0, 30, 60].map((angle) => (
          <Fig.Guide
            key={angle}
            from={[0, 0]}
            to={Fig.polar([0, 0], { angle: angle * degrees - Fig.turn / 4, radius: 113 })}
            dashed
          />
        ))}
        <Fig.Path
          d={pattern(113, true) + "Z"}
          strokeWidth={1}
          fill="currentColor"
          attrs={{ "fill-opacity": 0.08 }}
        />
        <Fig.Path
          d={pattern(113, false) + "Z"}
          tone="accent"
          strokeWidth={1.3}
          fill="var(--accent)"
          attrs={{ "fill-opacity": 0.2 }}
        />
        <path d="M-113 0H113" strokeWidth={1.1} />
      </g>
      {[-60, -30, 30, 60].map((angle) => (
        <Label
          key={angle}
          at={Fig.polar(plot, { angle: angle * degrees - Fig.turn / 4, radius: 124 })}
          anchor="middle"
          size={9}
          tone="muted"
        >
          {Math.abs(angle)}
        </Label>
      ))}
      <Readout
        at={[left, 270]}
        width={226}
        title="Beam"
        rows={[
          ["Steering", `${(steer / degrees).toFixed(1)}°`, true],
          ["Phase step", `${((steer === 0 ? 0 : Math.sin(steer)) * 180).toFixed(1)}°`, true],
          ["Half-power width", `${(width / degrees).toFixed(1)}°`, true],
          ["Elements", String(count)],
          ["Moving parts", "0"],
        ]}
      />
      <Heading at={[left, 404]}>PHASE PER ELEMENT</Heading>
      <Fig.Guide from={[left, 416]} to={[left + 226, 416]} />
      {elements.map((x, i) => {
        const phase = ((((delays[i]! - earliest) / wavelength) % 1) + 1) % 1
        const at: Fig.Point = [left + 9 + i * 18.9, 438]
        return (
          <g key={x}>
            <circle cx={at[0]} cy={at[1]} r={7.5} strokeWidth={0.8} />
            <Fig.Path
              d={line([at, Fig.polar(at, { angle: phase * Fig.turn - Fig.turn / 4, radius: 7.5 })])}
              tone="accent"
              strokeWidth={1.4}
            />
          </g>
        )
      })}
    </>
  )
}
