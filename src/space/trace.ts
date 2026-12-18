const place = (x: number, y: number) => Math.round(x * 50) * 4194304 + Math.round(y * 50)
export const short = (value: number) => Math.round(value * 100) / 100

/**
 * Path data for loose segments, stored as runs of x, y, x, y. Segments that touch become one
 * stroke, so dashes run on around corners and joins stay round. Strokes under the least length
 * are left out.
 */
export function trace(segments: readonly number[], { least }: { least: number }): string {
  const count = segments.length / 4
  const touching = new Map<number, number[]>()
  const ends = (i: number, end: number) =>
    place(segments[i * 4 + end * 2]!, segments[i * 4 + end * 2 + 1]!)
  for (let i = 0; i < count; i++)
    for (const end of [0, 1]) {
      const key = ends(i, end)
      const list = touching.get(key)
      if (list) list.push(i * 2 + end)
      else touching.set(key, [i * 2 + end])
    }
  const used = new Uint8Array(count)
  let d = ""
  const follow = (first: number, from: number) => {
    let i = first,
      end = from
    let length = 0,
      stroke = "M" + short(segments[i * 4 + end * 2]!) + " " + short(segments[i * 4 + end * 2 + 1]!)
    for (;;) {
      used[i] = 1
      const far = 1 - end
      const x = segments[i * 4 + far * 2]!,
        y = segments[i * 4 + far * 2 + 1]!
      stroke += "L" + short(x) + " " + short(y)
      length += Math.hypot(x - segments[i * 4 + end * 2]!, y - segments[i * 4 + end * 2 + 1]!)
      const list = touching.get(ends(i, far))!
      // Stop at a junction. Which branch continues there is arbitrary and would flicker.
      if (list.length !== 2) break
      const next = list[0]! >> 1 === i ? list[1]! : list[0]!
      if (used[next >> 1]) break
      i = next >> 1
      end = next & 1
    }
    if (length >= least) d += stroke
  }
  for (let i = 0; i < count; i++)
    for (const end of [0, 1])
      if (!used[i] && touching.get(ends(i, end))!.length !== 2) follow(i, end)
  for (let i = 0; i < count; i++) if (!used[i]) follow(i, 0)
  return d
}
