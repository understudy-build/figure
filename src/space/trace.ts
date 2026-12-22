const cents = Array.from({ length: 100 }, (_, i) => String(i / 100).slice(1))

/** A page coordinate to two decimals. Writes the same digits as a number would, in a third of the time. */
export function short(value: number): string {
  const all = Math.round(value * 100)
  const size = Math.abs(all)
  // Beyond exact integers the cents mean nothing. NaN lands here too.
  if (!(size < 1e15)) return String(all / 100)
  const whole = Math.floor(size / 100)
  return (all < 0 ? "-" : "") + whole + cents[size - whole * 100]!
}

/** A place on the page, as path data writes it. */
export const spot = (x: number, y: number): string => short(x) + " " + short(y)

// Ends closer than this many parts of a pixel touch.
const grid = 50

/**
 * Path data for loose segments, stored as runs of x, y, x, y. Segments that touch become one
 * stroke, so dashes run on around corners and joins stay round. Strokes under the least length
 * are left out.
 */
export function trace(segments: readonly number[], { least }: { least: number }): string {
  const ends = segments.length / 2
  // End e of segment i is number i * 2 + e. Ends that touch share a place, found by open addressing.
  const size = 2 << (32 - Math.clz32(ends))
  const slots = new Int32Array(size)
  const keys = new Float64Array(ends)
  // One-based partner at a two-way join, zero for a loose end, negative at a junction.
  const partner = new Int32Array(ends)
  for (let end = 0; end < ends; end++) {
    const x = Math.round(segments[end * 2]! * grid),
      y = Math.round(segments[end * 2 + 1]! * grid)
    const key = x * 4194304 + y
    let slot = (Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b)) >>> 0
    slot = (slot ^ (slot >>> 15)) & (size - 1)
    while (slots[slot] && keys[slots[slot]! - 1] !== key) slot = (slot + 1) & (size - 1)
    const first = slots[slot]! - 1
    if (first < 0) {
      keys[end] = key
      slots[slot] = end + 1
    } else {
      const other = partner[first]!
      if (!other) {
        partner[first] = end + 1
        partner[end] = first + 1
      } else if (other > 0) {
        // A third end breaks the join. Picking a branch would flicker.
        partner[first] = partner[other - 1] = -1
      }
    }
  }
  const used = new Int32Array(ends / 2)
  let d = ""
  const follow = (first: number) => {
    let end = first,
      length = 0
    let stroke = "M" + spot(segments[end * 2]!, segments[end * 2 + 1]!)
    for (;;) {
      const x = segments[end * 2]!,
        y = segments[end * 2 + 1]!
      used[end >> 1] = 1
      const far = end ^ 1
      const u = segments[far * 2]!,
        v = segments[far * 2 + 1]!
      stroke += "L" + spot(u, v)
      length += Math.sqrt((u - x) * (u - x) + (v - y) * (v - y))
      end = partner[far]! - 1
      if (end < 0 || used[end >> 1]) break
    }
    if (length >= least) d += stroke
  }
  for (let end = 0; end < ends; end++) if (!used[end >> 1] && partner[end]! <= 0) follow(end)
  for (let i = 0; i < used.length; i++) if (!used[i]) follow(i * 2)
  return d
}
