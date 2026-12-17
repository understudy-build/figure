import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { clamp } from "./parts"
import { Heading, Label, Note } from "./sheet"

type V = Fig.Point3
const size = 10
const reach = size - 2
const cell = 19
// A disc with a soft edge. The kernel below answers only where brightness changes.
const image = Array.from({ length: size }, (_, y) =>
  Array.from({ length: size }, (__, x) => {
    const distance = Math.hypot(x - 4.6, y - 4.4)
    return Math.round(9 * clamp(3.9 - distance)) / 9
  }),
)
const kernel = [
  [-1, -1, -1],
  [-1, 8, -1],
  [-1, -1, -1],
]
const output = Array.from({ length: reach }, (_, y) =>
  Array.from({ length: reach }, (__, x) =>
    kernel.reduce(
      (sum, row, j) => sum + row.reduce((part, k, i) => part + k * image[y + j]![x + i]!, 0),
      0,
    ),
  ),
)
const peak = Math.max(...output.flat().map(Math.abs))
const steps = reach * reach

const at = (x: number, y: number, count: number): Fig.Point => [
  (x - (count - 1) / 2) * cell,
  ((count - 1) / 2 - y) * cell,
]
const column = space.box([cell - 3, cell - 3, 1])
/** A bar of any height from one shared box. */
const bar = ([x, y]: Fig.Point, base: number, height: number): space.Solid => ({
  ...column,
  points: column.points.map(([a, b, c]): V => [a + x, b + y, base + c * height]),
})
const grid = (count: number, z: number): V[][] =>
  Array.from({ length: count + 1 }, (_, i) => (i - count / 2) * cell).flatMap((v): V[][] => {
    const edge = (count / 2) * cell
    return [
      [
        [v, -edge, z],
        [v, edge, z],
      ],
      [
        [-edge, v, z],
        [edge, v, z],
      ],
    ]
  })
const low = -88,
  high = 78
const inputs = image.flatMap((row, y) =>
  row.map((value, x) => ({ x, y, solid: bar(at(x, y, size), low, 3 + value * 34) })),
)

export function Convolution({ progress, turn }: { progress: number; turn: Turn }) {
  const index = Math.min(steps - 1, Math.floor(progress * steps * 1.06))
  const x = index % reach,
    y = Math.floor(index / reach)
  const camera = space.camera({
    origin: [330, 296],
    azimuth: -0.92 + 0.5 * progress + turn.azimuth,
    elevation: 0.5 + turn.elevation,
    zoom: 1.5,
  })
  const inside = (i: number, j: number) => i >= x && i < x + 3 && j >= y && j < y + 3
  const [cx, cy] = at(x + 1, y + 1, size)
  const window = 1.5 * cell
  const [ox, oy] = at(x, y, reach)
  const value = output[y]![x]!
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const
  const lens = corners.map(([i, j]): V => [cx + i * window, cy + j * window, low + 38])
  const target = corners.map(([i, j]): V => [ox + (i * cell) / 2, oy + (j * cell) / 2, high])
  const { mark } = space.view(
    camera,
    [
      { wires: grid(size, low), attrs: { opacity: 0.3 } },
      ...inputs.map(({ x: i, y: j, solid }): space.Part => ({
        solid,
        shade: true,
        pitch: 4.4,
        tone: inside(i, j) ? "accent" : "ink",
      })),
      { wires: [lens], tone: "accent" },
      {
        wires: lens.slice(1).map((point, i) => [point, target[i + 1]!]),
        tone: "accent",
        dashed: true,
      },
      { wires: [target], tone: "accent" },
      { wires: grid(reach, high), attrs: { opacity: 0.45 } },
      ...output.flatMap((row, j) =>
        row.flatMap((result, i): space.Part[] => {
          const order = j * reach + i
          const height = (Math.abs(result) / peak) * 46
          if (order > index || height < 0.5) return []
          return [
            {
              solid: bar(at(i, j, reach), result > 0 ? high : high - height, height),
              shade: true,
              pitch: 4.4,
              tone: order === index ? "accent" : "ink",
            },
          ]
        }),
      ),
    ],
    { light: [0.55, -0.6, 1] },
  )
  const px = 700,
    py = 104,
    box = 40
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>CONVOLUTION</Heading>
      <Note
        at={camera.project([-95, 95, low])}
        to={[150, 426]}
        title="Input"
        detail="10 × 10 brightness"
      />
      <Note
        at={camera.project([-76, 76, high])}
        to={[150, 120]}
        title="Output"
        detail="8 × 8, edges only"
      />
      <Heading at={[px, 74]}>WINDOW × KERNEL</Heading>
      {kernel.flatMap((row, j) =>
        row.map((k, i) => {
          const sample = image[y + j]![x + i]!
          return (
            <g key={`${i},${j}`} transform={`translate(${px + i * box} ${py + j * box})`}>
              <rect width={box} height={box} strokeWidth={0.6} opacity={0.6} />
              <rect
                width={box}
                height={box}
                fill="var(--accent)"
                stroke="none"
                fillOpacity={sample * 0.32}
              />
              <Label at={[box / 2, 15]} anchor="middle" size={10}>
                {sample.toFixed(2)}
              </Label>
              <Label at={[box / 2, 29]} anchor="middle" size={9} tone="muted">
                × {k < 0 ? `−${-k}` : k}
              </Label>
            </g>
          )
        }),
      )}
      <Fig.Arrow from={[px + 60, 232]} to={[px + 60, 262]} tone="accent" />
      <Label at={[px + 60, 280]} anchor="middle" size={17} tone="accent">
        {`${value < -0.005 ? "−" : ""}${Math.abs(value).toFixed(2)}`}
      </Label>
      <Heading at={[px, 326]}>SCAN</Heading>
      {output.flatMap((row, j) =>
        row.map((result, i) => {
          const order = j * reach + i
          return (
            <rect
              key={`${i},${j}`}
              x={px + i * 15}
              y={342 + j * 15}
              width={13}
              height={13}
              strokeWidth={0.5}
              stroke={order === index ? "var(--accent)" : "currentColor"}
              strokeOpacity={order === index ? 1 : 0.35}
              fill={result > 0 ? "var(--accent)" : "currentColor"}
              fillOpacity={order <= index ? (Math.abs(result) / peak) * 0.9 : 0}
            />
          )
        }),
      )}
      <Label at={[px + 132, 349]} size={9.5} tone="muted">
        {`row ${y + 1}`}
      </Label>
      <Label at={[px + 132, 363]} size={9.5} tone="muted">
        {`column ${x + 1}`}
      </Label>
    </>
  )
}
