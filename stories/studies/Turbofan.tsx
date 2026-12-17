import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, lerp } from "./parts"
import { Heading, Label, Note } from "./sheet"

type V = Fig.Point3
// Profiles are [radius, station], turned about z and then laid along x.
const along = { rotate: { y: Fig.turn / 4 } } as const
const wedge: readonly space.Plane[] = [
  { normal: [0, -1, 0], offset: 0.2 },
  { normal: [0, 0, 1], offset: 0.2 },
]
/** Cut every corner of a closed profile, which turns a rough outline into a faired one. */
const fair = (profile: Fig.Point[]) =>
  profile.flatMap((b, i): Fig.Point[] => {
    const a = profile.at(i - 1)!
    return [
      [lerp(a[0], b[0], 0.22), lerp(a[1], b[1], 0.22)],
      [lerp(a[0], b[0], 0.78), lerp(a[1], b[1], 0.78)],
    ]
  })
const shell = (profile: Fig.Point[], steps = 32) =>
  space.cut(
    space.place(space.lathe(fair(profile), { ring: true, steps, crease: 0.45 }), along),
    wedge,
  )

const nacelle = shell(
  [
    [96, -150],
    [102, -158],
    [110, -156],
    [118, -140],
    [124, -100],
    [122, -20],
    [108, 60],
    [101, 78],
    [98, 60],
    [100, -20],
    [101, -96],
    [97, -130],
  ],
  40,
)
const cowl = shell([
  [47, -78],
  [60, -60],
  [64, -10],
  [62, 60],
  [46, 128],
  [42, 128],
  [52, 60],
  [50, 0],
  [43, -58],
])
const spinner = space.place(
  space.lathe(
    [
      [0, -146],
      [10, -140],
      [19, -128],
      [26, -112],
      [27, -92],
      [0, -92],
    ],
    { steps: 36 },
  ),
  along,
)
const shaft = space.place(
  space.lathe(
    [
      [0, -92],
      [8, -92],
      [8, 92],
      [0, 92],
    ],
    { steps: 24 },
  ),
  along,
)
const plug = space.place(
  space.lathe(
    [
      [0, 96],
      [26, 96],
      [27, 108],
      [20, 136],
      [10, 160],
      [0, 172],
    ],
    { steps: 36 },
  ),
  along,
)

/** One row of twisted, cambered blades, each lofted through ribs from hub to tip. */
function row({
  blades,
  hub,
  tip,
  station,
  chord,
  twist,
  spans = 2,
}: {
  blades: number
  hub: number
  tip: number
  station: number
  chord: number
  twist: readonly [number, number]
  spans?: number
}) {
  const ribs = Array.from({ length: spans + 1 }, (_, k): V[] => {
    const r = lerp(hub, tip, k / spans)
    const lean = lerp(twist[0], twist[1], k / spans)
    const half = (chord / 2) * lerp(0.8, 1.1, k / spans)
    return [-1, -0.5, 0, 0.5, 1].map((side): V => {
      const camber = half * 0.12 * (1 - side * side)
      const around = (side * half * Math.sin(lean) + camber * Math.cos(lean)) / r
      return [
        station + side * half * Math.cos(lean) - camber * Math.sin(lean),
        r * Math.cos(around),
        r * Math.sin(around),
      ]
    })
  })
  const blade = space.loft(ribs, { open: true })
  return Array.from({ length: blades }, (_, b) =>
    space.place(blade, { rotate: { x: (b / blades) * Fig.turn } }),
  )
}
const disc = (radius: number, from: number, to: number) =>
  space.place(
    space.lathe(
      [
        [8, from],
        [radius, from],
        [radius, to],
        [8, to],
      ],
      { ring: true, steps: 24 },
    ),
    along,
  )
const fan = row({
  blades: 18,
  hub: 26,
  tip: 99,
  station: -102,
  chord: 26,
  twist: [0.35, 1.05],
  spans: 4,
})
const spool = [-44, -28, -13, 1].map((station, i) => ({
  blades: row({
    blades: 22,
    hub: 26 + i * 3,
    tip: 45 + i * 1.5,
    station,
    chord: 9,
    twist: [0.5, 0.8],
  }),
  disc: disc(26 + i * 3, station - 4, station + 4),
}))
const turbine = [66, 82].map((station, i) => ({
  blades: row({
    blades: 20,
    hub: 28 - i,
    tip: 50 - i * 2,
    station,
    chord: 10,
    twist: [-0.4, -0.8],
  }),
  disc: disc(28 - i, station - 4, station + 4),
}))
const burners = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Fig.turn + 0.2
  return space.place(
    space.lathe(
      [
        [0, -19],
        [5, -17],
        [6.4, -10],
        [6.4, 12],
        [4, 19],
        [0, 19],
      ],
      { steps: 10 },
    ),
    { ...along, at: [33, 42 * Math.cos(angle), 42 * Math.sin(angle)] },
  )
})

// Streamlines hold the share of duct area they entered with.
const stream = (angle: number, radii: readonly Fig.Point[]): V[] =>
  Array.from({ length: 40 }, (_, i) => {
    const t = (i / 39) * (radii.length - 1)
    const k = Math.min(radii.length - 2, Math.floor(t))
    const s = t - k
    const smooth = s * s * (3 - 2 * s)
    const x = lerp(radii[k]![0], radii[k + 1]![0], s)
    const r = lerp(radii[k]![1], radii[k + 1]![1], smooth)
    return [x, r * Math.cos(angle), r * Math.sin(angle)]
  })
const sky = [2.2, 2.5, 2.8, 3.08]
const bypass = sky.map((angle) =>
  stream(angle, [
    [-250, 92],
    [-150, 80],
    [-80, 82],
    [40, 84],
    [100, 80],
    [240, 84],
  ]),
)
const core = [2.35, 2.95].map((angle) =>
  stream(angle, [
    [-250, 48],
    [-150, 44],
    [-80, 36],
    [0, 41],
    [60, 41],
    [120, 34],
    [240, 30],
  ]),
)

const stations = [
  ["Fan", -102],
  ["Compressor", -22],
  ["Combustor", 33],
  ["Turbine", 74],
  ["Nozzle", 128],
] as const
// A ruler in the model's own space, so it turns with the engine.
const ruler: V[][] = [
  [
    [-160, 0, -152],
    [180, 0, -152],
  ],
  ...stations.map(([, x]): V[] => [
    [x, 0, -152],
    [x, 0, -144],
  ]),
]
const spin = (
  blades: readonly space.Solid[],
  angle: number,
  style: Omit<space.Body, "solid"> = {},
) =>
  blades.map((solid): space.Part => ({
    ...style,
    solid: space.place(solid, { rotate: { x: angle } }),
  }))

export function Turbofan({ progress, turn }: { progress: number; turn: Turn }) {
  const low = progress * (Fig.turn / 18) * 8
  const high = -progress * (Fig.turn / 22) * 26
  const camera = space.camera({
    origin: [452, 262],
    azimuth: -Fig.turn / 4 - 0.5 + turn.azimuth,
    elevation: 0.52 + turn.elevation,
    zoom: 1.56,
  })
  const { mark } = space.view(
    camera,
    [
      { solid: nacelle, shade: true, pitch: 5 },
      { solid: cowl, shade: true, pitch: 4.4 },
      ...spin(fan, low, { tone: "accent" }),
      { solid: spinner, shade: true, pitch: 4 },
      { solid: shaft, shade: true, pitch: 4 },
      ...spool.flatMap(({ blades, disc: hub }) =>
        spin(blades, high).concat({ solid: hub, shade: true, pitch: 4 }),
      ),
      ...burners.map((solid): space.Part => ({ solid })),
      ...turbine.flatMap(({ blades, disc: hub }, i) =>
        spin(blades, i ? low : high, i ? { tone: "accent" } : {}).concat({
          solid: hub,
          shade: true,
          pitch: 4,
        }),
      ),
      { solid: plug, shade: true, pitch: 4 },
      {
        wires: [
          [
            [-240, 0, 0],
            [240, 0, 0],
          ],
        ],
        dashed: true,
        attrs: { opacity: 0.5 },
      },
      { wires: ruler, attrs: { opacity: 0.7 } },
      ...[
        { wires: bypass, speed: 5 },
        { wires: core, speed: 9 },
      ].map(({ wires, speed }, i): space.Part => ({
        wires,
        tone: i ? "accent" : "muted",
        attrs: { style: `stroke-dasharray:14 10;stroke-dashoffset:${-progress * 24 * speed}` },
      })),
    ],
    { light: [-0.5, -0.8, 1.1] },
  )
  const at = camera.project
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>TURBOFAN, QUARTER CUT AWAY</Heading>
      <Note at={at([-100, -30, 104])} to={[250, 66]} title="Nacelle" detail="bypass duct inside" />
      <Note
        at={at([-112, -62, 34])}
        to={[150, 420]}
        title="Fan"
        detail="18 blades, low spool"
        tone="accent"
      />
      <Note at={at([33, -42, 8])} to={[722, 92]} title="Combustor" detail="10 cans" />
      {stations.map(([name, x]) => {
        const [left, top] = at([x, 0, -152])
        return (
          <Label
            key={name}
            at={[left, top + 18]}
            anchor="middle"
            size={10}
            tone={name === "Fan" ? "accent" : "ink"}
          >
            {name}
          </Label>
        )
      })}
      <Label at={[918, 42]} anchor="end" size={10} tone="muted">
        {`N1 ${((low / degrees) % 360).toFixed(0).padStart(3, "0")}°  N2 ${((-high / degrees) % 360).toFixed(0).padStart(3, "0")}°`}
      </Label>
    </>
  )
}
