import type { Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"
import type { Solid } from "./solid.ts"
import { split, type Loop } from "./split.ts"
import { cross, dot, minus, unit } from "./vector.ts"

export type Cover = {
  xs: Float64Array
  ys: Float64Array
  /** Where each loop ends in xs and ys. */
  ends: number[]
  /** Nearness over the face is a * x + b * y + c. */
  a: number
  b: number
  c: number
  nearest: number
  box: [x0: number, y0: number, x1: number, y1: number]
  stamp: number
}
export type Interval = [from: number, to: number]

/** Keep the part of a face that is in front of the lens. */
function inFront(loops: readonly Loop[], camera: Camera): readonly Loop[] {
  if (loops.every((loop) => loop.every((p) => camera.clearance(p) > 0))) return loops
  const [a, b, c] = loops[0]!
  const normal = unit(cross(minus(b!, a!), minus(c!, a!)))
  return split(loops, { height: camera.clearance, along: cross(normal, camera.out) }).above
}

/** A test costs one step per corner, so break large faces into pieces that few lines meet. */
function pieces(loops: readonly Loop[], depth = 0): (readonly Loop[])[] {
  const size = loops.reduce((sum, loop) => sum + loop.length, 0)
  if (size <= 20 || depth > 8) return [loops]
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const loop of loops)
    for (const [x, y] of loop) {
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  const wide = right - left > bottom - top
  const middle = wide ? (left + right) / 2 : (top + bottom) / 2
  const { below, above } = split(loops, {
    height: ([x, y]) => (wide ? x : y) - middle,
    along: wide ? [0, 1, 0] : [1, 0, 0],
  })
  return [below, above].flatMap((half) => (half.length ? pieces(half, depth + 1) : []))
}

/** Fit a plane through projected points with Newell's sums. */
export function fit(loops: readonly Loop[]): Pick<Cover, "a" | "b" | "c"> | undefined {
  let nx = 0,
    ny = 0,
    nz = 0,
    mx = 0,
    my = 0,
    mw = 0,
    size = 0
  for (const loop of loops) {
    let [px, py, pw] = loop.at(-1)!
    for (const [x, y, w] of loop) {
      nx += (py - y) * (pw + w)
      ny += (pw - w) * (px + x)
      nz += (px - x) * (py + y)
      mx += x
      my += y
      mw += w
      px = x
      py = y
      pw = w
    }
    size += loop.length
  }
  // A face seen edge on covers nothing.
  if (Math.abs(nz) < 1e-6) return undefined
  const a = -nx / nz,
    b = -ny / nz
  return { a, b, c: (mw - a * mx - b * my) / size }
}

function cover(loops: readonly Loop[], plane: Pick<Cover, "a" | "b" | "c">): Cover {
  const size = loops.reduce((sum, loop) => sum + loop.length, 0)
  const xs = new Float64Array(size),
    ys = new Float64Array(size)
  const ends: number[] = []
  const box: Cover["box"] = [Infinity, Infinity, -Infinity, -Infinity]
  let i = 0,
    nearest = -Infinity
  for (const loop of loops) {
    for (const [x, y, w] of loop) {
      xs[i] = x
      ys[i++] = y
      box[0] = Math.min(box[0], x)
      box[1] = Math.min(box[1], y)
      box[2] = Math.max(box[2], x)
      box[3] = Math.max(box[3], y)
      nearest = Math.max(nearest, w)
    }
    ends.push(i)
  }
  return { xs, ys, ends, ...plane, nearest, box, stamp: 0 }
}

export type Covers = {
  /** The parts of a segment that some face hides, as sorted fractions of its drawn length. */
  readonly hidden: (a: Point3, b: Point3) => Interval[]
  /** Every face whose bounds meet a box on the page. */
  readonly within: (box: Cover["box"]) => Cover[]
}

/** The parts of 0 to 1 outside sorted intervals, ignoring slivers too small to see. */
export function outside(intervals: readonly Interval[], gap: number): Interval[] {
  if (!intervals.length) return [[0, 1]]
  const out: Interval[] = []
  let at = 0
  const keep = (from: number, to: number) => {
    // Drop short lines before closing short gaps, or a short hidden line would reappear.
    if (to - from <= gap) return
    const last = out.at(-1)
    if (last && from - last[1] < gap) last[1] = to
    else out.push([from, to])
  }
  for (const [from, to] of intervals) {
    keep(at, from)
    at = Math.max(at, to)
  }
  keep(at, 1)
  return out
}

/** Index every face that can hide something, as seen by one camera. */
export function covers(
  solids: readonly Solid[],
  { camera, tolerance }: { camera: Camera; tolerance: number },
): Covers {
  const faces: Cover[] = []
  for (const { points, faces: list, closed } of solids)
    for (const { loops, normal } of list) {
      if (closed && dot(normal, camera.toEye(points[loops[0]![0]!]!)) <= 0) continue
      const flat = inFront(
        loops.map((loop) => loop.map((i) => points[i]!)),
        camera,
      ).map((loop) => loop.map(camera.see))
      const plane = fit(flat)
      if (plane) for (const piece of pieces(flat)) faces.push(cover(piece, plane))
    }
  // Each cell lists its nearest faces first, so a search stops at the first one behind the line.
  faces.sort((a, b) => b.nearest - a.nearest)
  const left = Math.min(...faces.map(({ box }) => box[0])),
    top = Math.min(...faces.map(({ box }) => box[1]))
  const width = Math.max(...faces.map(({ box }) => box[2])) - left || 1,
    height = Math.max(...faces.map(({ box }) => box[3])) - top || 1
  const cells = Math.max(1, Math.min(72, Math.ceil(Math.sqrt(faces.length))))
  const grid: Cover[][] = Array.from({ length: cells * cells }, () => [])
  const cell = (value: number, size: number) =>
    Math.max(0, Math.min(cells - 1, Math.floor((value / size) * cells)))
  const visit = ([ax, ay, bx, by]: Cover["box"], each: (faces: Cover[]) => void) => {
    const right = cell(bx - left, width),
      bottom = cell(by - top, height)
    for (let y = cell(ay - top, height); y <= bottom; y++)
      for (let x = cell(ax - left, width); x <= right; x++) each(grid[y * cells + x]!)
  }
  for (const face of faces) visit(face.box, (list) => list.push(face))

  let stamp = 0
  const crossings: number[] = []
  /** Add what one face hides. True once nothing is left to hide. */
  function hide(face: Cover, [ax, ay, aw]: Point3, [bx, by, bw]: Point3, out: Interval[]): boolean {
    // Nearness is a ratio under perspective, so a fixed depth shrinks with its square.
    const slack = camera.distance < Infinity ? (tolerance * aw * bw) / camera.distance : tolerance
    const da = face.a * ax + face.b * ay + face.c - aw - slack
    const db = face.a * bx + face.b * by + face.c - bw - slack
    if (da <= 0 && db <= 0) return false
    const from = da <= 0 ? da / (da - db) : 0,
      to = db <= 0 ? da / (da - db) : 1
    const dx = bx - ax,
      dy = by - ay
    const squared = dx * dx + dy * dy
    const { xs, ys, ends } = face
    crossings.length = 0
    let start = 0
    for (const end of ends) {
      let px = xs[end - 1]! - ax,
        py = ys[end - 1]! - ay
      let before = px * dy - py * dx
      for (let i = start; i < end; i++) {
        const x = xs[i]! - ax,
          y = ys[i]! - ay
        const side = x * dy - y * dx
        if (side > 0 !== before > 0) {
          const t = before / (before - side)
          crossings.push(((px + (x - px) * t) * dx + (py + (y - py) * t) * dy) / squared)
        }
        px = x
        py = y
        before = side
      }
      start = end
    }
    // Nearly every face is convex and crossed twice, where a full sort costs more than the test.
    if (crossings.length === 2 && crossings[0]! > crossings[1]!) crossings.reverse()
    else if (crossings.length > 2) crossings.sort((p, q) => p - q)
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const lo = Math.max(from, crossings[i]!),
        hi = Math.min(to, crossings[i + 1]!)
      if (hi > lo) out.push([lo, hi])
      if (lo === 0 && hi === 1) return true
    }
    return false
  }
  return {
    within(box) {
      const found: Cover[] = []
      if (!faces.length) return found
      stamp++
      visit(box, (list) => {
        for (const face of list) {
          if (face.stamp === stamp) continue
          face.stamp = stamp
          const [x0, y0, x1, y1] = face.box
          if (x0 <= box[2] && x1 >= box[0] && y0 <= box[3] && y1 >= box[1]) found.push(face)
        }
      })
      return found
    },
    hidden(a, b) {
      const out: Interval[] = []
      if (!faces.length || Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) return out
      const box: Cover["box"] = [
        Math.min(a[0], b[0]),
        Math.min(a[1], b[1]),
        Math.max(a[0], b[0]),
        Math.max(a[1], b[1]),
      ]
      const farthest = Math.min(a[2], b[2])
      stamp++
      let done = false
      visit(box, (list) => {
        for (const face of list) {
          if (done) return
          if (face.nearest <= farthest) break
          if (face.stamp === stamp) continue
          face.stamp = stamp
          const [x0, y0, x1, y1] = face.box
          if (x0 <= box[2] && x1 >= box[0] && y0 <= box[3] && y1 >= box[1])
            done = hide(face, a, b, out)
        }
      })
      if (out.length > 1) out.sort((p, q) => p[0] - q[0])
      const merged: Interval[] = []
      for (const [from, to] of out) {
        const last = merged.at(-1)
        if (last && from <= last[1] + 1e-9) last[1] = Math.max(last[1], to)
        else merged.push([from, to])
      }
      return merged
    },
  }
}
