// oxlint-disable-next-line import/no-unassigned-import -- The hues below are defined there.
import "./data.css"

/** Hues for series that a tone cannot tell apart. `var(--accent)` is the fifth. */
export const hue = {
  blue: "var(--blue)",
  orange: "var(--orange)",
  green: "var(--green)",
  gold: "var(--gold)",
} as const

type Span = readonly [from: number, to: number]

/** Map a span of values onto a span of positions, in a straight line. */
export function linear([d0, d1]: Span, [r0, r1]: Span): (value: number) => number {
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0)
}

/** Round values across a span, about `target` of them, on a step of 1, 2 or 5 times a power of ten. */
export function ticks([low, high]: Span, target = 5): number[] {
  const rough = (high - low) / target
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = power * ([1, 2, 5].find((m) => m * power >= rough) ?? 10)
  const out: number[] = []
  for (let i = Math.ceil(low / step - 1e-9); i * step <= high + step * 1e-9; i++)
    out.push(Math.round(i * step * 1e9) / 1e9)
  return out
}

/** A whole number with a thin space between thousands, as a drawing letters it. */
export function count(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, "\u2009")
}

const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")
/** The short name of a month. January is 1. */
export const month = (number: number): string => names[number - 1]!
