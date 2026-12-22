import type { Point3 } from "../geometry.ts"
import type { Camera } from "./camera.ts"
import type { Solid } from "./solid.ts"
import { split, type Loop } from "./split.ts"
import { cross, dot, minus, unit } from "./vector.ts"

/** Nearness over a flat face is a * x + b * y + c. */
export type Plane = { readonly a: number; readonly b: number; readonly c: number }
/** A face in front of a region, and how far it rises over that region at each place on the page. */
export type Cover = { readonly loops: readonly Loop[]; readonly rise: (point: Spot) => number }
/** A page position, perhaps with its nearness after it. */
export type Spot = readonly [x: number, y: number, ...rest: number[]]

/** A solid as one camera sees it. */
export type Sight = {
  readonly solid: Solid
  /** Three numbers for each point: its place on the page and its nearness. */
  readonly page: Float64Array
  /** Whether each face is turned toward the eye. */
  readonly front: readonly boolean[]
  /** Some of it is behind the lens, where a point has no place on the page. */
  readonly behind: boolean
}

export function look(solid: Solid, camera: Camera): Sight {
  const { points, faces } = solid
  const page = new Float64Array(points.length * 3),
    write = camera.write(page)
  let behind = false
  for (let i = 0; i < points.length; i++) {
    write(points[i]!, i * 3)
    behind ||= camera.clearance(points[i]!) <= 0
  }
  return {
    solid,
    page,
    front: faces.map(({ normal, loops }) => dot(normal, camera.toEye(points[loops[0]![0]!]!)) > 0),
    behind,
  }
}

/** Keep the part of a face that is in front of the lens. */
function inFront(loops: readonly Loop[], camera: Camera): readonly Loop[] {
  if (loops.every((loop) => loop.every((p) => camera.clearance(p) > 0))) return loops
  const [a, b, c] = loops[0]!
  const normal = unit(cross(minus(b!, a!), minus(c!, a!)))
  return split(loops, { height: camera.clearance, along: cross(normal, camera.out) }).above
}

/** A test costs one step per corner, so break large faces into pieces that few lines meet. */
function pieces(loops: readonly Loop[], depth = 0): (readonly Loop[])[] {
  if (loops.reduce((sum, { length }) => sum + length, 0) <= 20 || depth > 8) return [loops]
  const { x0, y0, x1, y1 } = bounds(flatten(loops))
  const wide = x1 - x0 > y1 - y0
  const middle = wide ? (x0 + x1) / 2 : (y0 + y1) / 2
  const { below, above } = split(loops, {
    height: ([x, y]) => (wide ? x : y) - middle,
    along: wide ? [0, 1, 0] : [1, 0, 0],
  })
  return [below, above].flatMap((half) => (half.length ? pieces(half, depth + 1) : []))
}

/** A box on the page, and the nearest and farthest corner in it. */
export type Box = {
  x0: number
  y0: number
  x1: number
  y1: number
  nearest: number
  farthest: number
}

/** The box around the loops from ring on. */
export function bounds({ corners, ends }: Flat, ring = 0): Box {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    nearest = -Infinity,
    farthest = Infinity
  for (let i = ends[ring]!; i < ends.at(-1)!; i += 3) {
    const x = corners[i]!,
      y = corners[i + 1]!,
      w = corners[i + 2]!
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
    if (w > nearest) nearest = w
    if (w < farthest) farthest = w
  }
  return { x0, y0, x1, y1, nearest, farthest }
}

/** Loops as flat numbers. Loop l runs from ends[l] up to ends[l + 1]. */
type Flat = { corners: number[]; ends: number[] }

/** Whether the loops from one index up to another surround a place, by crossings to its right. */
export function surrounds(
  [x, y]: Spot,
  {
    corners,
    ends,
    from = 0,
    to = ends.length - 1,
  }: { corners: readonly number[]; ends: readonly number[]; from?: number; to?: number },
): boolean {
  let odd = false
  for (let l = from; l < to; l++) {
    const end = ends[l + 1]!
    let px = corners[end - 3]!,
      py = corners[end - 2]!
    for (let i = ends[l]!; i < end; i += 3) {
      const qx = corners[i]!,
        qy = corners[i + 1]!
      if (qy > y !== py > y && x < px + ((y - py) * (qx - px)) / (qy - py)) odd = !odd
      px = qx
      py = qy
    }
  }
  return odd
}

/** Fit a plane with Newell's sums through the loops from ring on. */
function fit({ corners, ends }: Flat, ring = 0): Plane | undefined {
  let nx = 0,
    ny = 0,
    nz = 0,
    mx = 0,
    my = 0,
    mw = 0
  let i = ends[ring]!
  const size = (ends.at(-1)! - i) / 3
  for (let l = ring + 1; l < ends.length; l++) {
    const end = ends[l]!
    let px = corners[end - 3]!,
      py = corners[end - 2]!,
      pw = corners[end - 1]!
    for (; i < end; i += 3) {
      const x = corners[i]!,
        y = corners[i + 1]!,
        w = corners[i + 2]!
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
  }
  // A face seen edge on covers nothing.
  if (Math.abs(nz) < 1e-6) return undefined
  const a = -nx / nz,
    b = -ny / nz
  return { a, b, c: (mw - a * mx - b * my) / size }
}

function append({ corners, ends }: Flat, loops: readonly Loop[]) {
  for (const loop of loops) {
    let at = ends.at(-1)!
    for (const point of loop) for (const value of point) corners[at++] = value
    ends.push(at)
  }
}

export function flatten(loops: readonly Loop[]): Flat {
  const flat: Flat = { corners: [], ends: [0] }
  append(flat, loops)
  return flat
}

// Working memory, which spares growing lists of every corner and face anew each frame.
const scratch: number[] = [],
  sides: number[] = []
// Where a line crosses the outline of the face it is tested against.
let crossings = new Float64Array(0)

/** Numbers kept for each face: plane a, b, c with nearness a * x + b * y + c, nearest, box. */
const stride = 8
// Cells along each side of the page at most.
const most = 72

/** Every face that can hide something, indexed as one camera sees it. */
export type Covers = {
  /** Both ends of the segment to look for, on the page. */
  readonly line: Float64Array
  /** What the last search found, as sorted from, to pairs in fractions of the drawn length. */
  readonly spans: Float64Array
  /** Find the parts of line that some face hides. Returns how many it left in spans. */
  readonly search: () => number
  /**
   * Find the parts of line that no face hides, and leave them in spans in place of the hidden ones.
   * Slivers under gap, a fraction of the line's length, are too small to see. A short line that
   * nothing hides stays, because it may join up with its neighbors.
   */
  readonly show: (gap: number) => number
  /** Whether a face hides the start of line. */
  readonly blocks: () => boolean
  /** The faces that rise more than slack in front of flat loops somewhere, or nothing without area. */
  readonly ahead: (loops: readonly Loop[]) => Cover[] | undefined
}

export function covers(
  sights: readonly Sight[],
  { camera, tolerance }: { camera: Camera; tolerance: number },
): Covers {
  const ends = [0],
    flat: Flat = { corners: scratch, ends }
  // Face f has the loops from loops[f] up to loops[f + 1].
  const loops = [0]
  let filled = 0
  /** Close a face whose loops start at an index. */
  const close = (ring: number, { a, b, c }: Plane) => {
    const { x0, y0, x1, y1, nearest } = bounds(flat, ring)
    sides[filled++] = a
    sides[filled++] = b
    sides[filled++] = c
    sides[filled++] = nearest
    sides[filled++] = x0
    sides[filled++] = y0
    sides[filled++] = x1
    sides[filled++] = y1
    loops.push(ends.length - 1)
  }
  for (const { solid, page, front, behind } of sights) {
    const { points, faces, closed } = solid
    for (let f = 0; f < faces.length; f++) {
      if (closed && !front[f]) continue
      const ring = ends.length - 1
      if (behind) {
        const seen = inFront(
          faces[f]!.loops.map((loop) => loop.map((i) => points[i]!)),
          camera,
        )
        append(
          flat,
          seen.map((loop) => loop.map(camera.see)),
        )
      } else
        for (const loop of faces[f]!.loops) {
          let at = ends.at(-1)!
          for (const i of loop) {
            scratch[at++] = page[i * 3]!
            scratch[at++] = page[i * 3 + 1]!
            scratch[at++] = page[i * 3 + 2]!
          }
          ends.push(at)
        }
      const plane = fit(flat, ring)
      if (plane && ends.at(-1)! - ends[ring]! <= 60) {
        close(ring, plane)
        continue
      }
      const whole = gather(flat, ring, ends.length - 1)
      ends.length = ring + 1
      if (plane)
        for (const piece of pieces(whole)) {
          const from = ends.length - 1
          append(flat, piece)
          close(from, plane)
        }
    }
  }
  const count = filled / stride,
    planes = sides.slice(0, filled)
  const corners = scratch.slice(0, ends.at(-1))
  const { x0: left, y0: top, x1: right, y1: bottom } = bounds(flat)
  // Nearness with the face in its lowest bits, which sorts without a callback. That can only swap
  // faces closer than the tolerance.
  const order = new Float64Array(count),
    bits = new Int32Array(order.buffer)
  for (let f = 0; f < count; f++) {
    order[f] = planes[f * stride + 3]!
    bits[f * 2] = ((bits[f * 2]! >>> 21) << 21) | f
  }
  order.sort()
  const cells = Math.max(1, Math.min(most, Math.ceil(Math.sqrt(count))))
  const across = cells / (right - left || 1),
    down = cells / (bottom - top || 1)
  /** The cell a position falls in, counted in cells from the edge of the page. */
  const cell = (at: number) => Math.max(0, Math.min(cells - 1, Math.floor(at)))
  const column = (x: number) => cell((x - left) * across),
    row = (y: number) => cell((y - top) * down)
  // Cell k lists faces from grid[offsets[k]] up to grid[offsets[k + 1]], nearest first, so a search
  // stops at the first one behind the line. Count the faces in each cell, then file them.
  const offsets = new Int32Array(cells * cells + 1),
    // Four numbers for each face: its first and last column, then its first and last row.
    areas = new Int32Array(count * 4)
  for (let f = 0; f < count; f++) {
    const at = f * stride
    const x0 = column(planes[at + 4]!),
      x1 = column(planes[at + 6]!),
      y0 = row(planes[at + 5]!),
      y1 = row(planes[at + 7]!)
    areas[f * 4] = x0
    areas[f * 4 + 1] = x1
    areas[f * 4 + 2] = y0
    areas[f * 4 + 3] = y1
    for (let y = y0; y <= y1; y++)
      for (let k = y * cells + x0; k <= y * cells + x1; k++) offsets[k + 1]!++
  }
  for (let k = 0; k < cells * cells; k++) offsets[k + 1]! += offsets[k]!
  const grid = new Int32Array(offsets[cells * cells]!),
    filed = offsets.slice()
  for (let n = count; n--;) {
    const f = bits[n * 2]! & 0x1fffff
    const x0 = areas[f * 4]!,
      x1 = areas[f * 4 + 1]!,
      y1 = areas[f * 4 + 3]!
    for (let y = areas[f * 4 + 2]!; y <= y1; y++)
      for (let k = y * cells + x0; k <= y * cells + x1; k++) grid[filed[k]!++] = f
  }
  // A face in several cells is looked at once per search.
  const stamps = new Int32Array(count)
  let stamp = 0
  const line = new Float64Array(6)
  // A line crosses a face at most once per corner. Leave room for one span more, which show may add.
  const spans = new Float64Array(corners.length / 3 + 4)
  if (crossings.length < corners.length) crossings = new Float64Array(corners.length)

  /** Nearness that still counts as touching, for a line between two points this near. */
  const slack = (aw: number, bw: number) =>
    // Nearness is a ratio under perspective, so a fixed depth shrinks with its square.
    camera.distance < Infinity ? (tolerance * aw * bw) / camera.distance : tolerance

  function search(): number {
    const ax = line[0]!,
      ay = line[1]!,
      aw = line[2]!,
      bx = line[3]!,
      by = line[4]!,
      bw = line[5]!
    const dx = bx - ax,
      dy = by - ay
    const squared = dx * dx + dy * dy
    const x0 = ax < bx ? ax : bx,
      y0 = ay < by ? ay : by,
      x1 = ax < bx ? bx : ax,
      y1 = ay < by ? by : ay
    if (squared < 1e-18) return 0
    const farthest = aw < bw ? aw : bw
    const touch = slack(aw, bw),
      visit = ++stamp
    const xFirst = column(x0),
      xLast = column(x1),
      yFirst = row(y0),
      yLast = row(y1)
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
        first = Math.max(first, cell((Math.min(u, v) - left) * across - 1e-6))
        final = Math.min(final, cell((Math.max(u, v) - left) * across + 1e-6))
      }
      for (let k = y * cells + first; k <= y * cells + final; k++) {
        for (let s = offsets[k]!; s < offsets[k + 1]!; s++) {
          const f = grid[s]!,
            at = f * stride
          if (planes[at + 3]! <= farthest) break
          if (
            planes[at + 4]! > x1 ||
            planes[at + 6]! < x0 ||
            planes[at + 5]! > y1 ||
            planes[at + 7]! < y0 ||
            stamps[f] === visit
          )
            continue
          stamps[f] = visit
          const a = planes[at]!,
            b = planes[at + 1]!,
            c = planes[at + 2]!
          const da = a * ax + b * ay + c - aw - touch,
            db = a * bx + b * by + c - bw - touch
          if (da <= 0 && db <= 0) continue
          let n = 0
          for (let l = loops[f]!; l < loops[f + 1]!; l++) {
            const end = ends[l + 1]!
            let px = corners[end - 3]! - ax,
              py = corners[end - 2]! - ay
            let before = px * dy - py * dx
            for (let i = ends[l]!; i < end; i += 3) {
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
    // Merge spans that touch, in place.
    if (found < 2) return found
    let size = 0
    for (let i = 0; i < found * 2; i += 2) {
      const lo = spans[i]!,
        hi = spans[i + 1]!
      if (size && lo <= spans[size - 1]! + 1e-9) spans[size - 1] = Math.max(spans[size - 1]!, hi)
      else {
        spans[size++] = lo
        spans[size++] = hi
      }
    }
    return size / 2
  }

  return {
    line,
    spans,
    search,
    show(gap) {
      const n = search() * 2
      let at = 0,
        size = 0
      // A visible part ends where the next hidden one starts, so it never overwrites one unread.
      for (let i = 0; i <= n; i += 2) {
        const to = i < n ? spans[i]! : 1,
          then = spans[i + 1]!
        // Drop short lines before closing short gaps, or a short hidden line would reappear.
        if (!n || to - at > gap) {
          if (size && at - spans[size - 1]! < gap) spans[size - 1] = to
          else {
            spans[size++] = at
            spans[size++] = to
          }
        }
        at = then
      }
      return size / 2
    },
    blocks() {
      const x = line[0]!,
        y = line[1]!,
        w = line[2]!
      const k = row(y) * cells + column(x)
      for (let s = offsets[k]!; s < offsets[k + 1]!; s++) {
        const f = grid[s]!,
          at = f * stride
        if (planes[at + 3]! <= w) return false
        if (
          planes[at + 4]! > x ||
          planes[at + 6]! < x ||
          planes[at + 5]! > y ||
          planes[at + 7]! < y ||
          planes[at]! * x + planes[at + 1]! * y + planes[at + 2]! - w - slack(w, w) <= 0
        )
          continue
        if (surrounds([x, y], { corners, ends, from: loops[f]!, to: loops[f + 1]! })) return true
      }
      return false
    },
    ahead(region) {
      const own = flatten(region)
      const plane = fit(own)
      if (!plane) return undefined
      const { x0, y0, x1, y1, nearest, farthest } = bounds(own)
      const found: Cover[] = []
      const lift = plane.c + slack(nearest, nearest)
      stamp++
      const first = column(x0),
        final = column(x1),
        end = row(y1)
      for (let y = row(y0); y <= end; y++)
        for (let k = y * cells + first; k <= y * cells + final; k++)
          for (let s = offsets[k]!; s < offsets[k + 1]!; s++) {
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
            const a = planes[at]! - plane.a,
              b = planes[at + 1]! - plane.b
            const rise = ([u, v]: Spot) => a * u + b * v + planes[at + 2]! - lift
            // It is greatest at a corner of the box.
            if (rise([a > 0 ? x1 : x0, b > 0 ? y1 : y0]) > 0)
              found.push({ rise, loops: gather({ corners, ends }, loops[f]!, loops[f + 1]!) })
          }
      return found
    },
  }
}

/** The loops from one index up to another as points. */
function gather(
  { corners, ends }: { corners: ArrayLike<number>; ends: ArrayLike<number> },
  from: number,
  to: number,
): Point3[][] {
  const loops: Point3[][] = []
  for (let l = from; l < to; l++) {
    const loop: Point3[] = []
    for (let i = ends[l]!; i < ends[l + 1]!; i += 3)
      loop.push([corners[i]!, corners[i + 1]!, corners[i + 2]!])
    loops.push(loop)
  }
  return loops
}
