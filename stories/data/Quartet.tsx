import * as Fig from "@understudy-build/figure/react"

import { line, phase } from "../animation/drawing"
import { clamp, each, lerp } from "../studies/parts"
import { Heading, Label, Note, Readout } from "../studies/sheet"
import { linear, ticks } from "./chart"
import { quartet } from "./sets/anscombe"

type Pair = readonly [x: number, y: number]
type Cloud = readonly Pair[]
type Summary = {
  n: number
  meanX: number
  meanY: number
  varX: number
  varY: number
  r: number
  slope: number
  intercept: number
  r2: number
}
type Statistic = keyof Summary

/** A full summary needs variation in both coordinates for the correlation. */
function measure(cloud: Cloud): Summary {
  const n = cloud.length
  const meanX = cloud.reduce((sum, [x]) => sum + x, 0) / n
  const meanY = cloud.reduce((sum, [, y]) => sum + y, 0) / n
  let xx = 0,
    yy = 0,
    xy = 0
  for (const [x, y] of cloud) {
    xx += (x - meanX) ** 2
    yy += (y - meanY) ** 2
    xy += (x - meanX) * (y - meanY)
  }
  if (xx === 0 || yy === 0) throw new RangeError("Correlation needs variation in both coordinates")
  const slope = xy / xx
  return {
    n,
    meanX,
    meanY,
    varX: xx / (n - 1),
    varY: yy / (n - 1),
    r: xy / Math.sqrt(xx * yy),
    slope,
    intercept: meanY - slope * meanX,
    r2: xy ** 2 / (xx * yy),
  }
}

const residual = ({ slope, intercept }: Summary, [x, y]: Pair) => y - intercept - slope * x
const names = ["I", "II", "III", "IV"] as const
const stops = quartet.map(measure)

/**
 * Start at equal y ranks. Swap partners to reduce travel while keeping the fitted line steady.
 * The cross terms in the interpolated covariance measure how much the pairing tilts the line.
 */
function pairing(from: Cloud, to: Cloud): number[] {
  const a = measure(from),
    b = measure(to)
  const cost = (partners: readonly number[]) => {
    let travel = 0,
      tilt = 0
    from.forEach((p, i) => {
      const q = to[partners[i]!]!
      travel += Math.hypot(p[0] - q[0], p[1] - q[1])
      tilt += (p[0] - a.meanX) * residual(b, q) + (q[0] - b.meanX) * residual(a, p)
    })
    return travel + Math.abs(tilt) / 2
  }
  const rank = (cloud: Cloud) => each(cloud.length).toSorted((i, j) => cloud[i]![1] - cloud[j]![1])
  const low = rank(to)
  let partners: number[] = []
  rank(from).forEach((row, place) => (partners[row] = low[place]!))
  let best = cost(partners)
  for (let improved = true; improved;) {
    improved = false
    for (let i = 0; i < partners.length; i++)
      for (let j = i + 1; j < partners.length; j++) {
        const swapped = partners.with(i, partners[j]!).with(j, partners[i]!)
        const next = cost(swapped)
        if (next < best - 1e-9) [partners, best, improved] = [swapped, next, true]
      }
  }
  return partners
}

// Sets I to III share their x values row by row, so a point only slides in y between them. Set IV
// has other x values and is paired for the crossing, there and back.
const first = quartet[0]!,
  second = quartet[1]!,
  third = quartet[2]!,
  fourth = quartet[3]!
const there = pairing(third, fourth),
  back = pairing(first, fourth)
const legs: readonly (readonly (readonly [from: Pair, to: Pair])[])[] = [
  first.map((point, row) => [point, second[row]!]),
  second.map((point, row) => [point, third[row]!]),
  third.map((point, row) => [point, fourth[there[row]!]!]),
  first.map((point, row) => [fourth[back[row]!]!, point]),
]

// Only show decimals that agree at every stop. Each gap is the full range before rounding.
function precision(key: Statistic) {
  const values = stops.map((stop) => stop[key])
  const digits =
    [2, 1, 0].find((places) => new Set(values.map((value) => value.toFixed(places))).size === 1) ??
    0
  return { digits, gap: Math.max(...values) - Math.min(...values) }
}
const stats = {
  n: precision("n"),
  meanX: precision("meanX"),
  meanY: precision("meanY"),
  varX: precision("varX"),
  varY: precision("varY"),
  r: precision("r"),
  slope: precision("slope"),
  intercept: precision("intercept"),
  r2: precision("r2"),
}
const format = (fit: Summary, key: Statistic) => fit[key].toFixed(stats[key].digits)
const gaps = [
  [
    ["n", "n"],
    ["Mean x", "meanX"],
    ["Var x", "varX"],
  ],
  [
    ["Mean y", "meanY"],
    ["Slope", "slope"],
    ["r", "r"],
  ],
  [
    ["Var y", "varY"],
    ["Intercept", "intercept"],
    ["R²", "r2"],
  ],
] as const

/** The parabola of least squares through a cloud, and the share of the variance it explains. */
function parabola(points: Cloud) {
  const { meanX, meanY } = measure(points)
  // Powers of x about its mean: the odd sums stay small and the system stays well conditioned.
  let s2 = 0,
    s3 = 0,
    s4 = 0,
    t1 = 0,
    t2 = 0,
    total = 0
  for (const [x, y] of points) {
    const u = x - meanX
    s2 += u ** 2
    s3 += u ** 3
    s4 += u ** 4
    t1 += u * (y - meanY)
    t2 += u ** 2 * (y - meanY)
    total += (y - meanY) ** 2
  }
  const n = points.length
  // y - meanY = c + b u + a u², with the mean of the fit held at meanY: c = -a s2 / n.
  const spread = s4 - s2 ** 2 / n
  const a = (t2 * s2 - t1 * s3) / (spread * s2 - s3 ** 2)
  const b = (t1 - a * s3) / s2
  const at = (x: number) => meanY + a * ((x - meanX) ** 2 - s2 / n) + b * (x - meanX)
  const left = points.reduce((sum, [x, y]) => sum + (y - at(x)) ** 2, 0)
  return { at, r2: 1 - left / total }
}

const sign = (value: number) => (value === 0 ? "0" : value > 0 ? "+" : "−")
const name = ([x, y]: Pair) => `(${Number(x.toFixed(2))}, ${Number(y.toFixed(2))})`

/** The signs of the residuals read from left to right, and how often they change. */
function signs(points: Cloud, fit: Summary) {
  const row = points.toSorted((p, q) => p[0] - q[0]).map((point) => sign(residual(fit, point)))
  return { row: row.join(""), changes: row.filter((s, i) => i > 0 && s !== row[i - 1]).length }
}

const curve = parabola(second)
const outlier = third.reduce((worst, point) =>
  Math.abs(residual(stops[2]!, point)) > Math.abs(residual(stops[2]!, worst)) ? point : worst,
)
const lever = fourth.reduce((far, point) =>
  Math.abs(point[0] - stops[3]!.meanX) > Math.abs(far[0] - stops[3]!.meanX) ? point : far,
)
const trimmed = measure(third.filter((point) => point !== outlier))
const rest = fourth.filter((point) => point !== lever)
const distinctX = new Set(rest.map(([x]) => x))
const noise = signs(first, stops[0]!)
const arc = signs(second, stops[1]!)
const findings = [
  {
    title: "Noise around a line",
    lines: [`Residual signs by x  ${noise.row}`, `The sign changes ${noise.changes} times.`],
  },
  {
    title: "The residuals trace an arc",
    lines: [
      `Residual signs by x  ${arc.row}`,
      `${arc.changes} sign changes. The parabola`,
      `explains ${(curve.r2 * 100).toFixed(4)}% of the variance.`,
    ],
  },
  {
    title: "One outlier moves the line",
    lines: [
      `Drop ${name(outlier)} and the slope`,
      `falls to ${trimmed.slope.toFixed(3)} (dashed line).`,
    ],
  },
  {
    title: "One point sets the slope",
    lines:
      distinctX.size === 1
        ? [
            `The other ${rest.length} points share x = ${rest[0]![0]}.`,
            `Without ${name(lever)} the data`,
            "cannot determine a slope.",
          ]
        : [`Without ${name(lever)} the slope`, `is ${measure(rest).slope.toFixed(3)}.`],
  },
]

// The plot, on one scale for both axes so a squared residual is drawn as a square.
const unit = 25
const span = { x: [0, 20], y: [0, 14] } as const
const left = 84,
  bottom = 440
const right = left + (span.x[1] - span.x[0]) * unit,
  top = bottom - (span.y[1] - span.y[0]) * unit
const X = linear(span.x, [left, right]),
  Y = linear(span.y, [bottom, top])
const at = ([x, y]: Pair): Fig.Point => [X(x), Y(y)]
const triangle = [16, 19] as const

// The margin column and its four small plots.
const margin = 668,
  width = 248
const small = { width: 116, height: 81, gap: 16, top: 312 }
const thumb = (set: number) => {
  const x = margin + (set % 2) * (small.width + small.gap),
    y = small.top + Math.floor(set / 2) * (small.height + 14)
  return {
    x,
    y,
    X: linear(span.x, [x, x + small.width]),
    Y: linear(span.y, [y + small.height, y]),
  }
}
const thumbs = quartet.map((points, set) => {
  const { x, y, X: tx, Y: ty } = thumb(set)
  const { slope, intercept } = stops[set]!
  return {
    x,
    y,
    dots: points.map(([px, py]): Fig.Point => [tx(px), ty(py)]),
    fit: line(span.x.map((value): Fig.Point => [tx(value), ty(intercept + slope * value)])),
  }
})

const curvePath = line(
  each(41).map((i): Fig.Point => {
    const x = 3 + i * 0.3
    return at([x, curve.at(x)])
  }),
)
const trimmedPath = line(
  [3, 15].map((x): Fig.Point => at([x, trimmed.intercept + trimmed.slope * x])),
)
const notes = [
  { set: 2, point: outlier, to: [X(outlier[0]) + 34, Y(outlier[1]) - 18] },
  { set: 3, point: lever, to: [X(lever[0]) - 52, Y(lever[1]) - 26] },
] as const

const hold = 0.55

export function Quartet({ progress }: { progress: number }) {
  // Four legs: rest on a set, then cross to the next. The last leg comes home to the first set.
  const along = (clamp(progress) % 1) * legs.length
  const leg = Math.floor(along)
  const share = phase(along - leg, [hold, 1])
  const moving = share > 0 && share < 1
  const pairs = legs[leg]!
  const points = pairs.map(([[x, y], [u, v]]): Pair => [lerp(x, u, share), lerp(y, v, share)])
  const fit = measure(points)
  const on = (x: number) => fit.intercept + fit.slope * x
  const next = (leg + 1) % names.length
  const weight = names.map((_, set) => (set === leg ? 1 - share : set === next ? share : 0))
  const shown = weight.map((w) => clamp((w - 0.94) / 0.06))
  const between = clamp(1 - Math.max(...shown) * 2)
  const fixed = (key: Statistic) => format(fit, key)
  const live = (key: Statistic) => moving && fixed(key) !== format(stops[leg]!, key)
  const center = at([fit.meanX, fit.meanY])
  const [run0, run1] = triangle
  const rise = on(run1) - on(run0)
  const squares = points.map((point) => residual(fit, point) ** 2).toSorted((a, b) => b - a)
  const total = squares.reduce((sum, area) => sum + area, 0)
  let cursor = X(11)
  const inset = squares.map((area) => {
    const side = (Math.sqrt(area) * unit) / 2
    const d = `M${cursor} ${Y(2.6)}v${-side}h${side}v${side}Z`
    cursor += side + 3
    return d
  })

  return (
    <>
      <Heading at={[42, 42]}>ANSCOMBE&apos;S QUARTET / FOUR SETS, ONE LINE</Heading>

      {ticks(span.x, 4).map((value) => (
        <g key={value}>
          <Fig.Guide from={[X(value), bottom]} to={[X(value), top]} opacity={0.09} />
          <Label at={[X(value), bottom + 20]} anchor="middle" size={10} tone="muted">
            {value}
          </Label>
        </g>
      ))}
      {ticks(span.y, 3).map((value) => (
        <g key={value}>
          <Fig.Guide from={[left, Y(value)]} to={[right, Y(value)]} opacity={0.09} />
          <Label at={[left - 16, Y(value)]} anchor="end" size={10} tone="muted">
            {value}
          </Label>
        </g>
      ))}
      <Fig.Scale
        kind="linear"
        from={[left, bottom]}
        length={right - left}
        steps={span.x[1] - span.x[0]}
        majorLength={9}
        minorLength={4}
        strokeWidth={0.9}
      />
      <g transform={`translate(${left} ${bottom}) rotate(-90) scale(1 -1)`}>
        <Fig.Scale
          kind="linear"
          from={[0, 0]}
          length={bottom - top}
          steps={span.y[1] - span.y[0]}
          majorLength={9}
          minorLength={4}
          strokeWidth={0.9}
        />
      </g>
      <Fig.Path d={`M${left} ${top}V${bottom}H${right}`} strokeWidth={0.9} />
      <Label at={[X(17.5), bottom + 20]} anchor="middle" size={10} tone="muted">
        x
      </Label>
      <Label at={[left - 16, Y(12.5)]} anchor="end" size={10} tone="muted">
        y
      </Label>

      {points.map((point, i) => {
        const [px, py] = at(point)
        const foot = Y(on(point[0]))
        // The square stands on the side of its residual that faces away from the line.
        const side = foot - py
        return Math.abs(side) < 0.6 ? null : (
          <g key={i}>
            <Fig.Hatch
              d={`M${px} ${py}V${foot}H${px - side}V${py}Z`}
              pitch={3.5}
              strokeWidth={0.45}
              opacity={0.5}
            />
            <Fig.Path
              d={`M${px} ${foot}H${px - side}V${py}H${px}`}
              strokeWidth={0.5}
              opacity={0.4}
            />
            <Fig.Path d={`M${px} ${py}V${foot}`} strokeWidth={1.1} />
          </g>
        )
      })}

      {shown[1]! > 0 ? (
        <Fig.Path
          d={curvePath}
          strokeWidth={0.8}
          opacity={0.7 * shown[1]!}
          attrs={{ "stroke-dasharray": "2 4" }}
        />
      ) : null}
      {shown[2]! > 0 ? (
        <Fig.Path
          d={trimmedPath}
          strokeWidth={0.8}
          opacity={0.7 * shown[2]!}
          attrs={{ "stroke-dasharray": "2 4" }}
        />
      ) : null}

      <Fig.Guide from={center} to={[center[0], top]} dashed />
      <Fig.Guide from={center} to={[right, center[1]]} dashed />
      <Fig.Dimension
        from={[left, top]}
        to={[center[0], top]}
        offset={-20}
        label={`mean x ${fixed("meanX")}`}
        strokeWidth={0.8}
        attrs={{ "font-size": 11 }}
      />
      <Fig.Dimension
        from={[right, bottom]}
        to={[right, center[1]]}
        offset={22}
        label={`mean y ${fixed("meanY")}`}
        strokeWidth={0.8}
        attrs={{ "font-size": 11 }}
      />

      <Fig.Path
        d={line([at([span.x[0], on(span.x[0])]), at([span.x[1], on(span.x[1])])])}
        tone="accent"
        strokeWidth={2.2}
      />
      <Label at={[left - 16, Y(fit.intercept)]} anchor="end" size={10} tone="accent">
        {fixed("intercept")}
      </Label>
      <Fig.Path
        d={line([at([run0, on(run0)]), at([run1, on(run0)]), at([run1, on(run1)])])}
        strokeWidth={0.9}
      />
      <Label at={[X(run1) + 10, Y(on(run0))]} size={10}>
        run {run1 - run0}
      </Label>
      <Label at={[X(run1) + 10, Y(on(run0) + rise / 2)]} size={10}>
        rise {rise.toFixed(2)}
      </Label>
      <Label at={[X(run1) + 10, Y(on(run0)) + 16]} size={10} tone="accent">
        slope {fixed("slope")}
      </Label>

      <Fig.Path
        d={`M${center[0] - 9} ${center[1]}h18M${center[0]} ${center[1] - 9}v18`}
        strokeWidth={1.5}
      />
      {points.map((point, i) => (
        <Fig.Point
          key={i}
          at={at(point)}
          radius={4.6}
          attrs={{ stroke: "var(--fig-paper)", "stroke-width": 1.4 }}
        />
      ))}

      {findings.map(({ title, lines }, set) =>
        shown[set]! > 0 ? (
          <g key={title} opacity={shown[set]}>
            <Heading at={[X(0.6), Y(13.3)]}>SET {names[set]}</Heading>
            <Label at={[X(0.6), Y(13.3) + 17]} size={12}>
              {title}
            </Label>
            {lines.map((text, i) => (
              <Label key={text} at={[X(0.6), Y(13.3) + 33 + i * 13]} size={9.5} tone="muted">
                {text}
              </Label>
            ))}
          </g>
        ) : null,
      )}
      {between > 0 ? (
        <g opacity={between}>
          <Heading at={[X(0.6), Y(13.3)]}>
            {names[leg]} TO {names[next]}
          </Heading>
          <Label at={[X(0.6), Y(13.3) + 17]} size={9.5} tone="muted">
            {leg < 2 ? "Each point moves vertically." : "Pair by height, then swap partners"}
          </Label>
          <Label at={[X(0.6), Y(13.3) + 30]} size={9.5} tone="muted">
            {leg < 2 ? "The line barely moves." : "to limit travel and slope changes."}
          </Label>
        </g>
      ) : null}
      {notes.map(({ set, point, to }) => {
        if (!shown[set]) return null
        const row = pairs.findIndex(([from, dest]) => from === point || dest === point)
        const current = points[row]!
        const offset = Number(residual(fit, current).toFixed(2))
        return (
          <Note
            key={set}
            at={at(current)}
            to={to}
            title={name(current)}
            detail={`residual ${offset.toFixed(2)}`}
            opacity={shown[set]}
          />
        )
      })}

      <Heading at={[X(11), Y(4.6)]}>SQUARED RESIDUALS · HALF SCALE</Heading>
      {inset.map((d, i) => (
        <g key={i}>
          <Fig.Hatch d={d} pitch={2.5} strokeWidth={0.5} opacity={0.65} />
          <Fig.Path d={d} strokeWidth={0.6} />
        </g>
      ))}
      <Label at={[X(11), Y(1.9)]} size={10}>
        Total area {total.toFixed(2)} units²
      </Label>
      <Label at={[X(11), Y(1.3)]} size={10} tone="muted">
        Largest square {((squares[0]! / total) * 100).toFixed(1)}% of total
      </Label>

      <Readout
        at={[margin, 70]}
        width={width}
        title="Live fit · sample variances"
        rows={[
          ["Points n", String(fit.n)],
          ["Mean of x", fixed("meanX"), live("meanX")],
          ["Mean of y", fixed("meanY"), live("meanY")],
          ["Variance of x", fixed("varX"), live("varX")],
          ["Variance of y", fixed("varY"), live("varY")],
          ["Correlation r", fixed("r"), live("r")],
          [
            "Least-squares line",
            `y = ${fixed("intercept")} + ${fixed("slope")}x`,
            live("slope") || live("intercept"),
          ],
          ["R\u00b2", fixed("r2"), live("r2")],
        ]}
      />
      <Heading at={[margin, 240]}>LARGEST GAPS ACROSS SETS</Heading>
      {gaps.map((column, i) => {
        const start = [0, 58, 152][i]!
        const end = [46, 140, width][i]!
        return column.map(([label, key], j) => {
          const y = 254 + j * 13
          const { gap } = stats[key]
          return (
            <g key={key}>
              <Label at={[margin + start, y]} size={9} tone="muted">
                {label}
              </Label>
              <Label at={[margin + end, y]} anchor="end" size={9}>
                {gap === 0 ? 0 : gap.toFixed(5)}
              </Label>
            </g>
          )
        })
      })}

      <Heading at={[margin, small.top - 13]}>THE FOUR FITS</Heading>
      {thumbs.map(({ x, y, dots, fit: d }, set) => (
        <g key={names[set]}>
          <rect
            x={x}
            y={y}
            width={small.width}
            height={small.height}
            strokeWidth={0.6}
            opacity={0.35}
          />
          <Fig.Path d={d} strokeWidth={0.9} opacity={0.6} />
          {dots.map((dot, i) => (
            <Fig.Point key={i} at={dot} radius={1.7} />
          ))}
          <g opacity={weight[set]}>
            <rect
              x={x}
              y={y}
              width={small.width}
              height={small.height}
              stroke="var(--accent)"
              strokeWidth={1.4}
            />
            <Fig.Path d={d} tone="accent" strokeWidth={1.5} />
          </g>
          <Label at={[x + 7, y + 11]} size={10} tone={weight[set]! > 0.5 ? "accent" : "muted"}>
            {names[set]}
          </Label>
        </g>
      ))}
    </>
  )
}
