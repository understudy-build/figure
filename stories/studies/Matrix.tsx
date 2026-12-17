import * as Fig from "@understudy-build/figure/react"

import { phase } from "../animation/drawing"
import { clamp, lerp } from "./parts"
import { Heading, Label } from "./sheet"

const center: Fig.Point = [480, 262]
const scale = 13
const cells = 7

const glyphs = {
  wait: ["0011100", "0100010", "1000001", "1000001", "1000001", "0100010", "0011100"],
  run: ["0010000", "0011000", "0011100", "0011110", "0011100", "0011000", "0010000"],
  done: ["0000000", "0000001", "0000010", "1000100", "0101000", "0010000", "0000000"],
  idle: ["0000000", "0000000", "0000000", "0101010", "0000000", "0000000", "0000000"],
} as const
const states = [
  ["Queued", "wait"],
  ["Running", "run"],
  ["Done", "done"],
  ["Idle", "idle"],
] as const

/** Corners that ease into the sides, so curvature has no jump where the straight begins. */
function squircle(half: number, radius: number) {
  const reach = Math.min(half, radius * 1.528)
  const pull = reach * 0.18
  const side = [1, 0, -1, 0] as const
  const corners = side.map((dx, i) => {
    const dy = side[(i + 3) % 4]!
    // Walk along (dx, dy), then turn right around the corner ahead.
    const put = (ahead: number, inward: number) =>
      `${center[0] + dx * ahead - dy * inward} ${center[1] + dy * ahead + dx * inward}`
    const edge = -half
    return (
      `${i ? "L" : "M"}${put(half - reach, edge)}` +
      `C${put(half - pull, edge)} ${put(half, edge + pull)} ${put(half, edge + reach)}`
    )
  })
  return corners.join("") + "Z"
}

export function Matrix({ progress }: { progress: number }) {
  const draw = phase(progress, [0.01, 0.14])
  const measure = phase(progress, [0.12, 0.26])
  // The part is redrawn from its numbers, so every dimension follows as they change.
  const size = lerp(23.6, 20, phase(progress, [0.28, 0.42]))
  const radius = lerp(7.2, 5.6, phase(progress, [0.36, 0.46]))
  const pitch = lerp(2.2, 1.9, phase(progress, [0.4, 0.5]))
  const dot = lerp(1.5, 1.12, phase(progress, [0.44, 0.54]))
  const light = phase(progress, [0.56, 0.64])
  const half = (size * scale) / 2
  const inset = ((cells - 1) * pitch * scale) / 2
  const pad = inset + (dot * scale) / 2 + 15
  const beat = clamp((progress - 0.6) / 0.4) * states.length
  const current = Math.min(states.length - 1, Math.floor(beat))
  const [name, glyph] = states[current]!
  const previous = states[Math.max(0, current - 1)]![1]
  const [x, y] = center
  const shown = measure * (1 - light)
  const style = { strokeWidth: 0.7, attrs: { "font-size": 10 } }
  const seen = { pathLength: 1, strokeDasharray: "1 1", strokeDashoffset: 1 - draw }
  return (
    <>
      <defs>
        <pattern
          id="dots"
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0V4" stroke="currentColor" strokeWidth={0.6} />
        </pattern>
        <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation={5} />
        </filter>
      </defs>
      <Heading at={[42, 42]}>STATUS LAMP</Heading>
      <g opacity={1 - light}>
        <Fig.Guide from={[x, 24]} to={[x, 500]} dashed opacity={0.35 * draw} />
        <Fig.Guide from={[x - 300, y]} to={[x + 300, y]} dashed opacity={0.35 * draw} />
        <Fig.Guide
          from={[x - half, y - half]}
          to={[x + half, y + half]}
          dashed
          opacity={0.25 * draw}
        />
        <Fig.Guide
          from={[x + half, y - half]}
          to={[x - half, y + half]}
          dashed
          opacity={0.25 * draw}
        />
      </g>
      <path
        d={squircle(half, radius * scale)}
        strokeWidth={1.5}
        fill="currentColor"
        fillOpacity={0.05 * light}
        {...(draw < 1 ? seen : {})}
      />
      <rect
        x={x - pad}
        y={y - pad}
        width={pad * 2}
        height={pad * 2}
        rx={16}
        strokeWidth={0.8}
        opacity={draw * lerp(1, 0.35, light)}
      />
      {Array.from({ length: cells * cells }, (_, i) => {
        const column = i % cells,
          row = Math.floor(i / cells)
        const at: Fig.Point = [x + column * pitch * scale - inset, y + row * pitch * scale - inset]
        const order = clamp(draw * 2.4 - (column + row) / 9)
        // A new state sweeps across from the left, one column at a time.
        const turned = clamp((beat - current) * 5 - column * 0.22)
        const on =
          Number(glyphs[glyph][row]![column]) * turned +
          Number(glyphs[previous][row]![column]) * (1 - turned) * Number(current > 0)
        const r = (dot * scale) / 2
        return (
          <g key={i} opacity={order}>
            {on * light > 0.02 ? (
              <circle
                cx={at[0]}
                cy={at[1]}
                r={r * 1.5}
                fill="var(--accent)"
                stroke="none"
                filter="url(#glow)"
                opacity={0.65 * on * light}
              />
            ) : null}
            <circle
              cx={at[0]}
              cy={at[1]}
              r={r}
              strokeWidth={0.9}
              strokeOpacity={1 - light}
              fill="url(#dots)"
              opacity={1 - light * 0.85}
            />
            <circle
              cx={at[0]}
              cy={at[1]}
              r={r}
              fill={on > 0.5 ? "var(--accent)" : "currentColor"}
              stroke="none"
              opacity={light * lerp(0.14, 1, on)}
            />
          </g>
        )
      })}
      {shown > 0.01 ? (
        <g opacity={shown}>
          <Fig.Dimension
            from={[x - half, y - half]}
            to={[x + half, y - half]}
            offset={-46}
            label={size.toFixed(1)}
            {...style}
          />
          <Fig.Dimension
            from={[x + half, y - half]}
            to={[x + half, y + half]}
            offset={-92}
            label={size.toFixed(1)}
            {...style}
          />
          <Fig.Dimension
            from={[x - half, y + pad]}
            to={[x - half, y - pad]}
            offset={-46}
            label={((pad * 2) / scale).toFixed(1)}
            {...style}
          />
          <Fig.Dimension
            from={[x + inset, y - inset]}
            to={[x + inset, y - inset + pitch * scale]}
            offset={-(half - inset) - 40}
            label={pitch.toFixed(2)}
            strokeWidth={0.7}
            attrs={{ "font-size": 9 }}
          />
          <Fig.Leader
            at={[x - half + radius * scale * 0.29, y - half + radius * scale * 0.29]}
            to={[x - half - 64, y - half - 34]}
            label={`R ${radius.toFixed(1)}`}
            {...style}
          />
          <Fig.Leader
            at={[
              x + inset + (dot * scale) / 2 / Math.SQRT2,
              y + inset + (dot * scale) / 2 / Math.SQRT2,
            ]}
            to={[x + half + 64, y + half + 40]}
            label={`⌀ ${dot.toFixed(2)} × 49`}
            {...style}
          />
        </g>
      ) : null}
      <g opacity={light}>
        {states.map(([label], i) => (
          <Label
            key={label}
            at={[x + (i - 1.5) * 92, y + half + 62]}
            anchor="middle"
            size={12}
            tone={i === current ? "accent" : "muted"}
          >
            {label}
          </Label>
        ))}
        <Label at={[918, 42]} anchor="end" size={10} tone="muted">
          {name}
        </Label>
      </g>
    </>
  )
}
