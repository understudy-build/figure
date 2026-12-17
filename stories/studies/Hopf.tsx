import * as Fig from "@understudy-build/figure/react"
import * as space from "@understudy-build/figure/space"

import type { Turn } from "../animation/player"
import { degrees, hoop, lerp, wave } from "./parts"
import { Heading, Note, Readout } from "./sheet"

type V = Fig.Point3
const steps = 60
const scale = 84

/**
 * Every point of a sphere stands for a whole circle in four dimensions. Stereographic projection
 * brings those circles into space, where each one links every other exactly once.
 */
function fiber([x, y, z]: V): V[] {
  const a = Math.sqrt((1 + z) / 2),
    b = Math.sqrt((1 - z) / 2)
  const longitude = Math.atan2(y, x)
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Fig.turn
    const p = a * Math.cos(t + longitude),
      q = a * Math.sin(t + longitude)
    const r = b * Math.cos(t),
      w = b * Math.sin(t)
    const k = scale / (1 - w)
    return [p * k, q * k, r * k]
  })
}

export function Hopf({ progress, turn }: { progress: number; turn: Turn }) {
  const count = 8
  const height = lerp(-0.1, 0.52, wave(progress))
  const bases = Array.from({ length: count }, (_, i): V => {
    const angle = (i / count) * Fig.turn + progress * (Fig.turn / count) * 2
    const r = Math.sqrt(1 - height * height)
    return [r * Math.cos(angle), r * Math.sin(angle), height]
  })
  const camera = space.camera({
    origin: [372, 290],
    azimuth: 0.5 + progress * (Fig.turn / 2) + turn.azimuth,
    elevation: 0.62 + turn.elevation,
    zoom: 1.02,
  })
  const tubes = bases.map((base) => space.tube(fiber(base), { radius: 8, closed: true, steps: 8 }))
  const { mark } = space.view(
    camera,
    tubes.map((solid, i): space.Part => ({
      solid,
      shade: true,
      pitch: i ? 9 : 4,
      tone: i === 0 ? "accent" : "ink",
    })),
  )
  const small = space.camera({
    origin: [800, 172],
    azimuth: 0.5 + turn.azimuth,
    elevation: 0.35 + turn.elevation,
    zoom: 74,
  })
  const sphere = space.view(small, [
    { solid: space.sphere(1, { steps: 48 }) },
    { wires: [hoop(1.002)], hidden: true, attrs: { opacity: 0.5 } },
    {
      wires: [
        hoop(Math.sqrt(1 - height * height) * 1.004).map(([x, y]): V => [x, y, height * 1.004]),
      ],
      hidden: true,
      tone: "accent",
    },
  ])
  const ring = fiber(bases[0]!)
  return (
    <>
      <Fig.Mark of={mark} />
      <Heading at={[42, 42]}>HOPF FIBRATION</Heading>
      <Note
        at={camera.project(ring[20]!)}
        to={[150, 104]}
        title="One fiber"
        detail="a true circle"
        tone="accent"
      />
      <Heading at={[722, 70]}>BASE SPHERE</Heading>
      <Fig.Mark of={sphere.mark} />
      {bases.map((base, i) => {
        const at: V = [base[0] * 1.004, base[1] * 1.004, base[2] * 1.004]
        return (
          <Fig.Point
            key={i}
            at={small.project(at)}
            radius={i ? 2.2 : 3.6}
            tone={i ? "ink" : "accent"}
            opacity={sphere.sees([at[0] * 1.02, at[1] * 1.02, at[2] * 1.02]) ? 1 : 0.35}
          />
        )
      })}
      <Readout
        at={[722, 306]}
        width={176}
        title="Linked circles"
        rows={[
          ["Fibers", String(count)],
          ["Base latitude", `${(Math.asin(height) / degrees).toFixed(1)}°`, true],
          ["Links per pair", "1"],
          ["Crossings kept", "by depth"],
        ]}
      />
    </>
  )
}
