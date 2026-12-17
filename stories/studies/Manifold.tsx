import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { clamp, lerp, ring, wave } from "./parts"
import { Heading, Note, Readout } from "./sheet"

type V = Fig.Point3

// A block 150 by 96 by 72 with its corners and rims rounded, drilled from four faces.
const corner = (x: number, y: number, quarter: number): Fig.Point[] =>
  ring(8, { steps: 32, at: [x, y] }).slice(quarter * 8, quarter * 8 + 9)
const block = space.extrude(
  [...corner(67, 40, 0), ...corner(-67, 40, 1), ...corner(-67, -40, 2), ...corner(67, -40, 3)],
  { depth: 72, rim: { round: 5 } },
)

/**
 * A drill with a counterbore 8 deep, modeled down z from the face it enters. It starts outside the
 * block so the counterbore opens cleanly, and ends in a 118° point.
 */
function drill({
  radius,
  depth,
  counterbore,
}: {
  radius: number
  depth: number
  counterbore: number
}) {
  return space.lathe(
    [
      [0, -4],
      [counterbore, -4],
      [counterbore, 8],
      [radius, 8],
      [radius, depth],
      [0, depth + radius / Math.tan((59 * Math.PI) / 180)],
    ],
    { steps: 40 },
  )
}
/** Lay a drill along a direction, entering at a point on a face. */
const aim = (tool: space.Solid, at: V, inward: V): space.Solid => {
  const across: V = Math.abs(inward[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]
  const side: V = [
    inward[1] * across[2] - inward[2] * across[1],
    inward[2] * across[0] - inward[0] * across[2],
    inward[0] * across[1] - inward[1] * across[0],
  ]
  return space.place(tool, { axes: [across, side, inward], at })
}

// Every passage axis lies in the plane y = -12, so one cut opens them all.
const lane = -12,
  gallery = 30
const ports = [
  {
    name: "P",
    at: [-75, lane, gallery],
    inward: [1, 0, 0],
    radius: 8,
    depth: 120,
    counterbore: 17,
  },
  { name: "A", at: [-30, lane, 72], inward: [0, 0, -1], radius: 6, depth: 50, counterbore: 14 },
  { name: "B", at: [22, lane, 72], inward: [0, 0, -1], radius: 6, depth: 50, counterbore: 14 },
  { name: "T", at: [45, -48, gallery], inward: [0, 1, 0], radius: 6, depth: 46, counterbore: 14 },
] as const
const mounts = [-58, 58].map((x): V => [x, 30, 72])
const manifold = [
  ...ports.map(({ at, inward, ...size }) => aim(drill(size), at, inward)),
  ...mounts.map((at) => aim(drill({ radius: 4.5, depth: 80, counterbore: 8 }), at, [0, 0, -1])),
].reduce(space.carve, block)

// Oil runs in at P, along the gallery and out through A, B and T.
const flow: V[][] = [
  [
    [-104, lane - 0.5, gallery],
    [45, lane - 0.5, gallery],
  ],
  [
    [-30, lane - 0.5, gallery],
    [-30, lane - 0.5, 100],
  ],
  [
    [22, lane - 0.5, gallery],
    [22, lane - 0.5, 100],
  ],
]

const where = (name: string) => ports.find((port) => port.name === name)!.at

export function Manifold({ progress, turn }: { progress: number; turn: Turn }) {
  const open = clamp(wave(progress) * 1.35)
  const offset = lerp(62, -lane, open)
  const plane: space.Plane = { normal: [0, -1, 0], offset }
  const camera = space.camera({
    origin: [470, 300],
    azimuth: -1.05 + 0.18 * Math.sin(progress * Fig.turn) + turn.azimuth,
    elevation: 0.5 + turn.elevation,
    zoom: 2.05,
  })
  const solid = space.cut(manifold, plane)
  const { mark, sees } = space.view(camera, [
    { solid, shade: true, pitch: 3.6, hidden: open < 1 },
    {
      wires: flow,
      tone: "accent",
      attrs: {
        opacity: open,
        style: `stroke-dasharray:9 7;stroke-dashoffset:${-progress * 260}`,
      },
    },
    {
      wires: [
        [
          [-96, -offset, -10],
          [96, -offset, -10],
          [96, -offset, 92],
          [-96, -offset, 92],
          [-96, -offset, -10],
        ],
      ],
      tone: "accent",
      dashed: true,
      attrs: { opacity: 1 - open * 0.6 },
    },
  ])
  const at = camera.project
  const meet: V = [-30, lane, gallery]
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>HYDRAULIC MANIFOLD, SECTIONED</Heading>
      <Note at={at(where("P"))} to={[236, 404]} title="P" detail="Ø16 gallery, counterbore Ø34" />
      <Note at={at(where("A"))} to={[300, 92]} title="A" detail="Ø12 down to the gallery" />
      <Note at={at(where("B"))} to={[640, 92]} title="B" detail="Ø12, drill point past it" />
      <Note
        at={at([45, -Math.min(offset, 48), gallery + 6])}
        to={[730, 452]}
        title="T"
        detail="Ø12 across the gallery end"
      />
      <Note at={at([75, 20, 70])} to={[730, 140]} title="Rim" detail="rounded R5 all round" />
      <Note
        at={at(meet)}
        to={[470, 470]}
        title="Crossing"
        detail="two drillings break into each other"
        tone="accent"
        opacity={sees(meet) ? open : 0}
      />
      <Readout
        at={[706, 260]}
        width={212}
        title="Cut"
        rows={[
          ["Plane", `y = ${(-offset).toFixed(1)} mm`, true],
          ["Ports", "4, two mounts"],
          ["Faces", `${solid.faces.length}`],
        ]}
      />
    </>
  )
}
