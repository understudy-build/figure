import * as Fig from "@understudy-build/figure/react"

import { accent, fine, halo, paper, phase, line } from "./drawing"

const center: Fig.Point = [224, 220]
const target = 72
const rim = (angle: number, radius: number) =>
  Fig.polar(center, { angle: (angle * Fig.turn) / 360 - Fig.turn / 4, radius })

// A damped step response. The chart and needle sample the same function.
function reading(progress: number) {
  const t = Math.max(0, progress - 0.27)
  return target * (1 - Math.exp(-11 * t) * (Math.cos(29 * t) + (11 / 29) * Math.sin(29 * t)))
}
const chart = (t: number): Fig.Point => [478 + 258 * t, 344 - 1.42 * reading(t)]
const ticks = Array.from({ length: 12 }, (_, i) => i * 30)
const face = (
  <>
    <Fig.Guide from={[0, 220]} to={[431, 220]} dashed />
    <Fig.Guide from={[224, 0]} to={[224, 440]} dashed />
    {[190, 186, 157, 117, 86, 80, 30].map((r, i) => (
      <circle key={r} cx={224} cy={220} r={r} stroke={i % 2 === 0 ? fine : "currentColor"} />
    ))}
    <Fig.Scale
      kind="radial"
      center={center}
      radius={162}
      steps={180}
      major={5}
      majorLength={18}
      minorLength={8}
    />
    {ticks.map((n) => (
      <g key={n}>
        <Fig.Text at={rim(n, 137)} attrs={halo}>
          {String(n).padStart(3, "0")}
        </Fig.Text>
        <Fig.Guide from={rim(n, 30)} to={rim(n, 117)} />
        <Fig.Point at={rim(n + 15, 102)} radius={2} />
      </g>
    ))}
  </>
)
export function Calibration({ progress }: { progress: number }) {
  const angle = reading(progress)
  const tip = rim(angle, 160)
  const reveal = phase(progress, [0.02, 0.26])
  const curve = Array.from({ length: Math.floor(progress * 220) + 1 }, (_, i) => chart(i / 220))
  const y = 344 - target * 1.42
  return (
    <>
      {face}
      <g opacity={reveal}>
        <Fig.Path
          d={`M${rim(0, 152).join(",")}A152 152 0 0 1 ${rim(target * reveal, 152).join(",")}`}
          tone="accent"
          strokeWidth={4}
        />
        <Fig.Path
          d={`M${rim(target, 157).join(",")}L${rim(target, 201).join(",")}`}
          strokeWidth={2}
          tone="accent"
        />
        <Fig.Point at={rim(target, 201)} tone="accent" />
      </g>
      <Fig.Path
        d={`M${tip.join(",")}L${rim(angle + 90, 8).join(",")}L${rim(angle + 180, 63).join(",")}L${rim(angle - 90, 8).join(",")}Z`}
        tone="accent"
        fill={accent}
      />
      <Fig.Point at={center} radius={17} open />
      <Fig.Point at={center} radius={11} open />
      <Fig.Point at={center} radius={4} />
      <Fig.Text at={[478, 73]} tone="muted" attrs={{ "text-anchor": "start" }}>
        SETPOINT / 072°
      </Fig.Text>
      <Fig.Text
        at={[473, 136]}
        attrs={{ "text-anchor": "start", "font-size": 72, "letter-spacing": -4 }}
      >
        {angle.toFixed(1).padStart(5, "0")}°
      </Fig.Text>
      {Array.from({ length: 7 }, (_, i) => (
        <Fig.Guide key={i} from={[478 + 43 * i, 202]} to={[478 + 43 * i, 344]} />
      ))}
      <Fig.Path d="M478 202V344H736" />
      <Fig.Path d={`M478 ${y}H736`} tone="accent" attrs={{ "stroke-dasharray": "3 5" }} />
      <Fig.Scale
        from={[478, 344]}
        kind="linear"
        length={258}
        steps={60}
        major={10}
        majorLength={9}
        minorLength={3}
      />
      <Fig.Path d={line([...curve, chart(progress)])} strokeWidth={1.6} />
      <Fig.Point at={chart(progress)} radius={4} tone="accent" stroke={paper} />
      <Fig.Text at={[478, 375]} tone="muted">
        0 s
      </Fig.Text>
      <Fig.Text at={[736, 375]} tone="muted">
        6 s
      </Fig.Text>
    </>
  )
}
