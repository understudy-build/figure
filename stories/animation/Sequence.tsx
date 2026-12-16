import * as Fig from "@understudy-build/figure/react"

import { fine, halo, line, phase } from "./drawing"

const origin: Fig.Point = [184, 209]
const harmonics = [1, 3, 5, 7]
const span = 388
const axes = (
  <>
    <Fig.Guide from={[0, 209]} to={[800, 209]} dashed />
    <Fig.Guide from={[184, 35]} to={[184, 378]} dashed />
    <Fig.Scale
      kind="radial"
      center={origin}
      radius={104}
      steps={60}
      majorLength={10}
      minorLength={4}
    />
    <Fig.Path d="M367 340H755" />
    <Fig.Scale kind="linear" from={[367, 340]} length={span} steps={64} major={8} />
    {["0", "π", "2π", "3π", "4π"].map((label, i) => (
      <g key={label}>
        <Fig.Guide from={[367 + 97 * i, 80]} to={[367 + 97 * i, 340]} />
        <Fig.Text at={[367 + 97 * i, 372]} tone="muted">
          {label}
        </Fig.Text>
      </g>
    ))}
    <Fig.Path
      d="M367 130H464V288H561V130H658V288H755"
      stroke={fine}
      attrs={{ "stroke-dasharray": "3 5" }}
    />
  </>
)
export function Sequence({ progress }: { progress: number }) {
  const angle = progress * 2 * Fig.turn
  const gains = [
    1,
    phase(progress, [0.24, 0.4]),
    phase(progress, [0.49, 0.64]),
    phase(progress, [0.59, 0.74]),
  ]
  const radii = harmonics.map((n, i) => (100 * gains[i]!) / n)
  const joints: Fig.Point[] = [origin]
  for (const [i, n] of harmonics.entries()) {
    const next = Fig.polar(joints[i]!, { angle: -angle * n, radius: radii[i]! })
    joints.push(next)
  }
  const tip = joints.at(-1)!
  const pen: Fig.Point = [367 + span * progress, tip[1]]
  const wave = Array.from({ length: Math.floor(span * progress) + 1 }, (_, x): Fig.Point => {
    const t = (x / span) * 2 * Fig.turn
    const y = harmonics.reduce((sum, n, i) => sum - radii[i]! * Math.sin(n * t), origin[1])
    return [367 + x, y]
  })
  return (
    <>
      {axes}
      {harmonics.map((n, i) => {
        const [x, y] = joints[i]!
        return (
          <g key={n}>
            <g opacity={gains[i]}>
              <circle cx={x} cy={y} r={radii[i]} />
              <Fig.Path d={line([joints[i]!, joints[i + 1]!])} tone="accent" strokeWidth={1.6} />
              <Fig.Point at={joints[i]!} radius={2.6} />
            </g>
            <g opacity={0.32 + 0.68 * gains[i]!}>
              <Fig.Text at={[402 + 99 * i, 47]} attrs={halo}>
                {n === 1 ? "sin θ" : `sin ${n}θ`}
              </Fig.Text>
              <Fig.Path d={`M${375 + 99 * i} 61h54`} stroke={fine} />
              <Fig.Path d={`M${375 + 99 * i} 61h${54 * gains[i]!}`} tone="accent" strokeWidth={2} />
              <Fig.Text at={[402 + 99 * i, 76]}>{n}</Fig.Text>
              {i !== 3 && <Fig.Text at={[451 + 99 * i, 61]}>+</Fig.Text>}
            </g>
          </g>
        )
      })}
      <Fig.Guide from={tip} to={pen} tone="accent" dashed opacity={0.88} />
      <Fig.Point at={tip} radius={4.5} tone="accent" />
      <Fig.Path d={line([...wave, pen])} strokeWidth={2.1} tone="accent" />
      <Fig.Point at={pen} radius={4.5} tone="accent" />
      <Fig.Text at={[184, 395]} attrs={{ "font-size": 19 }}>
        {(4 * progress).toFixed(2)}π
      </Fig.Text>
    </>
  )
}
