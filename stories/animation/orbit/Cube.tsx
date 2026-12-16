import * as Fig from "@understudy-build/figure/react"

import { accent, fine, line, paper } from "../drawing"
import { axes, basis, type Constraint, type Pose } from "./pose"

const fasteners = [-1, 1].flatMap((x) =>
  [-1, 1].map((y) => (
    <g key={x + "," + y} transform={`translate(${x * 76} ${y * 76})`}>
      <circle r={4.5} />
      <path d="M-2 2L2 -2" />
    </g>
  )),
)

const dial = (
  <>
    {[74, 70, 53, 43, 35, 10].map((r) => (
      <circle key={r} r={r} />
    ))}
    <Fig.Scale
      kind="radial"
      center={[0, 0]}
      radius={56}
      steps={100}
      major={5}
      majorLength={11}
      minorLength={5}
    />
    {Array.from({ length: 10 }, (_, i) => (
      <circle key={i} cx={48} r={1.5} fill="currentColor" transform={`rotate(${i * 36})`} />
    ))}
    <circle r={32} fill={accent} stroke="none" />
    <path
      d="M0 -26V-8M-5 -19L0 -26L5 -19"
      transform="rotate(36)"
      stroke={paper}
      strokeWidth={2.2}
    />
    <circle r={4} fill={paper} stroke="none" />
    <path d="M0 -80v13" stroke={accent} strokeWidth={3} />
  </>
)
const vent = (
  <>
    {Array.from({ length: 13 }, (_, i) => (
      <rect
        key={i}
        x={-60}
        y={-62 + i * 8}
        rx={1.6}
        width={120}
        height={3.2}
        fill="currentColor"
        stroke="none"
      />
    ))}
    <path d="M-61 47H61" />
    <Fig.Text at={[-60, 63]} attrs={{ "text-anchor": "start", "font-size": 10 }}>
      FIG. 015
    </Fig.Text>
    {[0, 1, 2].map((n) => (
      <Fig.Point key={n} at={[32 + 12 * n, 62]} tone={n === 2 ? "accent" : "ink"} />
    ))}
  </>
)
const target = (
  <>
    <Fig.Guide from={[-78, 0]} to={[78, 0]} dashed />
    <Fig.Guide from={[0, -78]} to={[0, 78]} dashed />
    <circle r={59} />
    <circle r={54} />
    <circle r={18} />
    {Array.from({ length: 8 }, (_, i) => (
      <g key={i} transform={`rotate(${45 * i})`}>
        <circle cx={38} r={6} />
        <circle cx={38} r={3.5} fill="currentColor" />
      </g>
    ))}
    <Fig.Point at={[0, 0]} radius={9} tone="accent" />
  </>
)
const matrix = (
  <>
    {Array.from({ length: 11 }, (_, i) => (
      <g key={i}>
        {Array.from({ length: 11 }, (_row, j) => (
          <circle
            key={j}
            cx={12 * i - 60}
            cy={12 * j - 60}
            r={3.2}
            fill={i === j || i + j === 10 ? accent : "currentColor"}
            stroke="none"
          />
        ))}
      </g>
    ))}
  </>
)
const meter = (
  <>
    <rect x={-66} y={-61} width={132} height={90} rx={5} />
    <Fig.Scale kind="linear" from={[-56, -49]} steps={24} length={112} major={4} />
    <Fig.Arrow from={[0, 17]} to={[31, -31]} tone="accent" strokeWidth={2} />
    <Fig.Point at={[0, 17]} radius={5} />
    <Fig.Text at={[0, 51]} attrs={{ "font-size": 12 }}>
      0 — 100
    </Fig.Text>
  </>
)
const coil = (
  <>
    {Array.from({ length: 14 }, (_, i) => (
      <rect
        key={i}
        x={-52}
        y={-52}
        width={104}
        height={104}
        transform={`rotate(${i * 6}) scale(${1 - i * 0.058})`}
        stroke={i < 9 ? "currentColor" : accent}
      />
    ))}
  </>
)

// Local right, down and face artwork for each side of the solid.
const panels = [
  { normal: "Z", right: "X", down: "Y", sign: -1, front: dial, back: matrix },
  { normal: "X", right: "Z", down: "Y", sign: -1, front: vent, back: meter },
  { normal: "Y", right: "X", down: "Z", sign: 1, front: target, back: coil },
] as const

const signs = [-1, 1]
const edge = 104,
  inset = 89
// A bevel joins two inset panels. Three bevels meet at a triangular corner.
const bevels = axes.flatMap((axis) => {
  function corner(w: number, [u, v]: Fig.Point): Fig.Point3 {
    if (axis === "X") return [w, u, v]
    if (axis === "Y") return [v, w, u]
    return [u, v, w]
  }
  return signs.flatMap((a) =>
    signs.map((b) => {
      const first: Fig.Point = [a * edge, b * inset]
      const second: Fig.Point = [a * inset, b * edge]
      return {
        normal: corner(0, [a, b]),
        points: [
          corner(inset, first),
          corner(-inset, first),
          corner(-inset, second),
          corner(inset, second),
        ],
      }
    }),
  )
})
const caps = signs.flatMap((a) =>
  signs.flatMap((b) =>
    signs.map((c) => ({
      normal: [a, b, c] as const,
      points: [
        [a * edge, b * inset, c * inset],
        [a * inset, b * edge, c * inset],
        [a * inset, b * inset, c * edge],
      ] as const,
    })),
  ),
)
const facets = [...bevels, ...caps]

const screen = ([x, y]: Fig.Point3): Fig.Point => [x, y]

export function Cube({ rotation }: Pick<Pose, "rotation">) {
  const directions = basis(rotation)
  const { X, Y, Z } = directions
  const project = Fig.projection({ x: screen(X), y: screen(Y), z: screen(Z) })
  return (
    <>
      {facets.map(({ normal, points }, i) => {
        const depth = normal[0] * X[2] + normal[1] * Y[2] + normal[2] * Z[2]
        if (depth <= 0) return null
        return <path key={i} d={line(points.map(project)) + "Z"} fill={paper} />
      })}
      {panels.map(({ normal, right, down, sign, front, back }) => {
        const n = directions[normal]
        if (Math.abs(n[2]) < 0.00001) return null
        const side = Math.sign(n[2])
        const u = directions[right],
          v = directions[down]
        const orientation = normal === "X" ? -side : side
        const transform = [
          u[0] * orientation,
          u[1] * orientation,
          v[0] * sign,
          v[1] * sign,
          edge * n[0] * side,
          edge * n[1] * side,
        ]
        const shade = 0.11 + 0.1 * side * (n[1] + 0.5 * n[0])
        return (
          <g key={normal} transform={`matrix(${transform.join(" ")})`}>
            <rect x={-inset} y={-inset} width={2 * inset} height={2 * inset} fill={paper} />
            <rect
              x={-inset}
              y={-inset}
              width={2 * inset}
              height={2 * inset}
              fill="currentColor"
              fillOpacity={Math.max(0, shade)}
            />
            <rect x={-84} y={-84} width={168} height={168} rx={7} strokeWidth={0.75} />
            {fasteners}
            {side > 0 ? front : back}
          </g>
        )
      })}
    </>
  )
}

export function Triad({ pose, axis }: { pose: Pose; axis: Constraint }) {
  const directions = basis(pose.rotation)
  return (
    <g transform={pose.center[0] < 310 ? "translate(718 82)" : "translate(82 82)"}>
      <circle r={60} fill={paper} stroke="none" />
      <circle r={44} stroke={fine} strokeDasharray="1 5" />
      {axes.map((key) => {
        const [x, y] = directions[key]
        const labelRadius = 38 + 17 / Math.max(0.001, Math.hypot(x, y))
        const tone = key === axis ? "accent" : "ink"
        return (
          <g key={key}>
            <Fig.Path
              d={line([
                [0, 0],
                [x * 38, y * 38],
              ])}
              tone={tone}
              strokeWidth={1.5}
            />
            <Fig.Point at={[x * 38, y * 38]} tone={tone} radius={2.6} />
            <Fig.Text at={[x * labelRadius, y * labelRadius]} tone={tone}>
              {key}
            </Fig.Text>
          </g>
        )
      })}
      <Fig.Point at={[0, 0]} open />
    </g>
  )
}
