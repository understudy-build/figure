import * as Fig from "@understudy-build/figure/react"
import { useId } from "react"

import { fine, phase, line } from "./drawing"

const a: Fig.Point = [49, 312],
  b: Fig.Point = [110, 22],
  c: Fig.Point = [380, 426],
  d: Fig.Point = [485, 85]
function sample(t: number): Fig.Point {
  const u = 1 - t
  const value = (i: 0 | 1) =>
    u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i]
  return [value(0), value(1)]
}
const points = Array.from({ length: 9 }, (_, i) => sample(i / 8))
const cubic = `M${a.join(",")}C${b.join(",")} ${c.join(",")} ${d.join(",")}`
const plot = (
  <>
    <Fig.Path d={line(points)} stroke={fine} attrs={{ "stroke-dasharray": "3 4" }} />
    <Fig.Path d={cubic} strokeWidth={1.5} />
    {points.map((at, i) => (
      <Fig.Point key={i} at={at} radius={2.8} open />
    ))}
  </>
)

export function Inspection({ progress }: { progress: number }) {
  const id = "inspect-" + useId().replace(/[^\w-]/g, "")
  const t = 0.07 + 0.86 * phase(progress, [0.04, 0.94])
  const at = sample(t)
  const before = sample(t - 0.0001)
  const after = sample(t + 0.0001)
  const angle = Math.atan2(after[1] - before[1], after[0] - before[0])
  const tangent = [
    Fig.polar(at, { angle: angle + Math.PI, radius: 55 }),
    Fig.polar(at, { angle, radius: 55 }),
  ]
  const detail = (
    <>
      {plot}
      <Fig.Path d={line(tangent)} tone="accent" strokeWidth={1} />
      <Fig.Point at={at} tone="accent" radius={3.5} />
    </>
  )
  return (
    <>
      <Fig.Guide from={a} to={b} />
      <Fig.Guide from={c} to={d} />
      {[b, c].map(([x, y]) => (
        <rect key={x} x={x - 3} y={y - 3} width={6} height={6} />
      ))}
      <Fig.Text at={[49, 337]}>P₀</Fig.Text>
      <Fig.Text at={[485, 60]}>P₃</Fig.Text>
      <Fig.Path d={`M${at.join(",")}V364`} stroke={fine} attrs={{ "stroke-dasharray": "3 5" }} />
      <Fig.Path d="M49 364H485" />
      <Fig.Scale kind="linear" from={[49, 364]} steps={80} length={436} major={10} />
      <Fig.Point at={[at[0], 364]} tone="accent" radius={4} />
      {detail}
      <Fig.Detail id={id} at={at} center={[644, 190]} radius={113} zoom={4}>
        {detail}
      </Fig.Detail>
      <circle cx={644} cy={190} r={118} stroke={fine} />
      <Fig.Text at={[644, 44]}>4×</Fig.Text>
      <Fig.Text at={[644, 356]} attrs={{ "font-size": 26 }}>
        t = {t.toFixed(3)}
      </Fig.Text>
      <Fig.Text at={[644, 390]} tone="muted">
        {((angle * 360) / Fig.turn).toFixed(1)}°
      </Fig.Text>
    </>
  )
}
