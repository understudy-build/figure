import * as Fig from "@understudy-build/figure/react"

import { accent, fine, paper, phase } from "./drawing"

const corners: Fig.Point[] = [
  [-86, -86],
  [86, -86],
  [86, 86],
  [-86, 86],
]
const rim = "M-94 -106H94L106 -94V94L94 106H-94L-106 94V-94Z"
const guideHoles = corners.map(([x, y]) => (
  <g key={x + "," + y}>
    <circle cx={x} cy={y} r={8} />
    <circle cx={x} cy={y} r={4} fill={paper} />
  </g>
))
const teeth = Array.from({ length: 24 }, (_, i) => (
  <path key={i} d="M-91 74v-17l17 -17v-6" transform={`translate(${i * 6} 0)`} />
))
const board = (
  <>
    <g stroke={fine} strokeWidth={0.8}>
      {teeth}
      <g transform="rotate(180)">{teeth}</g>
    </g>
    <rect x={-70} y={-51} width={140} height={102} rx={4} fill={paper} />
    <rect
      x={-60}
      y={-42}
      width={120}
      height={84}
      fill={accent}
      fillOpacity={0.18}
      stroke={accent}
    />
    {Array.from({ length: 11 }, (_, i) => (
      <path
        key={i}
        d={`M${-50 + i * 10} -42v84M-60 ${-35 + i * 7}h120`}
        stroke={accent}
        opacity={0.68}
      />
    ))}
  </>
)
const filter = (
  <>
    <rect x={-76} y={-76} width={152} height={152} rx={8} />
    {Array.from({ length: 35 }, (_, n) => (
      <path key={n} d={`M${4 * n - 68} -68v136`} stroke={fine} />
    ))}
  </>
)
const cover = (
  <>
    {[86, 80, 74, 67].map((r) => (
      <circle key={r} r={r} />
    ))}
    <Fig.Scale
      kind="radial"
      center={[0, 0]}
      steps={120}
      major={10}
      radius={81}
      majorLength={11}
      minorLength={4}
    />
    <circle r={62} fill={accent} fillOpacity={0.08} stroke={accent} />
    <path d="M-46 -14L-14 -46M-47 -4L-4 -47" stroke={accent} />
  </>
)

function iris(open: number) {
  const inner = 18 + 31 * open
  const corner = Fig.polar([0, 0], { radius: inner, angle: Fig.turn / 9 })
  return (
    <g transform={`rotate(${open * 34})`}>
      <circle r={81} />
      <circle r={75} fill={accent} fillOpacity={0.12} />
      <circle r={inner} fill={paper} stroke="none" />
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 40})`}>
          <path
            d={`M75 0Q${inner + 12} -36 ${inner} 0L${corner.join(",")}`}
            stroke={accent}
            strokeWidth={1.7}
          />
          <circle cx={69} cy={0} r={2} fill="currentColor" />
        </g>
      ))}
    </g>
  )
}

export function Exploded({ progress }: { progress: number }) {
  const spread = phase(progress, [0.04, 0.68])
  const open = phase(progress, [0.58, 0.94])
  const center = 270
  const project = Fig.projection({ origin: [center, 220], x: [1, 0.35], y: [-1, 0.35], z: [0, -1] })
  const parts = [
    { name: "Sensor", face: board },
    { name: "Filter", face: filter },
    { name: "Iris", face: iris(open) },
    { name: "Cover", face: cover },
  ]
  return (
    <>
      <Fig.Guide from={[center, 0]} to={[center, 440]} dashed />
      {corners.map(([x, y]) => (
        <Fig.Guide
          key={x + "," + y}
          from={project([x, y, -170])}
          to={project([x, y, 170])}
          dashed
        />
      ))}
      {parts.map(({ name, face }, i) => {
        const z = (i - (parts.length - 1) / 2) * (12 + 62 * spread)
        const y = 220 - z
        const row = 340 - i * 80
        const start = project([100, -100, z])
        return (
          <g key={name}>
            <g transform={`translate(${center} ${y})`}>
              <path d="M-200 4.2L-12 70H12L200 4.2V12L12 78H-12L-200 12Z" fill={paper} />
              <path d="M-200 8L-12 74H12L200 8" stroke={fine} />
              <g transform="matrix(1 .35 -1 .35 0 0)">
                <path d={rim} fill={paper} strokeWidth={1.45} />
                <rect x={-99} y={-99} width={198} height={198} rx={7} stroke={fine} />
                {guideHoles}
                {face}
              </g>
            </g>
            <Fig.Path d={`M${start.join(",")}H494L556 ${row}H591`} />
            <Fig.Point at={start} radius={2.8} />
            <Fig.Text at={[616, row]} tone="muted">
              0{parts.length - i}
            </Fig.Text>
            <Fig.Text
              at={[647, row]}
              attrs={{ "text-anchor": "start", "font-size": 17 }}
              tone={name === "Iris" ? "accent" : "ink"}
            >
              {name}
            </Fig.Text>
          </g>
        )
      })}
    </>
  )
}
