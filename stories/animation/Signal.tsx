import * as Fig from "@understudy-build/figure/react"

import { line, phase, accent, fine } from "./drawing"

const start: Fig.Point = [176, 134]
function wave(x: number): Fig.Point {
  const offset = x - start[0]
  const amplitude = Math.exp(-((offset / 68) ** 2)) * Math.cos(offset / 11)
  return [x, 244 - 110 * amplitude]
}
const samples = Array.from({ length: 121 }, (_, i) => wave(start[0] - 120 + i * 2))
const path = line(samples)
const ticks = Array.from({ length: 11 }, (_, i) => i * 16)
const scope = (
  <>
    {ticks.map((t) => (
      <g key={t}>
        <Fig.Guide from={[48 + t * 4, 111]} to={[48 + t * 4, 351]} />
        <Fig.Text at={[48 + t * 4, 392]} tone="muted">
          {t}
        </Fig.Text>
      </g>
    ))}
    {[134, 189, 244, 299, 354].map((y) => (
      <Fig.Guide key={y} from={[40, y]} to={[746, y]} dashed />
    ))}
    <Fig.Path d="M48 354H688" />
    <Fig.Scale kind="linear" from={[48, 354]} length={640} major={8} steps={80} />
    <Fig.Text at={[732, 392]}>ms</Fig.Text>
  </>
)
export function Signal({ progress }: { progress: number }) {
  const delay = 24 + 72 * phase(progress, [0.09, 0.58]) - 40 * phase(progress, [0.68, 0.96])
  const shift = delay * 4
  const peak: Fig.Point = [176 + shift, 134]
  return (
    <>
      {scope}
      <Fig.Path d={path} strokeWidth={1.5} attrs={{ "stroke-dasharray": "5 4" }} />
      <Fig.Point at={start} />
      <Fig.Leader at={start} to={[111, 97]} label="IN" />
      <g transform={`translate(${shift} 0)`}>
        <Fig.Path d={`${path}V244H56Z`} opacity={0.09} fill={accent} stroke="none" />
        {samples.map(
          ([x, y], i) =>
            i % 3 === 0 && <Fig.Guide key={i} from={[x, 244]} to={[x, y]} tone="accent" />,
        )}
        <Fig.Path d={path} tone="accent" strokeWidth={2.2} />
        {samples.map(
          (at, i) => i % 6 === 0 && <Fig.Point key={i} at={at} radius={2.4} tone="accent" />,
        )}
        <Fig.Point at={start} tone="accent" radius={5} />
        <Fig.Leader at={start} to={[241, 97]} label="OUT" tone="accent" />
      </g>
      <Fig.Dimension from={start} to={peak} offset={-83} label={delay.toFixed(1) + " ms"} />
      <Fig.Path
        d={`M176 145V357M${peak[0]} 145V357`}
        stroke={fine}
        attrs={{ "stroke-dasharray": "2 5" }}
      />
      <Fig.Path d={`M${peak[0] - 5} 346h10l-5 8Z`} fill={accent} stroke="none" />
    </>
  )
}
