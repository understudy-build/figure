import { stroke } from "../marks.ts"
import type { Mark } from "../svg.ts"
import type { Lens } from "./camera.ts"
import type { Covers } from "./cover.ts"
import type { Fade } from "./fade.ts"
import { short, trace } from "./trace.ts"

export type Line =
  | "hatch"
  | "dot"
  | "hidden"
  | "phantom"
  | "crease"
  | "wire"
  | "outline"
  | "section"

const lines: Record<Line, { weight: number; opacity?: number; dash?: string }> = {
  hatch: { weight: 0.45, opacity: 0.75 },
  dot: { weight: 1.1, opacity: 0.75 },
  hidden: { weight: 0.7, opacity: 0.6, dash: "3 3" },
  crease: { weight: 0.75 },
  outline: { weight: 1.3 },
  section: { weight: 1.7 },
  wire: { weight: 0.9 },
  phantom: { weight: 0.7, dash: "10 3 2 3 2 3", opacity: 0.8 },
}
/** From the bottom of a part to the top. */
const order: readonly Line[] = [
  "hatch",
  "dot",
  "hidden",
  "phantom",
  "crease",
  "wire",
  "outline",
  "section",
]

// Pixels under which a line, or a gap in one, is left out.
const speck = 0.35

const round = (value: number) => Math.round(value * 1000) / 1000

/** Draws the lines of one part, keeping what the eye can see of each. */
export class Pen {
  /** Both ends of the next line, in the model. */
  readonly ends: Float64Array = new Float64Array(6)
  /** Runs of x, y, x, y by kind of line, and by step where lines fade. */
  readonly #strokes = new Map<Line, number[][]>()
  readonly #lens: Lens
  readonly #eye: Covers
  readonly #fade: Fade | undefined
  /** Also draw what is covered, dashed. */
  readonly #hidden: boolean

  constructor(
    lens: Lens,
    { eye, fade, hidden }: { eye: Covers; fade: Fade | undefined; hidden: boolean },
  ) {
    this.#lens = lens
    this.#eye = eye
    this.#fade = fade
    this.#hidden = hidden
  }

  /** Draw the line between ends, wherever it is in front of the lens. */
  model(kind: Line, { turned = false }: { turned?: boolean } = {}): void {
    const { ends } = this,
      lens = this.#lens
    if (lens.deep) {
      const a = lens.clearance(ends, 0),
        b = lens.clearance(ends, 3)
      if (a <= 0 && b <= 0) return
      if (a <= 0) clip(ends, { at: 0, t: (a / (a - b)) * 1.0001 })
      else if (b <= 0) clip(ends, { at: 3, t: 1 - (a / (a - b)) * 0.9999 })
    }
    lens.see(ends, { to: this.#eye.line, count: 2 })
    this.page(kind, turned)
  }

  /** Draw the line the eye is looking at. A turned line is on the far side, so it is all hidden. */
  page(kind: Line, turned: boolean): void {
    const eye = this.#eye,
      { line } = eye
    const dx = line[3]! - line[0]!,
      dy = line[4]! - line[1]!
    const length = Math.sqrt(dx * dx + dy * dy)
    // A line seen end on is a point, which round caps would turn into a dot.
    if (length < 0.01) return
    if (turned) {
      this.#ink("hidden", 0, 1)
      return
    }
    const n = eye.show(speck / length),
      { spans } = eye
    for (let i = 0; i < n; i++) this.#ink(kind, spans[i * 2]!, spans[i * 2 + 1]!)
    if (!this.#hidden) return
    let at = 0
    for (let i = 0; i < n; i++) {
      if (spans[i * 2]! > at) this.#ink("hidden", at, spans[i * 2]!)
      at = spans[i * 2 + 1]!
    }
    if (at < 1) this.#ink("hidden", at, 1)
  }

  /** Draw a dot where the eye is looking. */
  dot(): void {
    this.#ink("dot", 0, 0)
  }

  #ink(kind: Line, from: number, to: number) {
    const { line } = this.#eye
    let steps = this.#strokes.get(kind)
    if (!steps) this.#strokes.set(kind, (steps = []))
    if (this.#fade)
      this.#fade.steps([line[2]!, line[5]!], {
        from,
        to,
        each: (step, start, end) => put((steps[step] ??= []), { line, from: start, to: end }),
      })
    else put((steps[0] ??= []), { line, from, to })
  }

  /** Everything drawn, as one path for each kind of line and step. */
  marks({ weight: scale, dash: dashed }: { weight: number; dash: string | undefined }): Mark[] {
    const fade = this.#fade
    return order.flatMap((kind) => {
      const steps = this.#strokes.get(kind)
      if (!steps) return []
      const { weight, opacity, dash }: { weight: number; opacity?: number; dash?: string } =
        lines[kind]
      const dashes = (kind === "wire" ? dashed : undefined) ?? dash
      return steps.flatMap((segments, step) => {
        const d =
          kind === "dot"
            ? spots(segments)
            : trace(segments, { least: kind === "hatch" ? 2 : speck })
        if (!d) return []
        const lighter = fade ? fade.opacity(step) : 1
        const thinner = fade ? fade.weight(step) : 1
        return [
          stroke(d, {
            // Firefox only accepts a product here when it carries a unit.
            "stroke-width":
              "calc(var(--fig-weight, 1) * " + round(weight * scale * thinner) + "px)",
            ...((opacity !== undefined || lighter < 1) && {
              opacity: round((opacity ?? 1) * lighter),
            }),
            ...(dashes && { "stroke-dasharray": dashes }),
          }),
        ]
      })
    })
  }
}

/** Move the end at an index a fraction of the way toward the other one. */
function clip(ends: Float64Array, { at, t }: { at: 0 | 3; t: number }) {
  for (let i = at; i < at + 3; i++) ends[i]! += (ends[(i + 3) % 6]! - ends[i]!) * t
}

function put(list: number[], { line, from, to }: { line: Float64Array; from: number; to: number }) {
  const x = line[0]!,
    y = line[1]!
  const dx = line[3]! - x,
    dy = line[4]! - y
  list.push(x + dx * from, y + dy * from, x + dx * to, y + dy * to)
}

/** Round caps turn a path that stays in place into a dot. */
function spots(points: readonly number[]): string {
  let d = ""
  for (let i = 0; i < points.length; i += 4)
    d += "M" + short(points[i]!) + " " + short(points[i + 1]!) + "h0"
  return d
}
