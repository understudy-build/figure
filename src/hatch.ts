import { commands, type Curve } from "./curve.ts"
import { positive, turn, type Point } from "./geometry.ts"
import { stroke } from "./marks.ts"
import { outlines } from "./outline.ts"
import { attributes, type Mark, type Style } from "./svg.ts"

// Chords along an arc or a Bézier. A circle strays under a hundredth of its radius from them.
const steps = 24
const short = (value: number) => Math.round(value * 100) / 100

/**
 * Line a region with evenly spaced strokes, as drafting marks a section. The lines are geometry
 * cut to the outline, not a pattern behind a clip, so they measure, export and plot like any other
 * path. An outline inside another is a hole. Every region lined at one pitch and angle shares its
 * rows, so neighbors line up.
 */
export function hatch(
  outline: string | Curve,
  {
    pitch = 5,
    angle = -turn / 8,
    ...style
  }: Style & {
    /** Distance between lines. */
    pitch?: number
    /** Direction of the lines in radians, clockwise from the x axis. They rise to the right unless set. */
    angle?: number
  } = {},
): Mark {
  positive(pitch, "pitch")
  if (!Number.isFinite(angle)) throw new RangeError("Expected a finite angle")
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  // Turned so the lines run level. Each side is [x0, y0, x1, y1] with y0 below y1.
  const sides: (readonly [number, number, number, number])[] = []
  let low = Infinity,
    high = -Infinity
  for (const pieces of outlines(typeof outline === "string" ? outline : commands(outline))) {
    const loop = [pieces[0]!.at(0)]
      .concat(
        pieces.flatMap((piece) =>
          piece.straight
            ? [piece.at(1)]
            : Array.from({ length: steps }, (_, i) => piece.at((i + 1) / steps)),
        ),
      )
      .map(([x, y]): Point => [x * cos + y * sin, y * cos - x * sin])
    let [px, py] = loop.at(-1)!
    for (const [x, y] of loop) {
      if (y !== py) sides.push(y > py ? [px, py, x, y] : [x, y, px, py])
      low = Math.min(low, y)
      high = Math.max(high, y)
      px = x
      py = y
    }
  }
  // Beyond the safe integer range, incrementing the row can stall forever.
  const first = Math.ceil(low / pitch)
  const end = Math.ceil(high / pitch)
  if (
    sides.length &&
    (!Number.isSafeInteger(first) || !Number.isSafeInteger(end) || end - first > 1_000_000)
  )
    throw new RangeError(
      "Hatch rows exceed the drawing limit. Increase pitch or reduce the outline",
    )
  let d = ""
  for (let row = first; row < end; row++) {
    const y = row * pitch
    const crossings: number[] = []
    // A row through a corner counts the side above it only, so it enters or leaves once.
    for (const [x0, y0, x1, y1] of sides)
      if (y0 <= y && y < y1) crossings.push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0))
    crossings.sort((a, b) => a - b)
    for (let i = 1; i < crossings.length; i += 2) {
      const from = crossings[i - 1]!,
        to = crossings[i]!
      if (to - from < 0.01) continue
      const at = (x: number) => short(x * cos - y * sin) + " " + short(x * sin + y * cos)
      d += "M" + at(from) + "L" + at(to)
    }
  }
  return stroke(d, attributes(style))
}
