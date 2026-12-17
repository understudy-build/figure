import * as Fig from "@understudy-build/figure/react"
import { useState } from "react"

import { Caption, useWidth } from "./experiment"
import { each } from "./parts"

const steps = 12
const reach = (step: number) => Math.min(step, steps - step)
const x = (step: number) => 54 + step * 51
const y = (level: number) => 217 - level * 30
const columns = each(steps + 1)
const knots = columns.flatMap((step) =>
  each(reach(step) + 1).map((i) => ({ step, level: reach(step) - 2 * i })),
)
type Knot = { step: number; level: number }
type Rule = Knot & { mode: "Must pass" | "Must avoid" }

function enumerate(levels: number[] = [0]): number[][] {
  const step = levels.length
  if (step > steps) return [levels]
  const last = levels[step - 1]!
  return [last + 1, last - 1].flatMap((level) =>
    Math.abs(level) <= reach(step) ? enumerate([...levels, level]) : [],
  )
}

// Offset the control points, leaving the level at every step exact.
function thread(levels: number[], index: number) {
  let d = "M" + x(0) + " " + y(0)
  for (let i = 1; i <= steps; i++) {
    const shift = Math.sin(23.77 * index + 3.99 * i) * 35
    const from = (y(levels[i - 1]!) + shift).toFixed(1),
      to = (y(levels[i]!) + shift * 0.52).toFixed(1)
    d += `C${x(i) - 32} ${from} ${x(i) - 19} ${to} ${x(i)} ${y(levels[i]!)}`
  }
  return { levels, d, index }
}
const paths = enumerate().map(thread)
const allows = (levels: number[], rule: Rule) =>
  (levels[rule.step] === rule.level) === (rule.mode === "Must pass")

const lattice = (
  <g stroke="#7ea2c8">
    {columns.map((i) => (
      <Fig.Guide
        key={i}
        from={[x(i), y(-reach(i))]}
        to={[x(i), y(reach(i))]}
        opacity={0.22}
        dashed
      />
    ))}
    {knots.map(({ step, level }) => (
      <g key={step + "," + level}>
        {[-1, 1].map((n) =>
          Math.abs(level + n) <= reach(step + 1) ? (
            <Fig.Guide
              key={n}
              from={[x(step), y(level)]}
              to={[x(step + 1), y(level + n)]}
              opacity={0.17}
              dashed
            />
          ) : null,
        )}
      </g>
    ))}
  </g>
)

function filter(rules: Rule[]) {
  const live = paths.filter(({ levels }) => rules.every((rule) => allows(levels, rule)))
  const conflict = live.length === 0
  // In a conflict, draw the union of the rules instead of their empty intersection.
  const visible = conflict
    ? paths.filter(({ levels }) => rules.some((rule) => allows(levels, rule)))
    : live
  return { live, visible, conflict }
}

function Threads({ routes, conflict }: { routes: typeof paths; conflict: boolean }) {
  const stride = Math.max(1, Math.floor(routes.length / 21))
  const opacity = Math.min(0.8, Math.max(0.05, 14 / routes.length ** 0.86))
  return (
    <g strokeWidth={routes.length < 15 ? 1.6 : 0.95}>
      <g stroke={conflict ? "#e3977a" : "#89d1f6"} strokeOpacity={opacity}>
        {routes.map(({ d, index }) => (
          <Fig.Path d={d} key={index} />
        ))}
      </g>
      {!conflict && (
        <g stroke="#f8eab9" strokeOpacity=".48">
          {routes
            .filter((_, i) => i % stride === 0)
            .map(({ d, index }) => (
              <Fig.Path d={d} key={index} />
            ))}
        </g>
      )}
    </g>
  )
}

function Report({ count }: { count: number }) {
  return (
    <output>
      {count === 0 ? (
        <>
          <strong style={{ color: "#ff997d" }}>No route survives.</strong> Amber paths meet at least
          one rule. Change a rule to reconnect the ends.
        </>
      ) : (
        <>
          <strong>
            {count === 1
              ? `One of ${paths.length} paths remains.`
              : `${count} of ${paths.length} paths remain.`}
          </strong>{" "}
          Each step moves one level up or down. Tap once to require a point, twice to block it,
          again to release it.
        </>
      )}
    </output>
  )
}

export function Paths({ poster }: { poster: boolean }) {
  const { ref, narrow } = useWidth()
  const [rules, set] = useState<Rule[]>([{ step: 6, level: 0, mode: "Must avoid" }])
  const { live, visible, conflict } = filter(rules)
  const size = narrow ? 20 : 12
  function toggle(knot: Knot, rule: Rule | undefined) {
    const rest = rules.filter((item) => item !== rule)
    if (rule?.mode === "Must avoid") set(rest)
    else set([...rest, { ...knot, mode: rule ? "Must avoid" : "Must pass" }])
  }
  return (
    <figure className="experiment paths" ref={ref}>
      <div className="fabric">
        <Fig.Figure
          viewBox={[0, 0, 720, 434]}
          label={live.length + " of " + paths.length + " paths satisfy all the rules."}
        >
          {lattice}
          <Threads routes={visible} conflict={conflict} />
          <Caption at={[23, 38]} size={size} fill="#91aacf" anchor="start">
            PATHS LEFT
          </Caption>
          <Caption
            at={[20, 83]}
            size={48}
            weight={500}
            anchor="start"
            fill={conflict ? "#ff997d" : "#aceaeb"}
          >
            {live.length}
          </Caption>
          <Caption at={[699, 38]} size={size} anchor="end" fill="#91aacf">
            TOTAL
          </Caption>
          <Caption at={[700, 76]} size={30} anchor="end" fill="#f4f3e9">
            {paths.length}
          </Caption>
          {[0, steps].map((i) => (
            <g key={i}>
              <Fig.Point at={[x(i), y(0)]} radius={8} fill="#f3d9a1" />
              <Caption at={[x(i), 247]} fill="#f3d9a1" size={size}>
                {i ? "End" : "Start"}
              </Caption>
            </g>
          ))}
          <Caption at={[22, 400]} size={size + 2} fill="#a7eddf" anchor="start">
            ● Must pass
          </Caption>
          <Caption at={[697, 400]} size={size + 2} fill="#ff997d" anchor="end">
            × Must avoid
          </Caption>
        </Fig.Figure>
        {knots.slice(1, -1).map((knot) => {
          const { step, level } = knot
          const rule = rules.find((item) => item.step === step && item.level === level)
          const mode = rule ? rule.mode : "Open"
          const style = { left: (x(step) / 720) * 100 + "%", top: (y(level) / 434) * 100 + "%" }
          const mark = <span>{mode === "Must avoid" ? "×" : ""}</span>
          const key = step + "," + level
          return poster ? (
            <span className="knot" aria-hidden="true" key={key} style={style} data-mode={mode}>
              {mark}
            </span>
          ) : (
            <button
              type="button"
              className="knot"
              data-mode={mode}
              key={key}
              aria-label={"Step " + step + ", level " + level + ". " + mode}
              style={style}
              onClick={() => toggle(knot, rule)}
            >
              {mark}
            </button>
          )
        })}
      </div>
      {!poster && (
        <>
          <div className="adjust">
            <span>Tap a knot to change its rule.</span>
            <div className="row">
              <button
                type="button"
                onClick={() =>
                  set([
                    { step: 4, level: 4, mode: "Must pass" },
                    { step: 8, level: -4, mode: "Must pass" },
                  ])
                }
              >
                Conflict
              </button>
              <button type="button" onClick={() => set([])}>
                Clear
              </button>
            </div>
          </div>
          <Report count={live.length} />
        </>
      )}
    </figure>
  )
}
