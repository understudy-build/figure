import * as Fig from "@understudy-build/figure/react"

import { line } from "../animation/drawing"
import { clamp, degrees } from "./parts"
import { Heading, Label, Note, Readout } from "./sheet"

const gravity = 1.32712e11 // km³/s², the Sun
const unit = 1.495979e8 // km in one astronomical unit
const inner = 1,
  outer = 1.523679
const axis = (inner + outer) / 2
const eccentricity = (outer - inner) / (outer + inner)
const year = 365.256
const flight = (year * axis ** 1.5) / 2
const speed = (radius: number, a: number) => Math.sqrt((gravity / unit) * (2 / radius - 1 / a))
const burns = [
  speed(inner, axis) - speed(inner, inner),
  speed(outer, outer) - speed(outer, axis),
] as const

/** Solve Kepler's equation for where the craft is after a share of the half orbit. */
function coast(share: number) {
  const mean = Math.PI * share
  let anomaly = mean
  for (let i = 0; i < 12; i++)
    anomaly -=
      (anomaly - eccentricity * Math.sin(anomaly) - mean) / (1 - eccentricity * Math.cos(anomaly))
  const angle =
    2 *
    Math.atan2(
      Math.sqrt(1 + eccentricity) * Math.sin(anomaly / 2),
      Math.sqrt(1 - eccentricity) * Math.cos(anomaly / 2),
    )
  return { angle, radius: axis * (1 - eccentricity * Math.cos(anomaly)) }
}

const sun: Fig.Point = [336, 286]
const scale = 132
// Departure points right and planets go counterclockwise, as seen from the north.
const at = (angle: number, radius: number) =>
  Fig.polar(sun, { angle: -angle, radius: radius * scale })
const ellipse = Array.from({ length: 97 }, (_, i) => {
  const angle = (i / 96) * Fig.turn
  return at(angle, (axis * (1 - eccentricity ** 2)) / (1 + eccentricity * Math.cos(angle)))
})
const lead = Math.PI - (flight / (year * outer ** 1.5)) * Fig.turn
const slices = 10
const sectors = Array.from({ length: slices }, (_, i) => {
  const arc = Array.from({ length: 13 }, (__, k) => {
    const { angle, radius } = coast((i + k / 12) / slices)
    return at(angle, radius)
  })
  return line([sun, ...arc]) + "Z"
})

const y = (value: number) => 470 - (value - 20) * 8

export function Transfer({ progress }: { progress: number }) {
  // Hold on the launch window, coast, then show the arrival.
  const share = clamp((progress - 0.12) / 0.74)
  const days = flight * share
  const { angle, radius } = coast(share)
  const craft = at(angle, radius)
  const earth = (days / year) * Fig.turn
  const mars = lead + (days / (year * outer ** 1.5)) * Fig.turn
  const velocity = speed(radius, axis)
  const ahead = coast(Math.min(1, share + 0.004)),
    behind = coast(Math.max(0, share - 0.004))
  const [ax, ay] = at(ahead.angle, ahead.radius),
    [bx, by] = at(behind.angle, behind.radius)
  const heading = Math.atan2(ay - by, ax - bx)
  const tip = Fig.polar(craft, { angle: heading, radius: velocity * 1.9 })
  const done = Array.from({ length: 61 }, (_, i) => {
    const point = coast((share * i) / 60)
    return at(point.angle, point.radius)
  })
  const left = 690,
    width = 226
  return (
    <>
      <defs>
        <pattern
          id="swept"
          width={5}
          height={5}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0V5" stroke="var(--accent)" strokeWidth={0.8} />
        </pattern>
      </defs>
      <Heading at={[42, 42]}>HOHMANN TRANSFER, EARTH TO MARS</Heading>
      <Fig.Scale
        kind="radial"
        center={sun}
        radius={outer * scale + 16}
        steps={120}
        major={10}
        majorLength={9}
        minorLength={4}
        opacity={0.6}
      />
      {sectors.map((d, i) => {
        const shown = clamp(share * slices - i)
        return i % 2 || shown === 0 ? null : (
          <Fig.Path key={i} d={d} fill="url(#swept)" stroke="none" opacity={0.85 * shown} />
        )
      })}
      {sectors.map((d, i) => (
        <Fig.Path key={i} d={d} strokeWidth={0.5} opacity={share * slices > i ? 0.5 : 0.12} />
      ))}
      <circle cx={sun[0]} cy={sun[1]} r={inner * scale} strokeWidth={1.1} />
      <circle cx={sun[0]} cy={sun[1]} r={outer * scale} strokeWidth={1.1} />
      <Fig.Path d={line(ellipse) + "Z"} attrs={{ "stroke-dasharray": "4 5" }} opacity={0.5} />
      <Fig.Path d={line(done)} tone="accent" strokeWidth={2} />
      <Fig.Guide from={at(0, outer + 0.32)} to={at(Math.PI, outer + 0.32)} dashed />
      {Array.from({ length: 16 }, (_, i) => (
        <Fig.Path
          key={i}
          d={line(
            [11, i % 2 ? 15 : 18].map((r) =>
              Fig.polar(sun, { angle: (i / 16) * Fig.turn, radius: r }),
            ),
          )}
          strokeWidth={0.9}
        />
      ))}
      <Fig.Point at={sun} radius={7} open />
      <Fig.Angle
        at={sun}
        from={0}
        to={-lead}
        radius={58}
        label={`${(lead / degrees).toFixed(1)}°`}
        strokeWidth={0.8}
        opacity={1 - share * 0.75}
        attrs={{ "font-size": 10 }}
      />
      <Fig.Point at={at(earth, inner)} radius={6.5} open />
      <Fig.Point at={at(earth, inner)} radius={2} />
      <Fig.Point at={at(mars, outer)} radius={5.5} open />
      <Fig.Point at={at(mars, outer)} radius={2} />
      <Label
        at={[at(earth, inner - 0.24)[0], at(earth, inner - 0.24)[1]]}
        anchor="middle"
        size={10}
      >
        Earth
      </Label>
      <Label at={at(mars, outer + 0.3)} anchor="middle" size={10}>
        Mars
      </Label>
      <Fig.Arrow from={craft} to={tip} tone="accent" strokeWidth={1.4} />
      <Fig.Point at={craft} radius={4} tone="accent" />
      <Note
        at={at(0, inner)}
        to={[566, 330]}
        title="Departure"
        detail={`Δv ${burns[0].toFixed(2)} km/s`}
        tone={share < 0.04 ? "accent" : "ink"}
      />
      <Note
        at={at(Math.PI, outer)}
        to={[100, 120]}
        title="Arrival"
        detail={`Δv ${burns[1].toFixed(2)} km/s`}
        tone={share > 0.96 ? "accent" : "ink"}
      />
      <Readout
        at={[left, 74]}
        width={width}
        title="Coast"
        rows={[
          ["Day", `${days.toFixed(0)} of ${flight.toFixed(0)}`, true],
          ["Distance from Sun", `${radius.toFixed(3)} AU`, true],
          ["Speed", `${velocity.toFixed(2)} km/s`, true],
          ["Eccentricity", eccentricity.toFixed(3)],
          ["Window opens every", `${(1 / (1 / year - 1 / (year * outer ** 1.5))).toFixed(0)} days`],
        ]}
      />
      <Heading at={[left, 226]}>EQUAL TIMES SWEEP EQUAL AREAS</Heading>
      <Fig.Guide from={[left, 238]} to={[left + width, 238]} />
      {sectors.map((_, i) => (
        <rect
          key={i}
          x={left + (i * width) / slices}
          y={250}
          width={width / slices - 3}
          height={26}
          strokeWidth={0.7}
          fill={i % 2 ? "none" : "url(#swept)"}
          opacity={share * slices > i ? 1 : 0.2}
        />
      ))}
      <Heading at={[left, 320]}>SPEED, KM/S</Heading>
      {[22, 26, 30].map((value) => (
        <g key={value}>
          <Fig.Guide from={[left + 24, y(value)]} to={[left + width, y(value)]} dashed />
          <Label at={[left, y(value)]} size={9} tone="muted">
            {value}
          </Label>
        </g>
      ))}
      <Fig.Path
        d={line(
          Array.from({ length: 61 }, (_, i): Fig.Point => [
            left + 24 + (i / 60) * (width - 24),
            y(speed(coast(i / 60).radius, axis)),
          ]),
        )}
        strokeWidth={1.2}
      />
      <Fig.Point at={[left + 24 + share * (width - 24), y(velocity)]} radius={4} tone="accent" />
    </>
  )
}
