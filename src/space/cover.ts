import type { Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"
import type { Solid } from "./solid.ts"
import { split, type Loop } from "./split.ts"
import { cross, dot, minus, unit } from "./vector.ts"

export type Box = [x0: number, y0: number, x1: number, y1: number]
/** One face as a camera sees it. */
export type Cover = {
  xs: Float64Array
  ys: Float64Array
  /** Where each loop ends in xs and ys. */
  ends: number[]
  /** Nearness over the face is a * x + b * y + c. */
  a: number
  b: number
  c: number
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

/**
 * Every face that can hide something, flattened to screen space. Corners of all faces share xs,
 * ys and ws; a face's loops end at the indices in ends from its first loop to its last.
 */
type Faces = {
  xs: number[]
  ys: number[]
  /** Nearness at each corner. */
  ws: number[]
  ends: number[]
  /** Eight numbers per face: plane a, b, c with nearness a * x + b * y + c, nearest, box. */
  planes: number[]
  /** Where each face's loops end in ends. */
  loops: number[]
}

/** Project each point once, then fit a plane to each face with Newell's sums. */
function flatten(solids: readonly Solid[], camera: Camera): Faces {
  const faces: Faces = { xs: [], ys: [], ws: [], ends: [], planes: [], loops: [] }
  const { xs, ys, ws, ends, planes } = faces
  const corners = (loops: readonly Loop[]) => {
    for (const loop of loops) {
      for (const [x, y, w] of loop) {
        xs.push(x)
        ys.push(y)
        ws.push(w)
      }
      ends.push(xs.length)
    }
  }
  const close = (start: number, a: number, b: number, c: number) => {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      nearest = -Infinity
    for (let i = start; i < xs.length; i++) {
      x0 = Math.min(x0, xs[i]!)
      y0 = Math.min(y0, ys[i]!)
      x1 = Math.max(x1, xs[i]!)
      y1 = Math.max(y1, ys[i]!)
      nearest = Math.max(nearest, ws[i]!)
    }
    planes.push(a, b, c, nearest, x0, y0, x1, y1)
    faces.loops.push(ends.length)
  }
  const drop = (start: number, loops: number) => {
    xs.length = ys.length = ws.length = start
    ends.length = loops
  }
  for (const { points, faces: list, closed } of solids) {
    // 0: not seen yet, 1: projected into seen, 2: behind the lens.
    const state = new Uint8Array(points.length)
    const seen = new Float64Array(points.length * 3)
    const look = (i: number) => {
      if (!state[i]) {
        const point = points[i]!
        state[i] = camera.clearance(point) > 0 ? 1 : 2
        if (state[i] === 1) {
          const [x, y, w] = camera.see(point)
          seen[i * 3] = x
          seen[i * 3 + 1] = y
          seen[i * 3 + 2] = w
        }
      }
      return state[i]
    }
    for (const { loops, normal } of list) {
      if (closed && dot(normal, camera.toEye(points[loops[0]![0]!]!)) <= 0) continue
      const start = xs.length,
        first = ends.length
      let clear = true
      for (const loop of loops) for (const i of loop) if (look(i) === 2) clear = false
      if (clear)
        for (const loop of loops) {
          for (const i of loop) {
            xs.push(seen[i * 3]!)
            ys.push(seen[i * 3 + 1]!)
            ws.push(seen[i * 3 + 2]!)
          }
          ends.push(xs.length)
        }
      else
        corners(
          inFront(
            loops.map((loop) => loop.map((i) => points[i]!)),
            camera,
          ).map((loop) => loop.map(camera.see)),
        )
      let nx = 0,
        ny = 0,
        nz = 0,
        mx = 0,
        my = 0,
        mw = 0,
        from = start
      for (let e = first; e < ends.length; e++) {
        const to = ends[e]!
        let px = xs[to - 1]!,
          py = ys[to - 1]!,
          pw = ws[to - 1]!
        for (let i = from; i < to; i++) {
          const x = xs[i]!,
            y = ys[i]!,
            w = ws[i]!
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
        from = to
      }
      // A face seen edge on covers nothing.
      if (Math.abs(nz) < 1e-6) {
        drop(start, first)
        continue
      }
      const size = xs.length - start
      const a = -nx / nz,
        b = -ny / nz
      const c = (mw - a * mx - b * my) / size
      if (size <= 20) {
        close(start, a, b, c)
        continue
      }
      const flat: Point3[][] = []
      for (let e = first, i = start; e < ends.length; e++) {
        const loop: Point3[] = []
        for (; i < ends[e]!; i++) loop.push([xs[i]!, ys[i]!, ws[i]!])
        flat.push(loop)
      }
      drop(start, first)
      for (const piece of pieces(flat)) {
        const begin = xs.length
        corners(piece)
        close(begin, a, b, c)
      }
    }
  }
  return faces
}

export type Covers = {
  /** The parts of a segment that some face hides, as sorted fractions of its drawn length. */
  readonly hidden: (a: Point3, b: Point3) => Interval[]
  /** Every face whose bounds meet a box on the page. */
  readonly within: (box: Box) => Cover[]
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
  const flat = flatten(solids, camera)
  const { ends, planes, loops } = flat
  const count = loops.length
  const xs = Float64Array.from(flat.xs),
    ys = Float64Array.from(flat.ys)
  // Each cell lists its nearest faces first, so a search stops at the first one behind the line.
  const order = Array.from({ length: count }, (_, f) => f).toSorted(
    (f, g) => planes[g * 8 + 3]! - planes[f * 8 + 3]!,
  )
  const faces = new Float64Array(count * 8)
  // Face f has the loops that end at ends[starts[f]] up to ends[stops[f]].
  const starts = new Int32Array(count),
    stops = new Int32Array(count)
  order.forEach((source, f) => {
    for (let k = 0; k < 8; k++) faces[f * 8 + k] = planes[source * 8 + k]!
    starts[f] = source ? loops[source - 1]! : 0
    stops[f] = loops[source]!
  })
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (let f = 0; f < count; f++) {
    left = Math.min(left, faces[f * 8 + 4]!)
    top = Math.min(top, faces[f * 8 + 5]!)
    right = Math.max(right, faces[f * 8 + 6]!)
    bottom = Math.max(bottom, faces[f * 8 + 7]!)
  }
  const width = right - left || 1,
    height = bottom - top || 1
  const cells = Math.max(1, Math.min(72, Math.ceil(Math.sqrt(count))))
  const cell = (value: number, size: number) =>
    Math.max(0, Math.min(cells - 1, Math.floor((value / size) * cells)))
  // Cell k lists faces from grid[offsets[k]] up to grid[offsets[k + 1]].
  const offsets = new Int32Array(cells * cells + 1)
  let grid = new Int32Array(0)
  // Count the faces in each cell, then file them.
  for (const pass of [0, 1]) {
    const fill = offsets.slice(0, -1)
    for (let f = 0; f < count; f++) {
      const x0 = cell(faces[f * 8 + 4]! - left, width),
        x1 = cell(faces[f * 8 + 6]! - left, width),
        y1 = cell(faces[f * 8 + 7]! - top, height)
      for (let y = cell(faces[f * 8 + 5]! - top, height); y <= y1; y++)
        for (let k = y * cells + x0; k <= y * cells + x1; k++)
          if (pass) grid[fill[k]!++] = f
          else offsets[k + 1]!++
    }
    if (pass) break
    for (let k = 0; k < cells * cells; k++) offsets[k + 1]! += offsets[k]!
    grid = new Int32Array(offsets[cells * cells]!)
  }

  const stamps = new Uint32Array(count)
  let stamp = 0
  // A line crosses a face at most once per corner.
  let corners = 0
  for (let f = 0; f < count; f++)
    corners = Math.max(corners, ends[stops[f]! - 1]! - (starts[f] ? ends[starts[f]! - 1]! : 0))
  const crossings = new Float64Array(corners)
  // Hidden spans of the current line as from, to pairs.
  let spans = new Float64Array(64),
    found = 0
  /** Add what face f hides of the line from a to b. True once nothing is left to hide. */
  // oxlint-disable-next-line max-params -- Scalars keep the hottest call free of allocation.
  function hide(f: number, ax: number, ay: number, aw: number, bx: number, by: number, bw: number) {
    // Nearness is a ratio under perspective, so a fixed depth shrinks with its square.
    const slack = camera.distance < Infinity ? (tolerance * aw * bw) / camera.distance : tolerance
    const a = faces[f * 8]!,
      b = faces[f * 8 + 1]!,
      c = faces[f * 8 + 2]!
    const da = a * ax + b * ay + c - aw - slack
    const db = a * bx + b * by + c - bw - slack
    if (da <= 0 && db <= 0) return false
    const near = da <= 0 ? da / (da - db) : 0,
      far = db <= 0 ? da / (da - db) : 1
    const dx = bx - ax,
      dy = by - ay
    const squared = dx * dx + dy * dy
    let n = 0
    const first = starts[f]!
    let start = first ? ends[first - 1]! : 0
    for (let l = first; l < stops[f]!; l++) {
      const end = ends[l]!
      let px = xs[end - 1]! - ax,
        py = ys[end - 1]! - ay
      let before = px * dy - py * dx
      for (let i = start; i < end; i++) {
        const x = xs[i]! - ax,
          y = ys[i]! - ay
        const side = x * dy - y * dx
        if (side > 0 !== before > 0) {
          const t = before / (before - side)
          crossings[n++] = ((px + (x - px) * t) * dx + (py + (y - py) * t) * dy) / squared
        }
        px = x
        py = y
        before = side
      }
      start = end
    }
    // Nearly every face is convex and crossed twice, which insertion sort handles at once.
    for (let i = 1; i < n; i++) {
      const value = crossings[i]!
      let k = i - 1
      for (; k >= 0 && crossings[k]! > value; k--) crossings[k + 1] = crossings[k]!
      crossings[k + 1] = value
    }
    for (let i = 0; i + 1 < n; i += 2) {
      const lo = Math.max(near, crossings[i]!),
        hi = Math.min(far, crossings[i + 1]!)
      if (hi > lo) {
        if (found * 2 === spans.length) {
          const more = new Float64Array(spans.length * 2)
          more.set(spans)
          spans = more
        }
        spans[found * 2] = lo
        spans[found * 2 + 1] = hi
        found++
      }
      if (lo === 0 && hi === 1) return true
    }
    return false
  }
  return {
    within(box) {
      const near: Cover[] = []
      if (!count) return near
      stamp++
      const x0 = cell(box[0] - left, width),
        x1 = cell(box[2] - left, width),
        y1 = cell(box[3] - top, height)
      for (let y = cell(box[1] - top, height); y <= y1; y++)
        for (let k = y * cells + x0; k <= y * cells + x1; k++)
          for (let s = offsets[k]!; s < offsets[k + 1]!; s++) {
            const f = grid[s]!
            if (stamps[f] === stamp) continue
            stamps[f] = stamp
            if (
              faces[f * 8 + 4]! > box[2] ||
              faces[f * 8 + 6]! < box[0] ||
              faces[f * 8 + 5]! > box[3] ||
              faces[f * 8 + 7]! < box[1]
            )
              continue
            const first = starts[f]!
            const from = first ? ends[first - 1]! : 0
            near.push({
              xs: xs.subarray(from, ends[stops[f]! - 1]),
              ys: ys.subarray(from, ends[stops[f]! - 1]),
              ends: ends.slice(first, stops[f]).map((end) => end - from),
              a: faces[f * 8]!,
              b: faces[f * 8 + 1]!,
              c: faces[f * 8 + 2]!,
            })
          }
      return near
    },
    hidden(a, b) {
      const merged: Interval[] = []
      if (!count || Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) return merged
      const x0 = Math.min(a[0], b[0]),
        y0 = Math.min(a[1], b[1]),
        x1 = Math.max(a[0], b[0]),
        y1 = Math.max(a[1], b[1])
      const farthest = Math.min(a[2], b[2])
      const dx = b[0] - a[0],
        dy = b[1] - a[1]
      const row = height / cells
      const xFirst = cell(x0 - left, width),
        xLast = cell(x1 - left, width)
      const yFirst = cell(y0 - top, height),
        yLast = cell(y1 - top, height)
      stamp++
      found = 0
      search: for (let y = yFirst; y <= yLast; y++) {
        // Visit only the cells the line passes through in this row, padded against rounding.
        let first = xFirst,
          final = xLast
        if (yFirst !== yLast) {
          const t0 = (top + y * row - row * 1e-6 - a[1]) / dy,
            t1 = (top + (y + 1) * row + row * 1e-6 - a[1]) / dy
          const u = a[0] + dx * Math.max(0, Math.min(t0, t1)),
            v = a[0] + dx * Math.min(1, Math.max(t0, t1))
          const pad = (width / cells) * 1e-6
          first = Math.max(first, cell(Math.min(u, v) - pad - left, width))
          final = Math.min(final, cell(Math.max(u, v) + pad - left, width))
        }
        for (let k = y * cells + first; k <= y * cells + final; k++)
          for (let s = offsets[k]!; s < offsets[k + 1]!; s++) {
            const f = grid[s]!
            if (faces[f * 8 + 3]! <= farthest) break
            if (stamps[f] === stamp) continue
            stamps[f] = stamp
            if (
              faces[f * 8 + 4]! <= x1 &&
              faces[f * 8 + 6]! >= x0 &&
              faces[f * 8 + 5]! <= y1 &&
              faces[f * 8 + 7]! >= y0 &&
              hide(f, a[0], a[1], a[2], b[0], b[1], b[2])
            )
              break search
          }
      }
      // Few spans: sort them by where they start, in place.
      for (let i = 1; i < found; i++) {
        const from = spans[i * 2]!,
          to = spans[i * 2 + 1]!
        let k = i - 1
        for (; k >= 0 && spans[k * 2]! > from; k--) {
          spans[k * 2 + 2] = spans[k * 2]!
          spans[k * 2 + 3] = spans[k * 2 + 1]!
        }
        spans[k * 2 + 2] = from
        spans[k * 2 + 3] = to
      }
      let last: Interval | undefined
      for (let i = 0; i < found; i++) {
        const from = spans[i * 2]!,
          to = spans[i * 2 + 1]!
        if (last && from <= last[1] + 1e-9) last[1] = Math.max(last[1], to)
        else merged.push((last = [from, to]))
      }
      return merged
    },
  }
}
