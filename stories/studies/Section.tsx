import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, lerp, ring, wave } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const steps = 56
// Turned around the pipe. The pocket holds the ball and two seats.
const body = space.place(
  space.lathe(
    [
      [26, -120],
      [62, -120],
      [62, -106],
      [38, -104],
      [40, -70],
      [58, -46],
      [58, 46],
      [40, 70],
      [38, 104],
      [62, 106],
      [62, 120],
      [26, 120],
      [26, 44],
      [47, 40],
      [47, -40],
      [26, -44],
    ],
    { ring: true, steps, crease: 0.2 },
  ),
  { rotate: { y: Fig.turn / 4 } },
)
const bonnet = space.lathe(
  [
    [10, 42],
    [24, 42],
    [24, 78],
    [34, 80],
    [34, 90],
    [10, 90],
  ],
  { ring: true, steps: 40 },
)
const stem = space.lathe(
  [
    [0, 36],
    [8, 36],
    [8, 108],
    [0, 108],
  ],
  { steps: 28 },
)
const radius = 43,
  bore = 25
const limb = Math.asin(bore / radius)
const ball = space.lathe(
  Array.from({ length: 21 }, (_, i): Fig.Point => {
    const angle = lerp(limb, Math.PI - limb, i / 20)
    return [radius * Math.sin(angle), -radius * Math.cos(angle)]
  }),
  { ring: true, steps },
)
const handle = space.extrude(
  [
    [-13, -11],
    [13, -11],
    [112, -7],
    [116, 0],
    [112, 7],
    [13, 11],
    [-13, 11],
  ],
  { depth: 6, holes: [ring(7, { steps: 20 })] },
)
const collar = space.seam(body, bonnet)

// The elevation shows material, so only its sections keep their hatching.
const flat = (part: space.Part): space.Part =>
  "solid" in part ? Object.assign({}, part, { shade: false }) : part

export function Section({ progress, turn }: { progress: number; turn: Turn }) {
  const sweep = lerp(66, 0.4, Math.min(1, wave(progress) * 1.25))
  const open = 90 * degrees * (1 - Math.max(0, Math.min(1, (wave(progress) - 0.72) * 4.2)))
  const plane: space.Plane = { normal: [0, -1, 0], offset: sweep }
  const slice = (solid: space.Solid) => space.cut(solid, plane)
  const parts: space.Part[] = [
    { solid: slice(body), shade: true, pitch: 4.5 },
    { solid: slice(bonnet), shade: true, pitch: 4.5 },
    {
      solid: slice(space.place(ball, { rotate: { y: Fig.turn / 4, z: open } })),
      shade: true,
      pitch: 4.5,
      tone: "accent",
    },
    { solid: stem },
    {
      solid: space.place(handle, { rotate: { z: open }, at: [0, 0, 96] }),
      shade: true,
      pitch: 4.5,
    },
    { wires: collar.filter((wire) => wire.every(([, y]) => -y < sweep)) },
  ]
  const camera = space.camera({
    origin: [300, 300],
    azimuth: -1.02 + turn.azimuth,
    elevation: 0.46 + turn.elevation,
    zoom: 1.55,
  })
  // The bore leaves the port as a narrowing ellipse. Add up what still overlaps.
  const shut = 90 * degrees - open
  const seat = Math.sqrt(radius ** 2 - bore ** 2)
  const port = Array.from({ length: 80 }, (_, i) => {
    const half = Math.sqrt(1 - ((i + 0.5) / 40 - 1) ** 2)
    const shift = (seat / bore) * Math.sin(shut)
    const right = Math.min(half, shift + half * Math.cos(shut))
    return Math.max(0, right - Math.max(-half, shift - half * Math.cos(shut))) / 40
  }).reduce((sum, width) => sum + width, 0)
  const front = space.camera({
    origin: [752, 250],
    azimuth: -Fig.turn / 4,
    elevation: 0,
    zoom: 0.98,
  })
  const { mark } = space.view(camera, [
    ...parts,
    {
      wires: [
        [
          [-140, -sweep, -78],
          [140, -sweep, -78],
          [140, -sweep, 132],
          [-140, -sweep, 132],
          [-140, -sweep, -78],
        ],
      ],
      tone: "accent",
      dashed: true,
    },
  ])
  const at = camera.project
  return (
    <>
      <Fig.Mark of={mark} />
      <Fig.Guide from={[560, 60]} to={[560, 480]} />
      <Fig.Mark of={space.view(front, parts.map(flat)).mark} />
      <Fig.Guide from={[606, 250]} to={[898, 250]} dashed />
      <Fig.Guide from={[752, 96]} to={[752, 336]} dashed />
      <Fig.Dimension
        from={front.project([-120, 0, -62])}
        to={front.project([120, 0, -62])}
        offset={34}
        label="240"
        strokeWidth={0.7}
        attrs={{ "font-size": 10 }}
      />
      <Label at={at([140, -sweep, 132])} tone="accent">
        {" A"}
      </Label>
      <Note at={at([0, 0, 108])} to={[412, 62]} title="Stem" detail="quarter turn" />
      <Note
        at={at([-113, -Math.min(sweep, 40), 46])}
        to={[112, 404]}
        title="Body"
        detail="cast, 26 bore"
      />
      <Heading at={[42, 42]}>BALL VALVE</Heading>
      <Heading at={[606, 70]}>SECTION A–A</Heading>
      <Readout
        at={[606, 400]}
        width={292}
        title="Cut"
        rows={[
          ["Plane offset", `${sweep.toFixed(1)} mm`, true],
          ["Ball angle", `${(open / degrees).toFixed(0)}°`, true],
          ["Open port", `${Math.round((100 * port) / Math.PI)} %`],
        ]}
      />
    </>
  )
}
