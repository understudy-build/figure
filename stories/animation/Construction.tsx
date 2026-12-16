import * as Fig from "@understudy-build/figure/react"
import { useId } from "react"

import { accent, fine, phase, trace, halo } from "./drawing"

const center: Fig.Point = [234, 220]
const radius = 89
const stations = Array.from({ length: 6 }, (_, i) =>
  Fig.polar(center, { angle: (i * Fig.turn) / 6, radius }),
)
const petal = "M0 0A89 89 0 0 1 89 0A89 89 0 0 1 0 0Z"

export function Construction({ progress }: { progress: number }) {
  const hatch = useId()
  const sweep = phase(progress, [0.02, 0.28])
  const needle = Fig.polar(center, { angle: Fig.turn * sweep, radius })
  const finish = phase(progress, [0.72, 0.96])
  return (
    <>
      <defs>
        <pattern
          id={hatch}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V4" stroke={accent} strokeWidth={1.6} />
        </pattern>
      </defs>
      <Fig.Guide from={[0, 220]} to={[800, 220]} dashed />
      <Fig.Guide from={[234, 0]} to={[234, 440]} dashed />
      <Fig.Guide from={[452, 22]} to={[452, 418]} />
      <circle cx={234} cy={220} r={178} stroke={fine} strokeDasharray="2 5" />
      <circle cx={234} cy={220} r={89} {...trace(sweep)} strokeWidth={1.5} />
      {stations.map(([x, y], i) => {
        const start = 0.2 + i * 0.078
        const draw = phase(progress, [start, start + 0.22])
        const angle = Math.PI + (i * Fig.turn) / 6
        const pen = Fig.polar([x, y], { angle: angle + Fig.turn * draw, radius })
        return (
          <g key={i}>
            <circle
              cx={x}
              cy={y}
              r={radius}
              transform={`rotate(${180 + i * 60} ${x} ${y})`}
              {...trace(draw)}
              opacity={0.88 - finish * 0.52}
            />
            <g opacity={Math.sin(draw * Math.PI)}>
              <Fig.Path d={`M${x},${y}L${pen.join(",")}`} tone="accent" />
              <Fig.Point at={pen} tone="accent" />
            </g>
            <Fig.Point at={[x, y]} radius={2.6} open />
          </g>
        )
      })}
      <g opacity={1 - phase(progress, [0.24, 0.31])}>
        <Fig.Path d={`M${center.join(",")}L${needle.join(",")}`} tone="accent" />
        <Fig.Point at={needle} tone="accent" />
      </g>
      <g transform="translate(234 220)">
        {stations.map((_, i) => (
          <g key={i} transform={`rotate(${60 * i})`}>
            <Fig.Path
              d={petal}
              tone="accent"
              strokeWidth={1.7}
              attrs={trace(phase(progress, [0.63 + i * 0.033, 0.82 + i * 0.033]))}
            />
            <Fig.Path d={petal} stroke="none" fill={`url(#${hatch})`} opacity={finish} />
          </g>
        ))}
      </g>
      <Fig.Point at={center} />
      <Fig.Text at={[616, 43]} tone="muted">
        A — A′
      </Fig.Text>
      <Fig.Guide from={[616, 66]} to={[616, 374]} dashed />
      <Fig.Path d="M536 220L616 81.436L696 220L616 358.564Z" stroke={fine} />
      <Fig.Path
        d="M496 187.266A160 160 0 0 0 736 187.266M496 252.734A160 160 0 0 1 736 252.734"
        opacity={0.46}
      />
      <Fig.Path
        d="M536 220A160 160 0 0 1 696 220A160 160 0 0 1 536 220Z"
        strokeWidth={1.6}
        fill={`url(#${hatch})`}
        attrs={{ "fill-opacity": finish }}
        tone="accent"
      />
      <Fig.Dimension from={[536, 220]} to={[696, 220]} offset={68} label="r" />
      <Fig.Text at={[558, 145]} attrs={{ "text-anchor": "end" }}>
        r
      </Fig.Text>
      <Fig.Text at={[616, 144]} attrs={halo}>
        60°
      </Fig.Text>
      <Fig.Path d="M596 116.077A40 40 0 0 0 636 116.077" tone="accent" />
      {(
        [
          [536, 220],
          [696, 220],
          [616, 81.436],
          [616, 358.564],
        ] as const
      ).map((at) => (
        <Fig.Point key={String(at)} at={at} />
      ))}
    </>
  )
}
