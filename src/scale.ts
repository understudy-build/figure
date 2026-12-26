import { coordinates, polar, positive, turn, type Point } from "./geometry.ts"
import { stroke } from "./marks.ts"
import { attributes, group, type Mark, type Style } from "./svg.ts"

export type Scale = Style & {
  steps: number
  major?: number
  minorLength?: number
  majorLength?: number
} & (
    | { kind: "linear"; from: Point; length: number }
    | { kind: "radial"; center: Point; radius: number; aspect?: number }
  )

/**
 * A linear scale runs right from its first tick to its last, with ticks pointing down.
 * Rotate it with attrs.transform (SVG degrees). A dial closes at its first tick.
 */
export function scale(options: Scale): Mark {
  const { steps, major = 5, minorLength = 5, majorLength = 14 } = options
  if (!Number.isSafeInteger(steps) || steps < 1 || !Number.isSafeInteger(major) || major < 1)
    throw new RangeError("steps and major must be positive integers")
  positive(minorLength, "minorLength")
  positive(majorLength, "majorLength")
  if (options.kind === "linear") positive(options.length, "length")
  else {
    positive(options.radius, "radius")
    positive(options.aspect ?? 1, "aspect")
  }
  const short: string[] = [],
    long: string[] = []
  const count = options.kind === "linear" ? steps + 1 : steps
  for (let i = 0; i < count; i++) {
    const fraction = i / steps
    const tick = (offset: number): Point =>
      options.kind === "linear"
        ? [options.from[0] + fraction * options.length, options.from[1] + offset]
        : polar(options.center, {
            angle: fraction * turn,
            radius: options.radius + offset,
            aspect: options.aspect ?? 1,
          })
    const large = i % major === 0
    const target = large ? long : short
    target.push(
      "M" + coordinates(tick(0)) + "L" + coordinates(tick(large ? majorLength : minorLength)),
    )
  }
  const marks = [stroke(long.join(""))]
  if (short.length) marks.push(stroke(short.join(""), { opacity: 0.55 }))
  const style = Object.entries(options).filter(([key]) => !shape.includes(key))
  return group(marks, attributes(Object.fromEntries(style)))
}

// A scale's shape, in either kind. Whatever else its options hold is its style.
const shape = "kind steps major minorLength majorLength from length center radius aspect".split(" ")
