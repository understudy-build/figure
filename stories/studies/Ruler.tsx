import * as Fig from "@understudy-build/figure/react"
import { useId, useState } from "react"

import { Caption, scrub, useWidth } from "./experiment"
import { each } from "./parts"

const red = "#bd3d24",
  blue = "#155755",
  dot = "#392e27"
const dots = [2, 3, 7]

function scores(length: number, fixed: boolean) {
  const rings = [fixed ? 2 : 1, 5, 8]
  const score = (rank: number) => (rank === 1 ? 1 : rank + length - 1)
  const mean = (values: number[]) => values.reduce((sum, n) => sum + score(n), 0) / values.length
  const dotMean = mean(dots),
    ringMean = mean(rings)
  const print = (values: number[]) => values.map((v) => +score(v).toFixed(1)).join(" · ")

  return { rings, score, dotMean, ringMean, print }
}

function winner({
  fixed,
  dotMean,
  ringMean,
}: {
  fixed: boolean
  dotMean: number
  ringMean: number
}) {
  if (fixed) return "Rings lead for every strictly increasing scale."
  if (dotMean === ringMean) return "An exact tie."
  return dotMean > ringMean ? "The dots now lead." : "The rings lead."
}

function Report({ label, length, fixed }: { label: string; length: number; fixed: boolean }) {
  return (
    <output>
      <strong>{label}</strong>{" "}
      {fixed
        ? "Each ring is at least as high as its paired dot. No stretch can reverse the result."
        : length < 3
          ? "Drag the red grip past 3×. The distance between 1 and 2 changes while the ranks stay fixed."
          : "The red thread is the only pair where a dot ranks higher. Move ring 1 to 2 to remove that advantage."}
    </output>
  )
}

function layout({ small, poster }: { small: boolean; poster: boolean }) {
  return small && !poster ? { w: 390, pad: 27, radius: 10 } : { w: 720, pad: 50, radius: 12 }
}

export function Ruler({ poster }: { poster: boolean }) {
  const [length, stretch] = useState(poster ? 4 : 1),
    [fixed, fix] = useState(false)
  const ribbon = useId()
  const { ref, narrow: small } = useWidth()
  const { w, pad, radius } = layout({ small, poster })
  const { rings, score, dotMean, ringMean, print } = scores(length, fixed)
  const label = winner({ fixed, dotMean, ringMean })
  const step = (w - 2 * pad) / (6 + length)
  const proj = (v: number) => pad + (v - 1) * step,
    x = (rank: number) => proj(score(rank))
  function drag(fraction: number) {
    // The grip splits the scale into the first interval and six equal intervals.
    const ratio = Math.max(1 / 7, Math.min(0.5, (fraction * w - pad) / (w - 2 * pad)))
    stretch(Math.round((60 * ratio) / (1 - ratio)) / 10)
  }
  const drawing = (
    <div {...scrub(drag, { disabled: poster })}>
      <Fig.Figure
        viewBox={[0, 0, w, 350]}
        label={"Dot ranks " + dots.join(", ") + ". Ring ranks " + rings.join(", ") + ". " + label}
      >
        <defs>
          <pattern
            id={ribbon}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(32)"
          >
            <path d="M0 0V6" stroke={red} strokeOpacity=".36" strokeWidth="1.5" />
          </pattern>
        </defs>
        <path
          d={"M" + pad + " 82H" + (w - pad) + " M" + pad + " 266H" + (w - pad)}
          fill="none"
          stroke="#95816c"
          strokeWidth="1.2"
        />
        {each(8).map((i) => (
          <path
            key={i}
            d={"M" + x(i + 1) + " 60V289"}
            stroke="#806047"
            strokeOpacity=".38"
            strokeDasharray="2 4"
          />
        ))}
        {dots.map((n, i) => {
          const start = x(n),
            finish = x(rings[i]!),
            color = rings[i]! < n ? red : blue
          return (
            <g key={i}>
              <path
                d={"M" + start + " 82C" + start + " 138 " + finish + " 208 " + finish + " 266"}
                stroke={color}
                fill="none"
                strokeWidth={2}
              />
              <Fig.Point at={[start, 82]} radius={radius} fill={red} />
              <Caption at={[start, 82]} size={13} fill="#fff4e3" weight={700}>
                {n}
              </Caption>
              <Fig.Point
                open
                at={[finish, 266]}
                radius={radius}
                fill="#f8eedc"
                stroke={blue}
                strokeWidth="2"
              />
              <Caption at={[finish, 266]} fill={blue} size={13} weight={700}>
                {rings[i]!}
              </Caption>
            </g>
          )
        })}
        <rect
          x={pad - 11}
          y={149}
          width={w - 2 * pad + 22}
          height={50}
          rx="2"
          fill="#eadac2"
          stroke="#a27e5e"
        />
        <rect
          x={pad}
          y={149}
          width={x(2) - pad}
          height={50}
          stroke="none"
          fill={"url(#" + ribbon + ")"}
        />
        {each(8).map((i) => (
          <g key={i} transform={"translate(" + x(i + 1) + " 149)"}>
            <path d="M0 0v12 M0 50v-12" stroke={dot} strokeWidth="1.4" />
            {i !== 7 && (
              <Fig.Scale
                kind="linear"
                from={[0, 0]}
                length={x(i + 2) - x(i + 1)}
                steps={10}
                majorLength={9}
                minorLength={5}
                stroke={dot}
                strokeWidth={0.7}
              />
            )}
            <Caption at={[0, 25]} fill={dot} size={15}>
              {i + 1}
            </Caption>
          </g>
        ))}
        <path
          d={"M" + pad + " 140V126H" + x(2) + "V140"}
          fill="none"
          stroke={red}
          strokeWidth="1.5"
        />
        <Caption at={[(pad + x(2)) / 2, 115]} fill={red} size={13} weight={600}>
          {+length.toFixed(1) + "×"}
        </Caption>
        <g transform={"translate(" + x(2) + " 174)"}>
          <path d="M-7 29h14L0 19Z" stroke="none" fill={red} />
          <circle cy={36} r={8} fill={red} stroke="#f8eedc" strokeWidth="1.4" />
          <path d="M-3 33v6M0 33v6M3 33v6" stroke="#f8eedc" strokeWidth="1" />
        </g>
        {(
          [
            [dotMean, red, false],
            [ringMean, blue, true],
          ] as const
        ).map(([v, c, r]) => {
          const xx = proj(v)
          return (
            <g key={c}>
              <path d={"M" + xx + " 40V309"} stroke={c} strokeDasharray="4 3" opacity=".8" />
              <path
                d={r ? "M" + xx + " 288l-6 10h12Z" : "M" + xx + " 60l-6 -10h12Z"}
                fill={c}
                stroke="none"
              />
              <Caption at={[xx, r ? 324 : 28]} fill={c} size={14} weight={600}>
                {"mean " + v.toFixed(2)}
              </Caption>
            </g>
          )
        })}
      </Fig.Figure>
    </div>
  )
  if (poster)
    return (
      <figure ref={ref} className="experiment ruler">
        {drawing}
      </figure>
    )
  return (
    <figure className="experiment ruler" ref={ref}>
      <div className="key">
        <p style={{ color: red }}>
          ● Dots &nbsp; {print(dots)} <b>{dotMean.toFixed(2)}</b>
        </p>
        <p style={{ color: blue }}>
          ○ Rings &nbsp; {print(rings)}
          <b>{ringMean.toFixed(2)}</b>
        </p>
      </div>
      {drawing}
      <div className="adjust">
        <span>Stretch 1–2</span>
        <input
          aria-label="Stretch first interval"
          aria-valuetext={length.toFixed(1) + " times"}
          type="range"
          min="1"
          max="6"
          step=".1"
          value={length}
          onChange={(event) => stretch(event.currentTarget.valueAsNumber)}
        />
        <span>{length.toFixed(1)}×</span>
        <button type="button" onClick={() => fix(!fixed)}>
          {fixed ? "Undo" : "Ring 1 → 2"}
        </button>
      </div>
      <Report label={label} length={length} fixed={fixed} />
    </figure>
  )
}
