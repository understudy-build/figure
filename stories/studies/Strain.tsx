import * as Fig from "@understudy-build/figure/react"

import { line } from "../animation/drawing"
import { degrees, gear } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const outerTeeth = 62
const innerTeeth = 60
const center: Fig.Point = [300, 284]
const module = 6.1
const ringRadius = (outerTeeth * module) / 2
const bandRadius = (innerTeeth * module) / 2
// The band bulges by the difference in pitch radius, so teeth meet only on the long axis.
const bulge = ringRadius - bandRadius
const at = (angle: number, radius: number) => Fig.polar(center, { angle, radius })

const housing =
  line(
    gear(outerTeeth, { module, addendum: 0.95, dedendum: 0.55, slack: -0.05 }).map(
      ([x, y]): Fig.Point => [x + center[0], y + center[1]],
    ),
  ) + "Z"

/** A point of the thin band, pushed out by the cam. The band bends but does not stretch. */
function flex(material: number, { cam, reach }: { cam: number; reach: number }): Fig.Point {
  const lag = material - cam
  const angle = material - (bulge / 2 / bandRadius) * Math.sin(2 * lag)
  const slope = (2 * bulge * Math.sin(2 * lag)) / bandRadius
  const [x, y] = at(angle, bandRadius + bulge * Math.cos(2 * lag))
  return [x + reach * Math.cos(angle + slope), y + reach * Math.sin(angle + slope)]
}

const balls = 24
export function Strain({ progress }: { progress: number }) {
  const cam = progress * Fig.turn
  const slip = (-cam * (outerTeeth - innerTeeth)) / innerTeeth
  const toothAt = (i: number) => (i / innerTeeth) * Fig.turn + slip
  const half = Math.PI / innerTeeth
  const profile = [
    [-0.86, -0.55],
    [-0.52, -0.4],
    [-0.3, 0.62],
    [0.3, 0.62],
    [0.52, -0.4],
    [0.86, -0.55],
  ] as const
  const tooth = (i: number) =>
    profile.map(([across, height]) =>
      flex(toothAt(i) + across * half, { cam, reach: height * module }),
    )
  const band = line(Array.from({ length: innerTeeth }, (_, i) => tooth(i)).flat()) + "Z"
  const inside = (reach: number) =>
    line(Array.from({ length: 120 }, (_, i) => flex((i / 120) * Fig.turn, { cam, reach }))) + "Z"
  const race = -24
  const cage = Array.from({ length: balls }, (_, i) =>
    flex((i / balls) * Fig.turn + cam / 2, { cam, reach: -17 }),
  )
  // How far tooth and gap overlap decides which teeth carry load.
  const mesh = Array.from({ length: innerTeeth }, (_, i) => {
    const lag = toothAt(i) - cam
    return Math.max(0, Math.cos(2 * lag))
  })
  const loaded = mesh.filter((value) => value > 0.8).length
  const markAngle = toothAt(0)
  const left = 640,
    width = 276
  return (
    <>
      <circle cx={center[0]} cy={center[1]} r={ringRadius + 30} strokeWidth={1.3} />
      {Array.from({ length: 12 }, (_, i) => {
        const [x, y] = at((i + 0.5) * 30 * degrees, ringRadius + 18)
        return <circle key={i} cx={x} cy={y} r={4} strokeWidth={0.8} />
      })}
      <Fig.Path d={housing} strokeWidth={1.1} />
      <Fig.Path d={band} strokeWidth={1.1} fill="currentColor" attrs={{ "fill-opacity": 0.07 }} />
      {mesh.map((value, i) =>
        value > 0.8 ? (
          <Fig.Path
            key={i}
            d={line(tooth(i))}
            tone="accent"
            strokeWidth={1.6}
            opacity={(value - 0.8) * 5}
          />
        ) : null,
      )}
      <Fig.Path d={inside(-9)} strokeWidth={0.9} />
      {cage.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={7} strokeWidth={0.9} />
      ))}
      <Fig.Path d={inside(race)} strokeWidth={1.3} />
      <g transform={`translate(${center.join(" ")}) rotate(${cam / degrees})`} strokeWidth={0.8}>
        <path d="M-150 0H150" strokeDasharray="10 3 2 3" opacity={0.6} />
        <path d="M0 -150V150" strokeDasharray="10 3 2 3" opacity={0.3} />
        <circle r={34} strokeWidth={1.3} />
        <path d="M-6 -33V-42H6V-33" strokeWidth={1.1} />
        {[0, 1, 2, 3].map((i) => (
          <circle
            key={i}
            r={13}
            cx={88 * Math.cos((i * Math.PI) / 2 + Math.PI / 4)}
            cy={88 * Math.sin((i * Math.PI) / 2 + Math.PI / 4)}
          />
        ))}
      </g>
      <Fig.Path
        d={line([0, 1].map((k) => at(markAngle, 108 + k * (bandRadius - 148))))}
        tone="accent"
      />
      <Fig.Point at={flex(markAngle, { cam, reach: -3.2 })} radius={3.4} tone="accent" />
      <Fig.Guide from={at(0, 40)} to={at(0, ringRadius + 46)} />
      {progress > 0.02 ? (
        <Fig.Path
          d={line(Array.from({ length: 13 }, (_, i) => at((slip * i) / 12, 62)))}
          tone="accent"
          strokeWidth={1.4}
        />
      ) : null}
      <Heading at={[42, 42]}>STRAIN WAVE GEAR</Heading>
      <Note at={at(-2.2, ringRadius + 30)} to={[110, 92]} title="Ring" detail="62 teeth, fixed" />
      <Note
        at={flex(-0.7, { cam, reach: -4 })}
        to={[524, 74]}
        title="Flexible band"
        detail="60 teeth, output"
        tone="accent"
      />
      <Note at={at(1.05, 58)} to={[524, 490]} title="Elliptical cam" detail="input" />
      <Heading at={[left, 130]}>TOOTH ENGAGEMENT, UNROLLED</Heading>
      {mesh.map((value, i) => {
        const x = left + ((((toothAt(i) / Fig.turn) % 1) + 1) % 1) * width
        return (
          <Fig.Path
            key={i}
            d={`M${x} 208V${206 - value * 54}`}
            tone={value > 0.8 ? "accent" : "ink"}
            strokeWidth={i === 0 ? 3 : 1.3}
            opacity={i === 0 ? 1 : 0.35 + value * 0.65}
          />
        )
      })}
      <Fig.Scale
        kind="linear"
        from={[left, 214]}
        length={width}
        steps={36}
        major={9}
        majorLength={8}
        minorLength={4}
      />
      {[0, 180, 360].map((value) => (
        <Label
          key={value}
          at={[left + (value / 360) * width, 236]}
          anchor="middle"
          size={9}
          tone="muted"
        >
          {value}°
        </Label>
      ))}
      <Readout
        at={[left, 300]}
        width={width}
        title={`Reduction ${innerTeeth / (outerTeeth - innerTeeth)} : 1`}
        rows={[
          ["Cam", `${(cam / degrees).toFixed(0)}°`, true],
          ["Band", `${(slip / degrees).toFixed(2)}°`, true],
          ["Teeth in mesh", `${loaded} of ${innerTeeth}`],
          ["Band deflection", `${bulge.toFixed(1)} units`],
        ]}
      />
    </>
  )
}
