import * as Fig from "@understudy-build/figure/react"
import type { ReactNode } from "react"

type Anchor = "start" | "middle" | "end"
const small = { "font-size": 10, "letter-spacing": "0.02em" }

export function Label({
  at,
  children,
  anchor = "start",
  size = 11,
  tone = "ink",
  opacity = 1,
}: {
  at: Fig.Point
  children: ReactNode
  anchor?: Anchor
  size?: number
  tone?: Fig.Tone
  opacity?: number
}) {
  return (
    <Fig.Text
      at={at}
      tone={tone}
      opacity={opacity}
      attrs={{
        "text-anchor": anchor,
        "font-size": size,
        "letter-spacing": "0",
        "paint-order": "stroke",
        stroke: "var(--fig-paper)",
        "stroke-width": 4,
      }}
    >
      {children}
    </Fig.Text>
  )
}

/** A callout with a name, and a quieter line of data under it. */
export function Note({
  at,
  to,
  title,
  detail,
  tone = "ink",
  opacity = 1,
}: {
  at: Fig.Point
  to: Fig.Point
  title: string
  detail?: string
  tone?: Fig.Tone
  opacity?: number
}) {
  if (opacity <= 0.01) return null
  const side = to[0] >= at[0] ? 1 : -1
  const anchor = side === 1 ? "start" : "end"
  const elbow = to[0] - side * 14
  return (
    <g opacity={opacity}>
      <Fig.Path
        d={`M${at.join(" ")}L${elbow} ${to[1]}H${to[0]}`}
        strokeWidth={0.6}
        opacity={0.7}
        tone={tone}
      />
      <Fig.Point at={at} radius={2} tone={tone} />
      <rect
        x={to[0] - 1.5}
        y={to[1] - 1.5}
        width={3}
        height={3}
        fill="currentColor"
        stroke="none"
      />
      <Label at={[to[0] + side * 8, to[1]]} anchor={anchor} tone={tone}>
        {title}
      </Label>
      {detail ? (
        <Label at={[to[0] + side * 8, to[1] + 13]} anchor={anchor} size={9.5} tone="muted">
          {detail}
        </Label>
      ) : null}
    </g>
  )
}

/** Values in the margin. A third entry set to true marks the one being driven. */
export function Readout({
  at: [x, y],
  width = 170,
  title,
  rows,
}: {
  at: Fig.Point
  width?: number
  title: string
  rows: readonly (readonly [name: string, value: string, live?: boolean])[]
}) {
  return (
    <g>
      <Fig.Text
        at={[x, y]}
        tone="muted"
        attrs={{ ...small, "text-anchor": "start", "font-size": 9, "letter-spacing": "0.1em" }}
      >
        {title.toUpperCase()}
      </Fig.Text>
      <Fig.Guide from={[x, y + 11]} to={[x + width, y + 11]} />
      {rows.map(([name, value, live], i) => (
        <g key={name}>
          <Fig.Text
            at={[x, y + 25 + i * 17]}
            tone="muted"
            attrs={{ ...small, "text-anchor": "start" }}
          >
            {name}
          </Fig.Text>
          <Fig.Text
            at={[x + width, y + 25 + i * 17]}
            tone={live ? "accent" : "ink"}
            attrs={{ ...small, "text-anchor": "end", style: "font-variant-numeric:tabular-nums" }}
          >
            {value}
          </Fig.Text>
        </g>
      ))}
    </g>
  )
}

export function Heading({ at, children }: { at: Fig.Point; children: ReactNode }) {
  return (
    <Fig.Text
      at={at}
      tone="muted"
      attrs={{ "text-anchor": "start", "font-size": 9, "letter-spacing": "0.1em" }}
    >
      {children}
    </Fig.Text>
  )
}
