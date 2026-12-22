import type { Point3 } from "../geometry.ts"
import { stroke } from "../marks.ts"
import type { Mark } from "../svg.ts"
import type { Camera } from "./camera.ts"
import type { Covers } from "./cover.ts"
import type { Fade } from "./fade.ts"
import { spot, trace } from "./trace.ts"
import { mix } from "./vector.ts"

export type Line =
  | "hatch"
  | "dot"
  | "hidden"
  | "phantom"
  | "crease"
  | "wire"
  | "outline"
  | "section"

/** From the bottom of a part to the top. */
const lines: readonly [kind: Line, weight: number, opacity?: number, dash?: string][] = [
  ["hatch", 0.45, 0.75],
  ["dot", 1.1, 0.75],
  ["hidden", 0.7, 0.6, "3 3"],
  ["phantom", 0.7, 0.8, "10 3 2 3 2 3"],
  ["crease", 0.75],
  ["wire", 0.9],
  ["outline", 1.3],
  ["section", 1.7],
]

// Pixels under which a line, or a gap in one, is left out.
const speck = 0.35

const round = (value: number) => Math.round(value * 1000) / 1000

/** Draws the lines of one part, keeping what the eye can see of each. */
export type Pen = {
  /** Draw a line in the model, wherever it is in front of the lens. */
  readonly draw: (kind: Line, ends: readonly [Point3, Point3]) => void
  /** Draw the line the eye is looking at. A hidden one is dashed all the way. */
  readonly page: (kind: Line) => void
  /** Draw a dot where the eye is looking. */
  readonly dot: () => void
  /** Everything drawn, as one path for each kind of line and step. */
  readonly marks: (weight: number, dash: string | undefined) => Mark[]
}

export function pen(
  camera: Camera,
  {
    eye,
    fade,
    hidden,
  }: {
    eye: Covers
    fade: Fade | undefined
    /** Also draw what is covered, dashed. */
    hidden: boolean
  },
): Pen {
  const { line, spans } = eye
  const write = camera.write(line)
  /** Runs of x, y, x, y by kind of line, and by step where lines fade. */
  const strokes: Partial<Record<Line, number[][]>> = {}
  function ink(kind: Line, from: number, to: number) {
    const steps = (strokes[kind] ??= [])
    const put = (step: number, start: number, end: number) => {
      const x = line[0]!,
        y = line[1]!
      const dx = line[3]! - x,
        dy = line[4]! - y
      const list = (steps[step] ??= [])
      list.push(x + dx * start, y + dy * start, x + dx * end, y + dy * end)
    }
    if (fade) fade.steps([line[2]!, line[5]!], { from, to, each: put })
    else put(0, from, to)
  }
  function page(kind: Line) {
    const dx = line[3]! - line[0]!,
      dy = line[4]! - line[1]!
    const length = Math.sqrt(dx * dx + dy * dy)
    // A line seen end on is a point, which round caps would turn into a dot.
    if (length < 0.01) return
    const n = kind === "hidden" ? 0 : eye.show(speck / length)
    let at = 0
    for (let i = 0; i <= n; i++) {
      const from = i < n ? spans[i * 2]! : 1,
        to = spans[i * 2 + 1]!
      if (hidden && from > at) ink("hidden", at, from)
      if (i < n) ink(kind, from, to)
      at = to
    }
  }
  return {
    page,
    draw(kind, [a, b]) {
      const ca = camera.clearance(a),
        cb = camera.clearance(b)
      if (ca <= 0 && cb <= 0) return
      const t = ca / (ca - cb)
      write(ca <= 0 ? mix(a, b, t * 1.0001) : a, 0)
      write(cb <= 0 ? mix(b, a, 1 - t * 0.9999) : b, 3)
      page(kind)
    },
    dot: () => ink("dot", 0, 0),
    marks: (scale, dashed) =>
      lines.flatMap(
        ([kind, weight, opacity = 1, dash]) =>
          strokes[kind]?.flatMap((segments, step) => {
            let d = ""
            // Round caps turn a path that stays in place into a dot.
            if (kind === "dot")
              for (let i = 0; i < segments.length; i += 4)
                d += "M" + spot(segments[i]!, segments[i + 1]!) + "h0"
            else d = trace(segments, { least: kind === "hatch" ? 2 : speck })
            if (!d) return []
            const [thinner, lighter] = fade ? fade.style(step) : [1, 1],
              dashes = (kind === "wire" && dashed) || dash
            return [
              stroke(d, {
                // Firefox only accepts a product here when it carries a unit.
                "stroke-width":
                  "calc(var(--fig-weight, 1) * " + round(weight * scale * thinner) + "px)",
                ...((opacity < 1 || fade) && { opacity: round(opacity * lighter) }),
                ...(dashes && { "stroke-dasharray": dashes }),
              }),
            ]
          }) ?? [],
      ),
  }
}
