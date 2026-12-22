const cents = Array.from({ length: 100 }, (_, i) =>
  i === 0 ? "" : "." + (i % 10 ? String(i).padStart(2, "0") : i / 10),
)

/** A page coordinate to two decimals. Writes the same digits as a number would, in a third of the time. */
export function short(value: number): string {
  const all = Math.round(value * 100)
  const size = Math.abs(all)
  // Beyond exact integers the cents mean nothing. NaN lands here too.
  if (!(size < 1e15)) return String(all / 100)
  const whole = Math.floor(size / 100)
  return (all < 0 ? "-" : "") + whole + cents[size - whole * 100]!
}

// Ends closer than this many parts of a pixel touch.
const grid = 50

/**
 * Path data for loose segments, stored as runs of x, y, x, y. Segments that touch become one
 * stroke, so dashes run on around corners and joins stay round. Strokes under the least length
 * are left out.
 */
export function trace(segments: readonly number[], { least }: { least: number }): string {
  const count = segments.length / 4
  // End e of segment i is number i * 2 + e. Ends that touch share a place, found by open addressing.
  const size = 2 << (32 - Math.clz32(count * 2))
  const slots = new Int32Array(size)
  const keys = new Float64Array(count * 2)
  const places = new Int32Array(count * 2)
  // How many ends meet at a place, and the sum of the first two, which gives one from the other.
  const meets = new Int32Array(count * 2),
    sums = new Int32Array(count * 2)
  let known = 0
  for (let end = 0; end < count * 2; end++) {
    const x = Math.round(segments[end * 2]! * grid),
      y = Math.round(segments[end * 2 + 1]! * grid)
    const key = x * 4194304 + y
    let slot = (Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b)) >>> 0
    slot = (slot ^ (slot >>> 15)) & (size - 1)
    while (slots[slot] && keys[slots[slot]! - 1] !== key) slot = (slot + 1) & (size - 1)
    if (!slots[slot]) {
      keys[known] = key
      slots[slot] = ++known
    }
    const place = slots[slot]! - 1
    places[end] = place
    if (meets[place]!++ < 2) sums[place]! += end
  }
  const used = new Uint8Array(count)
  let d = ""
  const follow = (first: number) => {
    let end = first,
      x = segments[end * 2]!,
      y = segments[end * 2 + 1]!
    let length = 0,
      stroke = "M" + short(x) + " " + short(y)
    for (;;) {
      used[end >> 1] = 1
      const far = end ^ 1
      const u = segments[far * 2]!,
        v = segments[far * 2 + 1]!
      stroke += "L" + short(u) + " " + short(v)
      length += Math.sqrt((u - x) * (u - x) + (v - y) * (v - y))
      const place = places[far]!
      // Stop at a junction. Which branch continues there is arbitrary and would flicker.
      if (meets[place] !== 2) break
      const next = sums[place]! - far
      if (used[next >> 1]) break
      end = next
      x = segments[end * 2]!
      y = segments[end * 2 + 1]!
    }
    if (length >= least) d += stroke
  }
  for (let end = 0; end < count * 2; end++)
    if (!used[end >> 1] && meets[places[end]!] !== 2) follow(end)
  for (let i = 0; i < count; i++) if (!used[i]) follow(i * 2)
  return d
}
