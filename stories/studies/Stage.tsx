import * as fig from "@understudy-build/figure"
import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import { line } from "../animation/drawing"
import type { Turn } from "../animation/player"
import { degrees, lerp, wave } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

type V = Fig.Point3
const plus = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

// A window lying on the stage, 220 by 138 units.
const w = 110,
  l = 69,
  top = 5
const slab = space.extrude(
  fig.curve(
    [
      [w, l],
      [-w, l],
      [-w, -l],
      [w, -l],
    ],
    { fillet: 7 },
  ),
  { depth: top },
)
// The window's chrome, lines of text in two panes, and a chart, drawn on top of the slab.
const writing = [
  [46, 0],
  [62, 6],
  [34, 6],
  [0, 0],
  [58, 0],
  [40, 6],
  [66, 12],
  [28, 6],
  [0, 0],
  [52, 0],
  [60, 6],
  [22, 6],
  [44, 0],
]
  .flatMap(([length, indent], i) => (length ? [`M${indent! - 58} ${i * 8 - 44}h${length}`] : []))
  .join("")
const sidebar = [24, 30, 18, 27, 21, 30, 15].map((length, i) => `M-102 ${i * 11 - 40}h${length}`)
const samples = Array.from({ length: 40 }, (_, i): Fig.Point => {
  const t = i / 39
  return [34 + t * 66, 34 - 22 * Math.sin(t * 9) * Math.exp(-2.4 * t) - 14 * t]
})
const window = space.surface(
  [
    fig.group(
      [
        fig.path(`M${-w} -54H${w}M-70 -54V${l}M24 -54V${l}`),
        ...[0, 1, 2].map((i) =>
          fig.point([i * 8 - 102, -61.5], { radius: 2, open: true, attrs: { fill: "none" } }),
        ),
      ],
      { opacity: 0.6 },
    ),
    fig.path(writing + sidebar.join(""), { opacity: 0.8 }),
    fig.group([fig.path(line(samples)), fig.path("M34 -42h30v38h-30zM70 -42h30v38h-30z")], {
      tone: "accent",
    }),
  ],
  {
    at: [0, 0, top],
    attrs: { "stroke-width": 0.9 },
  },
)
const floor = Array.from({ length: 33 }, (_, i) => (i - 16) * 24).flatMap((v): V[][] => [
  [
    [v, -384, 0],
    [v, 384, 0],
  ],
  [
    [-384, v, 0],
    [384, v, 0],
  ],
])

const view = { x: 694, y: 92, width: 224, height: 126 }
const field = 34 * degrees
const aperture = 2.8
const seconds = 12

/** Where the film camera is, and what it holds in focus, at a moment of the shot. */
function shot(t: number) {
  const k = wave(t)
  return {
    target: [lerp(-34, 52, k), lerp(16, -20, k), top] as V,
    azimuth: lerp(-2.35, -0.95, k),
    elevation: lerp(0.92, 0.42, k),
    distance: lerp(212, 128, Math.sin(t * Math.PI) ** 2),
  }
}

export function Stage({ progress, turn }: { progress: number; turn: Turn }) {
  const pose = shot(progress)
  const film = space.camera({
    ...pose,
    origin: [view.x + view.width / 2, view.y + view.height / 2],
    zoom: view.width / 2 / Math.tan(field / 2) / pose.distance,
  })
  const eye = plus(pose.target, film.out, pose.distance)
  const tall = (Math.tan(field / 2) * view.height) / view.width
  const ray = (x: number, y: number): V =>
    plus(
      plus([-film.out[0], -film.out[1], -film.out[2]], film.right, x * Math.tan(field / 2)),
      film.up,
      y * tall,
    )
  const landing = (x: number, y: number): V => {
    const way = ray(x, y)
    return plus(eye, way, way[2] < -0.05 ? (top - eye[2]) / way[2] : 900)
  }
  const square = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const
  const frame = square.map(([x, y]) => landing(x, y))
  const gate = square.map(([x, y]) => plus(eye, ray(x, y), 34))
  // A thin lens on a full-frame sensor. Model units stand in for millimeters.
  const focal = 18 / Math.tan(field / 2)
  const hyperfocal = (focal * focal) / (aperture * 0.03) / 100
  const near = (pose.distance * hyperfocal) / (hyperfocal + pose.distance)
  const far = (pose.distance * hyperfocal) / Math.max(1, hyperfocal - pose.distance)
  const path = Array.from({ length: 61 }, (_, i): V => {
    const at = shot(i / 120)
    return plus(at.target, space.camera(at).out, at.distance)
  })
  const camera = space.camera({
    origin: [330, 268],
    target: [0, 0, 30],
    azimuth: -1.95 + turn.azimuth,
    elevation: 0.5 + turn.elevation,
    distance: 620,
    zoom: 1.5,
  })
  const at = camera.project
  const body = space.place(space.box([20, 14, 26]), {
    axes: [film.right, film.up, film.out],
    at: eye,
  })
  const { mark } = space.view(
    camera,
    [
      { solid: slab, shade: "cast", pitch: 3.4 },
      window,
      { wires: floor, attrs: { opacity: 0.14 } },
      { solid: body, tone: "accent", shade: true, pitch: 3 },
      { wires: [gate, ...gate.slice(1).map((point) => [eye, point])], tone: "accent" },
      {
        wires: frame.slice(1).map((point) => [eye, point]),
        tone: "accent",
        attrs: { opacity: 0.4 },
      },
      { wires: [frame], tone: "accent", dashed: true },
      { wires: [path], dashed: true },
      { wires: [[eye, pose.target]], dashed: true, attrs: { opacity: 0.6 } },
      // The pool on the window, and the lamp above it.
      ...[top, 150].map((height) =>
        space.surface(
          (height === top ? [96, 52] : [16, 10]).map((radius) =>
            fig.point([8, 0], { radius, open: true, attrs: { fill: "none" } }),
          ),
          {
            at: [0, 0, height],
            attrs: { opacity: 0.8, "stroke-width": 0.9, "stroke-dasharray": "3 5" },
          },
        ),
      ),
      {
        wires: [
          [
            [8, 0, 150],
            [8, 0, top],
          ],
        ],
        dashed: true,
        attrs: { opacity: 0.8 },
      },
    ],
    { light: [0.1, 0.1, 1] },
  )
  const through = space.view(film, [
    { solid: slab },
    window,
    { wires: floor, attrs: { opacity: 0.2 } },
  ])
  const lane = { x: 112, width: 538 }
  const x = (t: number) => lane.x + t * lane.width
  const track = (value: (at: ReturnType<typeof shot>) => number, y: number) => {
    const values = Array.from({ length: 81 }, (_, i) => value(shot(i / 80)))
    const low = Math.min(...values),
      high = Math.max(...values)
    return line(
      values.map((each, i): Fig.Point => [x(i / 80), y + 8 - ((each - low) / (high - low)) * 16]),
    )
  }
  return (
    <>
      <defs>
        <clipPath id="viewfinder">
          <rect {...view} />
        </clipPath>
        <clipPath id="stage">
          <rect x={30} y={60} width={634} height={354} />
        </clipPath>
      </defs>
      <g clipPath="url(#stage)">
        <Fig.Mark of={mark} />
      </g>
      <Heading at={[42, 42]}>THE STAGE</Heading>
      <Note
        at={at(eye)}
        to={[192, 78]}
        title="Film camera"
        detail={`${focal.toFixed(0)} mm, ${pose.distance.toFixed(0)} out`}
        tone="accent"
      />
      <Note
        at={at([24, 0, 150])}
        to={[500, 86]}
        title="Key light"
        detail="soft pool, falls to the edge"
      />
      <Note at={at([w, -40, top])} to={[134, 396]} title="Window" detail="220 × 138" />
      <Fig.Guide from={[30, 426]} to={[664, 426]} />
      <Fig.Guide from={[676, 60]} to={[676, 516]} />

      <Heading at={[view.x, 74]}>VIEWFINDER</Heading>
      <g clipPath="url(#viewfinder)">
        <Fig.Mark of={through.mark} />
      </g>
      <rect {...view} stroke="var(--accent)" />
      <Fig.Path d={`M${view.x + 106} ${view.y + 63}h12m-6 -6v12`} tone="accent" strokeWidth={0.8} />
      <Readout
        at={[view.x, 250]}
        width={view.width}
        title="Lens"
        rows={[
          ["Focal length", `${focal.toFixed(1)} mm`],
          ["Field of view", `${(field / degrees).toFixed(1)}°`],
          ["Distance", pose.distance.toFixed(1), true],
          ["Elevation", `${(pose.elevation / degrees).toFixed(1)}°`, true],
          ["Azimuth", `${(pose.azimuth / degrees).toFixed(1)}°`, true],
        ]}
      />
      <Readout
        at={[view.x, 378]}
        width={view.width}
        title="Depth of field"
        rows={[
          ["Aperture", `f/${aperture}`],
          ["Near limit", near.toFixed(1), true],
          ["Far limit", far.toFixed(1), true],
          ["In focus", (far - near).toFixed(1), true],
        ]}
      />

      <Fig.Scale
        kind="linear"
        from={[lane.x, 440]}
        length={lane.width}
        steps={seconds * 4}
        major={4}
        majorLength={7}
        minorLength={3}
        opacity={0.7}
      />
      {(
        [
          ["DOLLY", track((s) => s.distance, 468), 468],
          ["TILT", track((s) => s.elevation, 490), 490],
          ["PAN", track((s) => s.azimuth, 512), 512],
        ] as const
      ).map(([name, d, y]) => (
        <g key={name}>
          <Heading at={[42, y]}>{name}</Heading>
          <Fig.Path d={d} strokeWidth={0.9} opacity={0.85} />
        </g>
      ))}
      <Fig.Guide from={[x(progress), 436]} to={[x(progress), 522]} tone="accent" opacity={1} />
      <Fig.Point at={[x(progress), 436]} tone="accent" />
      <Label at={[x(progress), 426]} anchor="middle" size={9.5} tone="accent">
        {(progress * seconds).toFixed(2)}s
      </Label>
    </>
  )
}
