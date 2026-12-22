import type { Point, Point3 } from "../geometry.ts"
import type { Camera, Lens } from "./camera.ts"
import type { Sight } from "./shape.ts"
import { split, type Loop } from "./split.ts"
import { cross, minus, unit } from "./vector.ts"

export type Box = [x0: number, y0: number, x1: number, y1: number]
/** Nearness over a flat face is a * x + b * y + c. */
export type Plane = { readonly a: number; readonly b: number; readonly c: number }
/** One face as a camera sees it. */
export type Cover = Plane & { readonly loops: readonly (readonly Point[])[] }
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
export function fit(loops: readonly Loop[]): Plane | undefined {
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

/** Numbers kept for each face: plane a, b, c with nearness a * x + b * y + c, nearest, box. */
const stride = 8

/**
 * Every face that can hide something, flattened to screen space. Faces keep the order of the model,
 * where neighbors on the page mostly follow each other. Face f has the loops from loops[f] up to
 * loops[f + 1], and loop l has the corners from ends[l] up to ends[l + 1].
 */
type Faces = {
  count: number
  /** Two numbers for each corner. */
  corners: Float64Array
  ends: Int32Array
  planes: Float64Array
  loops: Int32Array
}

const copied = <T extends Float64Array | Int32Array>(from: T, to: T): T => {
  to.set(from)
  return to
}

/** Gather every face in view and fit a plane to each with Newell's sums. */
function flatten(sights: readonly Sight[], camera: Camera): Faces {
  let room = 0,
    rings = 1,
    count = 0
  for (const { shape } of sights) {
    room += shape.corners.length
    rings += shape.ends.length - 1
    count += shape.count
  }
  // Only a large face broken into pieces outgrows these.
  let corners = new Float64Array(room * 2),
    ws = new Float64Array(room),
    ends = new Int32Array(rings),
    loops = new Int32Array(count + 1),
    planes = new Float64Array(count * stride)
  let size = 0,
    ring = 0,
    face = 0
  /** Make room for one more loop. */
  const reserve = (length: number) => {
    if (ring + 1 === ends.length) ends = copied(ends, new Int32Array(ring * 2 + 16))
    if (size + length <= ws.length) return
    const more = ws.length * 2 + length
    corners = copied(corners, new Float64Array(more * 2))
    ws = copied(ws, new Float64Array(more))
  }
  const append = (piece: readonly Loop[]) => {
    for (const loop of piece) {
      reserve(loop.length)
      for (const [x, y, w] of loop) {
        corners[size * 2] = x
        corners[size * 2 + 1] = y
        ws[size++] = w
      }
      ends[++ring] = size
    }
  }
  const close = (start: number, a: number, b: number, c: number) => {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      nearest = -Infinity
    for (let i = start; i < size; i++) {
      const x = corners[i * 2]!,
        y = corners[i * 2 + 1]!,
        w = ws[i]!
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (w > nearest) nearest = w
    }
    if ((face + 1) * stride > planes.length) {
      planes = copied(planes, new Float64Array(planes.length * 2 + stride))
      loops = copied(loops, new Int32Array(planes.length / stride + 1))
    }
    const at = face * stride
    planes[at] = a
    planes[at + 1] = b
    planes[at + 2] = c
    planes[at + 3] = nearest
    planes[at + 4] = x0
    planes[at + 5] = y0
    planes[at + 6] = x1
    planes[at + 7] = y1
    loops[++face] = ring
  }
  for (const { shape, points, page, front, behind, closed } of sights)
    for (let f = 0; f < shape.count; f++) {
      if (closed && !front[f]) continue
      const start = size,
        first = ring
      let clear = true
      for (let l = shape.loops[f]!; l < shape.loops[f + 1]!; l++) {
        const from = shape.ends[l]!,
          to = shape.ends[l + 1]!
        reserve(to - from)
        for (let k = from; k < to; k++) {
          const i = shape.corners[k]!
          if (behind?.[i]) clear = false
          corners[size * 2] = page[i * 3]!
          corners[size * 2 + 1] = page[i * 3 + 1]!
          ws[size++] = page[i * 3 + 2]!
        }
        ends[++ring] = size
      }
      if (!clear) {
        size = start
        ring = first
        const cut: Point3[][] = []
        for (let l = shape.loops[f]!; l < shape.loops[f + 1]!; l++) {
          const loop: Point3[] = []
          for (let k = shape.ends[l]!; k < shape.ends[l + 1]!; k++) {
            const i = shape.corners[k]! * 3
            loop.push([points[i]!, points[i + 1]!, points[i + 2]!])
          }
          cut.push(loop)
        }
        append(inFront(cut, camera).map((loop) => loop.map(camera.see)))
      }
      let nx = 0,
        ny = 0,
        nz = 0,
        mx = 0,
        my = 0,
        mw = 0,
        from = start
      for (let e = first; e < ring; e++) {
        const to = ends[e + 1]!
        let px = corners[to * 2 - 2]!,
          py = corners[to * 2 - 1]!,
          pw = ws[to - 1]!
        for (let i = from; i < to; i++) {
          const x = corners[i * 2]!,
            y = corners[i * 2 + 1]!,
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
        size = start
        ring = first
        continue
      }
      const length = size - start
      const a = -nx / nz,
        b = -ny / nz
      const c = (mw - a * mx - b * my) / length
      if (length <= 20) {
        close(start, a, b, c)
        continue
      }
      const flat: Point3[][] = []
      for (let e = first, i = start; e < ring; e++) {
        const loop: Point3[] = []
        for (; i < ends[e + 1]!; i++) loop.push([corners[i * 2]!, corners[i * 2 + 1]!, ws[i]!])
        flat.push(loop)
      }
      size = start
      ring = first
      for (const piece of pieces(flat)) {
        const begin = size
        append(piece)
        close(begin, a, b, c)
      }
    }
  return { count: face, corners, ends, planes, loops }
}

/** Faces from nearest to farthest. */
function nearestFirst({ count, planes }: Faces): Float64Array {
  let low = Infinity,
    high = -Infinity
  for (let f = 0; f < count; f++) {
    const nearest = planes[f * stride + 3]!
    low = Math.min(low, nearest)
    high = Math.max(high, nearest)
  }
  // Pack depth and face into one number, which sorts without a callback. Rounding can only swap
  // faces a 2^31st of the scene apart, far inside the tolerance.
  const scale = 2 ** 31 / (high - low || 1)
  const keys = new Float64Array(count)
  for (let f = 0; f < count; f++)
    keys[f] = Math.floor((high - planes[f * stride + 3]!) * scale) * 2 ** 21 + f
  keys.sort()
  for (let f = 0; f < count; f++) keys[f] = keys[f]! % 2 ** 21
  return keys
}

// Cells along each side of the page at most.
const most = 72
/** The cell a position falls in, counted in cells from the edge of the page. */
const cell = (at: number, cells: number) => Math.max(0, Math.min(cells - 1, Math.floor(at)))

/** Every face that can hide something, indexed as one camera sees it. */
export class Covers {
  /** Both ends of the segment to look for, on the page. */
  readonly line: Float64Array = new Float64Array(6)
  /** What the last search found, as sorted from, to pairs in fractions of the drawn length. */
  spans: Float64Array = new Float64Array(64)

  readonly #tolerance: number
  readonly #distance: number
  readonly #count: number
  readonly #corners: Float64Array
  readonly #ends: Int32Array
  readonly #loops: Int32Array
  readonly #planes: Float64Array
  // Cell k lists faces from grid[offsets[k]] up to grid[offsets[k + 1]], nearest first, so a search
  // stops at the first one behind the line.
  readonly #offsets: Int32Array
  readonly #grid: Int32Array
  readonly #cells: number
  readonly #box: Box
  // Cells per pixel.
  readonly #across: number
  readonly #down: number
  // A face in several cells is looked at once per search.
  readonly #stamps: Uint32Array
  #stamp = 0
  readonly #crossings: Float64Array

  constructor(
    sights: readonly Sight[],
    { camera, lens, tolerance }: { camera: Camera; lens: Lens; tolerance: number },
  ) {
    const faces = flatten(sights, camera)
    const { count, corners, ends, planes, loops } = faces
    const order = nearestFirst(faces)
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity,
      longest = 0
    for (let f = 0; f < count; f++) {
      const at = f * stride
      longest = Math.max(longest, ends[loops[f + 1]!]! - ends[loops[f]!]!)
      left = Math.min(left, planes[at + 4]!)
      top = Math.min(top, planes[at + 5]!)
      right = Math.max(right, planes[at + 6]!)
      bottom = Math.max(bottom, planes[at + 7]!)
    }
    const cells = Math.max(1, Math.min(most, Math.ceil(Math.sqrt(count))))
    const across = cells / (right - left || 1),
      down = cells / (bottom - top || 1)
    // Count the faces in each cell, then file them.
    const offsets = new Int32Array(cells * cells + 1),
      reach = new Int32Array(count * 4)
    for (let f = 0; f < count; f++) {
      const at = f * stride
      const x0 = cell((planes[at + 4]! - left) * across, cells),
        y0 = cell((planes[at + 5]! - top) * down, cells),
        x1 = cell((planes[at + 6]! - left) * across, cells),
        y1 = cell((planes[at + 7]! - top) * down, cells)
      reach[f * 4] = x0
      reach[f * 4 + 1] = y0
      reach[f * 4 + 2] = x1
      reach[f * 4 + 3] = y1
      for (let y = y0; y <= y1; y++)
        for (let k = y * cells + x0; k <= y * cells + x1; k++) offsets[k + 1]!++
    }
    for (let k = 0; k < cells * cells; k++) offsets[k + 1]! += offsets[k]!
    const grid = new Int32Array(offsets[cells * cells]!),
      fill = offsets.slice(0, -1)
    for (let n = 0; n < count; n++) {
      const f = order[n]!
      const x0 = reach[f * 4]!,
        x1 = reach[f * 4 + 2]!,
        y1 = reach[f * 4 + 3]!
      for (let y = reach[f * 4 + 1]!; y <= y1; y++)
        for (let k = y * cells + x0; k <= y * cells + x1; k++) grid[fill[k]!++] = f
    }
    this.#tolerance = tolerance
    this.#distance = lens.distance
    this.#count = count
    this.#corners = corners
    this.#ends = ends
    this.#loops = loops
    this.#planes = planes
    this.#offsets = offsets
    this.#grid = grid
    this.#cells = cells
    this.#box = [left, top, right, bottom]
    this.#across = across
    this.#down = down
    this.#stamps = new Uint32Array(count)
    // A line crosses a face at most once per corner.
    this.#crossings = new Float64Array(longest)
  }

  /** Nearness that still counts as touching, for a line between two points this near. */
  #slack(aw: number, bw: number): number {
    // Nearness is a ratio under perspective, so a fixed depth shrinks with its square.
    return this.#distance < Infinity
      ? (this.#tolerance * aw * bw) / this.#distance
      : this.#tolerance
  }

  /** Find the parts of line that some face hides. Returns how many it left in spans. */
  search(): number {
    const { line } = this
    const ax = line[0]!,
      ay = line[1]!,
      aw = line[2]!,
      bx = line[3]!,
      by = line[4]!,
      bw = line[5]!
    const dx = bx - ax,
      dy = by - ay
    const squared = dx * dx + dy * dy
    if (!this.#count || squared < 1e-18) return 0
    const x0 = ax < bx ? ax : bx,
      y0 = ay < by ? ay : by,
      x1 = ax < bx ? bx : ax,
      y1 = ay < by ? by : ay
    const box = this.#box
    const left = box[0],
      top = box[1],
      right = box[2],
      bottom = box[3]
    if (x0 > right || x1 < left || y0 > bottom || y1 < top) return 0
    const farthest = aw < bw ? aw : bw
    const slack = this.#slack(aw, bw)
    const cells = this.#cells,
      across = this.#across,
      down = this.#down
    const xFirst = cell((x0 - left) * across, cells),
      xLast = cell((x1 - left) * across, cells),
      yFirst = cell((y0 - top) * down, cells),
      yLast = cell((y1 - top) * down, cells)
    const corners = this.#corners,
      ends = this.#ends,
      loops = this.#loops,
      planes = this.#planes,
      offsets = this.#offsets,
      grid = this.#grid,
      stamps = this.#stamps,
      crossings = this.#crossings
    const stamp = ++this.#stamp
    let spans = this.spans
    // Hidden spans found so far. Those that join up from the start of the line reach this far, and
    // those that join up to its end come back this far.
    let found = 0,
      reach = 0,
      back = 1
    for (let y = yFirst; y <= yLast; y++) {
      // Visit only the cells the line passes through in this row, padded against rounding.
      let first = xFirst,
        final = xLast
      if (yFirst !== yLast && xFirst !== xLast) {
        const t0 = (top + (y - 1e-6) / down - ay) / dy,
          t1 = (top + (y + 1 + 1e-6) / down - ay) / dy
        const u = ax + dx * Math.max(0, Math.min(t0, t1)),
          v = ax + dx * Math.min(1, Math.max(t0, t1))
        first = Math.max(first, cell((Math.min(u, v) - left) * across - 1e-6, cells))
        final = Math.min(final, cell((Math.max(u, v) - left) * across + 1e-6, cells))
      }
      for (let k = y * cells + first; k <= y * cells + final; k++) {
        const stop = offsets[k + 1]!
        for (let s = offsets[k]!; s < stop; s++) {
          const f = grid[s]!,
            at = f * stride
          if (planes[at + 3]! <= farthest) break
          if (
            planes[at + 4]! > x1 ||
            planes[at + 6]! < x0 ||
            planes[at + 5]! > y1 ||
            planes[at + 7]! < y0 ||
            stamps[f] === stamp
          )
            continue
          stamps[f] = stamp
          const a = planes[at]!,
            b = planes[at + 1]!,
            c = planes[at + 2]!
          const da = a * ax + b * ay + c - aw - slack,
            db = a * bx + b * by + c - bw - slack
          if (da <= 0 && db <= 0) continue
          let n = 0
          for (let l = loops[f]!; l < loops[f + 1]!; l++) {
            const end = ends[l + 1]! * 2
            let px = corners[end - 2]! - ax,
              py = corners[end - 1]! - ay
            let before = px * dy - py * dx
            for (let i = ends[l]! * 2; i < end; i += 2) {
              const u = corners[i]! - ax,
                v = corners[i + 1]! - ay
              const side = u * dy - v * dx
              if (side > 0 !== before > 0) {
                const t = before / (before - side)
                const value = ((px + (u - px) * t) * dx + (py + (v - py) * t) * dy) / squared
                // Nearly every face is convex and crossed twice. Insert each crossing in order.
                let j = n++
                for (; j > 0 && crossings[j - 1]! > value; j--) crossings[j] = crossings[j - 1]!
                crossings[j] = value
              }
              px = u
              py = v
              before = side
            }
          }
          if (!n) continue
          const near = da <= 0 ? da / (da - db) : 0,
            far = db <= 0 ? da / (da - db) : 1
          for (let j = 0; j + 1 < n; j += 2) {
            const lo = Math.max(near, crossings[j]!),
              hi = Math.min(far, crossings[j + 1]!)
            if (hi <= lo) continue
            if (lo <= reach && hi > reach) reach = hi
            if (hi >= back && lo < back) back = lo
            // Nothing is left to hide.
            if (reach >= back) {
              spans[0] = 0
              spans[1] = 1
              return 1
            }
            // Leave room for one more, which show may add.
            if (found * 2 + 4 > spans.length) {
              spans = copied(spans, new Float64Array(spans.length * 2))
              this.spans = spans
            }
            let m = found++ * 2
            for (; m > 0 && spans[m - 2]! > lo; m -= 2) {
              spans[m] = spans[m - 2]!
              spans[m + 1] = spans[m - 1]!
            }
            spans[m] = lo
            spans[m + 1] = hi
          }
        }
      }
    }
    if (found < 2) return found
    // Merge spans that touch, in place.
    let last = 0
    for (let i = 2; i < found * 2; i += 2) {
      const lo = spans[i]!,
        hi = spans[i + 1]!
      if (lo <= spans[last + 1]! + 1e-9) spans[last + 1] = Math.max(spans[last + 1]!, hi)
      else {
        last += 2
        spans[last] = lo
        spans[last + 1] = hi
      }
    }
    return last / 2 + 1
  }

  /**
   * Find the parts of line that no face hides, and leave them in spans in place of the hidden ones.
   * Slivers under gap, a fraction of the line's length, are too small to see. A short line that
   * nothing hides stays, because it may join up with its neighbors.
   */
  show(gap: number): number {
    const n = this.search(),
      { spans } = this
    if (!n) {
      spans[0] = 0
      spans[1] = 1
      return 1
    }
    let at = 0,
      size = 0
    // A visible part ends where the next hidden one starts, so it never overwrites one unread.
    for (let i = 0; i <= n * 2; i += 2) {
      const to = i < n * 2 ? spans[i]! : 1,
        next = i < n * 2 ? spans[i + 1]! : 1
      // Drop short lines before closing short gaps, or a short hidden line would reappear.
      if (to - at > gap) {
        if (size && at - spans[size - 1]! < gap) spans[size - 1] = to
        else {
          spans[size] = at
          spans[size + 1] = to
          size += 2
        }
      }
      at = next
    }
    return size / 2
  }

  /** Whether a face hides a single point. */
  blocks(x: number, y: number, w: number): boolean {
    const box = this.#box
    const left = box[0],
      top = box[1],
      right = box[2],
      bottom = box[3]
    // Written so an empty box, whose sides are infinite, holds no point.
    if (!(x >= left && x <= right && y >= top && y <= bottom)) return false
    const slack = this.#slack(w, w)
    const corners = this.#corners,
      ends = this.#ends,
      loops = this.#loops,
      planes = this.#planes,
      grid = this.#grid
    const k =
      cell((y - top) * this.#down, this.#cells) * this.#cells +
      cell((x - left) * this.#across, this.#cells)
    const stop = this.#offsets[k + 1]!
    for (let s = this.#offsets[k]!; s < stop; s++) {
      const f = grid[s]!,
        at = f * stride
      if (planes[at + 3]! <= w) return false
      if (
        planes[at + 4]! > x ||
        planes[at + 6]! < x ||
        planes[at + 5]! > y ||
        planes[at + 7]! < y ||
        planes[at]! * x + planes[at + 1]! * y + planes[at + 2]! - w - slack <= 0
      )
        continue
      let inside = false
      for (let l = loops[f]!; l < loops[f + 1]!; l++) {
        const end = ends[l + 1]! * 2
        let px = corners[end - 2]!,
          py = corners[end - 1]!
        for (let i = ends[l]! * 2; i < end; i += 2) {
          const qx = corners[i]!,
            qy = corners[i + 1]!
          if (qy > y !== py > y && x < px + ((y - py) * (qx - px)) / (qy - py)) inside = !inside
          px = qx
          py = qy
        }
      }
      if (inside) return true
    }
    return false
  }

  /**
   * Every face that rises in front of a plane somewhere in a box on the page. The plane is nowhere
   * in the box farther than farthest.
   */
  ahead(box: Box, { plane, farthest }: { plane: Plane; farthest: number }): Cover[] {
    const near: Cover[] = []
    const [x0, y0, x1, y1] = box
    const [left, top, right, bottom] = this.#box
    if (!(x0 <= right && x1 >= left && y0 <= bottom && y1 >= top)) return near
    const cells = this.#cells,
      planes = this.#planes,
      grid = this.#grid,
      stamps = this.#stamps
    const stamp = ++this.#stamp
    const first = cell((x0 - left) * this.#across, cells),
      last = cell((x1 - left) * this.#across, cells),
      final = cell((y1 - top) * this.#down, cells)
    for (let y = cell((y0 - top) * this.#down, cells); y <= final; y++)
      for (let k = y * cells + first; k <= y * cells + last; k++) {
        const stop = this.#offsets[k + 1]!
        for (let s = this.#offsets[k]!; s < stop; s++) {
          const f = grid[s]!,
            at = f * stride
          if (planes[at + 3]! <= farthest) break
          if (stamps[f] === stamp) continue
          stamps[f] = stamp
          if (
            planes[at + 4]! > x1 ||
            planes[at + 6]! < x0 ||
            planes[at + 5]! > y1 ||
            planes[at + 7]! < y0
          )
            continue
          const a = planes[at]!,
            b = planes[at + 1]!,
            c = planes[at + 2]!
          // The gap between two planes is greatest at a corner of the box.
          const da = a - plane.a,
            db = b - plane.b
          if ((da > 0 ? x1 : x0) * da + (db > 0 ? y1 : y0) * db + c - plane.c <= 0) continue
          const loops: Point[][] = []
          for (let l = this.#loops[f]!; l < this.#loops[f + 1]!; l++) {
            const loop: Point[] = []
            for (let i = this.#ends[l]!; i < this.#ends[l + 1]!; i++)
              loop.push([this.#corners[i * 2]!, this.#corners[i * 2 + 1]!])
            loops.push(loop)
          }
          near.push({ a, b, c, loops })
        }
      }
    return near
  }
}
