import { coordinates, positive, turn, type Point } from "./geometry.ts"

/**
 * A straight line when bulge is 0, otherwise a circular arc. The bulge is the tangent of a quarter
 * of the sweep: 1 is a half circle, and a positive bulge turns the way `polar` angles grow.
 */
export type Segment = { readonly to: Point; readonly bulge: number }
/** Lines and arcs laid end to end. A curve that ends where it starts is closed. */
export type Curve = { readonly start: Point; readonly segments: readonly Segment[] }
export type Step =
  | Point
  | {
      readonly to: Point
      readonly through: Point
      readonly around?: never
      readonly fillet?: never
    }
  | {
      readonly to: Point
      readonly around: Point
      readonly through?: never
      readonly fillet?: never
    }
  | {
      readonly to: Point
      readonly fillet: number
      readonly through?: never
      readonly around?: never
    }

type Piece = { readonly from: Point; readonly to: Point; readonly bulge: number }
type Line = { readonly at: Point; readonly along: Point }
type Ring = { readonly center: Point; readonly radius: number }
/** The whole line or circle a piece lies on. */
type Track = Line | Ring
type End = { readonly point: Point; readonly u: number }

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
const plus = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k]
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]
const size = (a: Point) => Math.hypot(a[0], a[1])
const unit = (a: Point): Point => [a[0] / size(a), a[1] / size(a)]
const right = ([x, y]: Point): Point => [y, -x]
const spin = ([x, y]: Point, angle: number): Point => {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [x * c - y * s, x * s + y * c]
}
const between = (a: Point, b: Point) => Math.atan2(cross(a, b), dot(a, b))
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
// Below this a bulge bends the middle of its chord by less than a billionth of its length.
const straight = (bulge: number) => Math.abs(bulge) < 1e-9
const finite = (point: Point, name: string) => {
  if (!point.every(Number.isFinite)) throw new RangeError(name + " must have finite coordinates")
}

function circleOf({ from, to, bulge }: Piece): { center: Point; radius: number; sweep: number } {
  const hx = (to[0] - from[0]) / 2,
    hy = (to[1] - from[1]) / 2
  const k = (1 - bulge * bulge) / (2 * bulge)
  return {
    center: [from[0] + hx - hy * k, from[1] + hy + hx * k],
    radius: (Math.hypot(hx, hy) * (1 + bulge * bulge)) / (2 * Math.abs(bulge)),
    sweep: 4 * Math.atan(bulge),
  }
}

function lengthOf(piece: Piece): number {
  if (straight(piece.bulge)) return size(minus(piece.to, piece.from))
  const { radius, sweep } = circleOf(piece)
  return radius * Math.abs(sweep)
}

function tangent(piece: Piece, end: 0 | 1): Point {
  const chord = unit(minus(piece.to, piece.from))
  return straight(piece.bulge) ? chord : spin(chord, (end - 0.5) * 4 * Math.atan(piece.bulge))
}

function sample(piece: Piece, u: number): Point {
  if (straight(piece.bulge)) return plus(piece.from, minus(piece.to, piece.from), u)
  const { center, sweep } = circleOf(piece)
  return plus(center, spin(minus(piece.from, center), u * sweep))
}

/** Where a point on the line or circle of a piece falls along it: 0 at its start, 1 at its end. */
function along(piece: Piece, point: Point): number {
  const chord = minus(piece.to, piece.from)
  if (straight(piece.bulge)) return dot(minus(point, piece.from), chord) / dot(chord, chord)
  const { center, sweep } = circleOf(piece)
  const middle = spin(minus(piece.from, center), sweep / 2)
  return 0.5 + between(middle, minus(point, center)) / sweep
}

function part(piece: Piece, start: End, end: End): Piece {
  const bulge = straight(piece.bulge)
    ? 0
    : Math.tan(((end.u - start.u) * circleOf(piece).sweep) / 4)
  return { from: start.point, to: end.point, bulge }
}

function track(piece: Piece): Track {
  if (straight(piece.bulge)) return { at: piece.from, along: unit(minus(piece.to, piece.from)) }
  const { center, radius } = circleOf(piece)
  return { center, radius }
}

/** Whether an arc moved sideways still has a radius. */
function survives(piece: Piece, distance: number): boolean {
  if (straight(piece.bulge)) return true
  const { radius } = circleOf(piece)
  return radius + Math.sign(piece.bulge) * distance > radius * 1e-9
}

/** The same piece moved sideways, to the right of travel for a positive distance. */
function shift(piece: Piece, distance: number): Piece {
  if (!survives(piece, distance)) throw collapse()
  return {
    from: plus(piece.from, right(tangent(piece, 0)), distance),
    to: plus(piece.to, right(tangent(piece, 1)), distance),
    bulge: piece.bulge,
  }
}

const collapse = () =>
  new RangeError("The offset curve collapses: the distance is larger than the curve allows")

function meet(a: Track, b: Track): Point[] {
  if ("along" in a) return "along" in b ? lines(a, b) : cut(a, b)
  return "along" in b ? cut(b, a) : rings(a, b)
}

function lines(a: Line, b: Line): Point[] {
  const slope = cross(a.along, b.along)
  if (Math.abs(slope) < 1e-12) return []
  return [plus(a.at, a.along, cross(minus(b.at, a.at), b.along) / slope)]
}

function cut(line: Line, { center, radius }: Ring): Point[] {
  const from = minus(line.at, center)
  const middle = -dot(from, line.along)
  const square = middle * middle - dot(from, from) + radius ** 2
  if (square < -1e-9 * radius ** 2) return []
  const half = Math.sqrt(Math.max(0, square))
  return [plus(line.at, line.along, middle - half), plus(line.at, line.along, middle + half)]
}

function rings(a: Ring, b: Ring): Point[] {
  const span = minus(b.center, a.center)
  const d = size(span)
  const reach = a.radius + b.radius
  if (d < 1e-12 * reach) return []
  const x = (a.radius ** 2 - b.radius ** 2 + d * d) / (2 * d)
  const h2 = a.radius ** 2 - x * x
  if (h2 < -1e-9 * reach ** 2) return []
  const h = Math.sqrt(Math.max(0, h2))
  const base = plus(a.center, span, x / d)
  const side = right(unit(span))
  return [plus(base, side, h), plus(base, side, -h)]
}

const nearest = (candidates: readonly Point[], to: Point) =>
  candidates.toSorted((a, b) => size(minus(a, to)) - size(minus(b, to)))[0]

function pieces(shape: Curve): Piece[] {
  finite(shape.start, "A curve")
  return shape.segments.map(({ to, bulge }, i) => {
    finite(to, "A curve")
    if (!Number.isFinite(bulge)) throw new RangeError("A bulge must be finite")
    return { from: shape.segments[i - 1]?.to ?? shape.start, to, bulge }
  })
}

function join(list: readonly Piece[], loop: boolean): Curve {
  const start = list[0]!.from
  // A piece trimmed to nothing can leave the ends a rounding error apart. A loop still closes.
  const segments = list.map(({ to, bulge }, i) => ({
    to: loop && i === list.length - 1 ? start : to,
    bulge,
  }))
  return { start, segments }
}

export function closes({ start, segments }: Curve): boolean {
  const end = segments.at(-1)?.to
  return end !== undefined && end[0] === start[0] && end[1] === start[1]
}

const turnAt = (a: Piece, b: Piece) => between(tangent(a, 1), tangent(b, 0))

/**
 * Trim the pieces at both ends and keep what is left, in order, with the corner pieces between
 * them. A piece trimmed to nothing is dropped; one trimmed past nothing is an error.
 */
function trim(
  list: readonly Piece[],
  {
    starts,
    ends,
    corners,
    error,
  }: {
    starts: readonly End[]
    ends: readonly End[]
    corners: readonly (readonly Piece[] | undefined)[]
    error: (piece: Piece) => RangeError
  },
): Piece[] {
  return list.flatMap((piece, i) => {
    const length = ends[i]!.u - starts[i]!.u
    if (length < -1e-9) throw error(piece)
    const kept = length > 1e-9 ? [part(piece, starts[i]!, ends[i]!)] : []
    const corner = corners[i]
    return corner ? [...kept, ...corner] : kept
  })
}

const large = (radius: number, corner: Point) =>
  new RangeError(`A fillet of ${radius} is larger than the corner at ${coordinates(corner)} allows`)

// A squircle corner: a cubic that leaves each side 1.528 radii before the corner, with handles 0.18
// of that from it. Its middle passes where a circular fillet of the same radius would.
const reach = 1.528,
  pull = 0.18

/** The pieces that round the corner from a to b, or undefined where no such arc touches both. */
function round(
  a: Piece,
  b: Piece,
  { radius, smooth }: { radius: number; smooth: boolean },
): Piece[] | undefined {
  const angle = turnAt(a, b)
  if (Math.PI - Math.abs(angle) < 1e-9) return undefined
  if (smooth) {
    if (!straight(a.bulge) || !straight(b.bulge))
      throw new TypeError("A smooth fillet joins two lines")
    const into = tangent(a, 1),
      out = tangent(b, 0)
    const run = reach * radius * Math.tan(Math.abs(angle) / 2)
    return ease(
      [
        plus(a.to, into, -run),
        plus(a.to, into, -pull * run),
        plus(a.to, out, pull * run),
        plus(a.to, out, run),
      ],
      radius * 1e-3,
    )
  }
  // The center keeps the radius from both neighbors, on the inside of the turn.
  const inside = -Math.sign(angle) * radius
  if (!survives(a, inside) || !survives(b, inside)) return undefined
  const center = nearest(meet(track(shift(a, inside)), track(shift(b, inside))), a.to)
  if (!center) return undefined
  const foot = (piece: Piece): Point => {
    const s = track(piece)
    if ("along" in s) return plus(s.at, s.along, dot(minus(center, s.at), s.along))
    return plus(s.center, unit(minus(center, s.center)), s.radius)
  }
  const from = foot(a),
    to = foot(b)
  // The largest fillet two sides hold is a half turn, whose two ways round only the corner tells
  // apart.
  const sweep = Math.sign(angle) * Math.abs(between(minus(from, center), minus(to, center)))
  return [{ from, to, bulge: Math.tan(sweep / 4) }]
}

const bare = (radius: number, a: Piece, b: Piece) => !radius || Math.abs(turnAt(a, b)) < 1e-9

type Fillets = { readonly radii: readonly number[]; readonly smooth: boolean }

function fillets(
  list: readonly Piece[],
  { radii, smooth, fit }: Fillets & { readonly fit: boolean },
): Piece[] {
  const starts: End[] = list.map(({ from }) => ({ point: from, u: 0 }))
  const ends: End[] = list.map(({ to }) => ({ point: to, u: 1 }))
  const corners: Piece[][] = []
  const fitted = fit ? shrink(list, { radii, smooth }) : radii
  fitted.forEach((radius, i) => {
    const a = list[i]!,
      b = list[(i + 1) % list.length]!
    if (bare(radius, a, b)) return
    const corner = round(a, b, { radius, smooth })
    if (!corner) throw large(radius, a.to)
    const from = corner[0]!.from,
      to = corner.at(-1)!.to
    ends[i] = { point: from, u: along(a, from) }
    starts[(i + 1) % list.length] = { point: to, u: along(b, to) }
    if (!fit && (ends[i].u > 1 + 1e-9 || starts[(i + 1) % list.length]!.u < -1e-9))
      throw large(radius, a.to)
    corners[i] = corner
  })
  return trim(list, {
    starts,
    // Fitted fillets can use up a side to the last digit, and rounding must not read as an overrun.
    ends: fit ? ends.map(({ point, u }, i) => ({ point, u: Math.max(u, starts[i]!.u) })) : ends,
    corners,
    error: (piece) => large(Math.max(...radii), piece.from),
  })
}

/** How much of the sides before and after a corner its fillet replaces, as parts of each. */
type Shares = readonly [before: number, after: number]

/**
 * The radii, with each one that overruns a side brought down to what fits. A corner first keeps to
 * the length of its own two sides. Two corners that still overrun the side between them divide it
 * in proportion to what each takes. Both steps follow the sides without a jump.
 */
function shrink(list: readonly Piece[], { radii, smooth }: Fillets): number[] {
  const count = list.length
  const sides = (i: number): [Piece, Piece] => [list[i]!, list[(i + 1) % count]!]
  const shares = (i: number, radius: number): Shares | undefined => {
    const [a, b] = sides(i)
    if (bare(radius, a, b)) return [0, 0]
    if (straight(a.bulge) && straight(b.bulge)) {
      const run = (smooth ? reach : 1) * radius * Math.tan(Math.abs(turnAt(a, b)) / 2)
      return [run / lengthOf(a), run / lengthOf(b)]
    }
    const corner = round(a, b, { radius, smooth })
    return corner && [1 - along(a, corner[0]!.from), along(b, corner.at(-1)!.to)]
  }
  /** The largest radius up to this one that keeps to its room. A larger one always takes more. */
  const largest = (i: number, { radius, room }: { radius: number; room: Shares }): number => {
    const [a, b] = sides(i)
    if (bare(radius, a, b)) return radius
    // Beside the longer side, a fillet this small cannot be told from a sharp corner, and stays one.
    const least = 1e-9 * Math.max(lengthOf(a), lengthOf(b))
    let low = 0,
      high = radius
    if (straight(a.bulge) && straight(b.bulge)) {
      const [before, after] = shares(i, 1)!
      low = Math.min(radius, room[0] / before, room[1] / after)
    } else {
      const fits = (tried: number) =>
        shares(i, tried)?.every((share, side) => share <= room[side]!) ?? false
      if (fits(radius)) return radius
      while (high > least) {
        const middle = (low + high) / 2
        if (middle <= low || middle >= high) break
        if (fits(middle)) low = middle
        else high = middle
      }
    }
    return low < radius && low < least ? 0 : low
  }
  const alone = radii.map((radius, i) => largest(i, { radius, room: [1 + 1e-9, 1 + 1e-9] }))
  const taken = alone.map((radius, i) => shares(i, radius)!)
  const scales = list.map((_, i) => {
    const total = (taken[i]?.[0] ?? 0) + (taken[(i + count - 1) % count]?.[1] ?? 0)
    return total > 1 + 1e-9 ? 1 / total : 1
  })
  return alone.map((radius, i) => {
    const before = scales[i]!,
      after = scales[(i + 1) % count]!
    if (before === 1 && after === 1) return radius
    return largest(i, { radius, room: [taken[i]![0] * before, taken[i]![1] * after] })
  })
}

/** The distance from a point to the line or circle of a piece. */
function gap(piece: Piece, point: Point): number {
  const s = track(piece)
  if ("along" in s) return Math.abs(cross(minus(point, s.at), s.along))
  return Math.abs(size(minus(point, s.center)) - s.radius)
}

/** Two arcs from a to b that leave a along one direction and reach b along the other. */
function biarc(a: Point, from: Point, b: Point, to: Point): Piece[] {
  const chord = minus(b, a),
    sum = plus(from, to)
  const slack = 2 * (1 - dot(from, to))
  // Both arcs reach the joint after the same length along their tangents.
  const d =
    Math.abs(slack) < 1e-12
      ? dot(chord, chord) / (4 * dot(chord, to))
      : (-dot(chord, sum) + Math.sqrt(dot(chord, sum) ** 2 + slack * dot(chord, chord))) / slack
  const joint = plus(plus(a, from, d), minus(plus(b, to, -d), plus(a, from, d)), 0.5)
  return [
    { from: a, to: joint, bulge: Math.tan(between(from, minus(joint, a)) / 2) },
    { from: joint, to: b, bulge: Math.tan(between(minus(b, joint), to) / 2) },
  ]
}

/** A cubic as tangent arcs, split until they keep within tolerance of it. */
function ease(controls: readonly [Point, Point, Point, Point], tolerance: number): Piece[] {
  const [p0, p1, p2, p3] = controls
  const at = (t: number): Point => {
    const s = 1 - t
    return [
      s * s * s * p0[0] + 3 * s * s * t * p1[0] + 3 * s * t * t * p2[0] + t * t * t * p3[0],
      s * s * s * p0[1] + 3 * s * s * t * p1[1] + 3 * s * t * t * p2[1] + t * t * t * p3[1],
    ]
  }
  const slope = (t: number): Point => {
    const s = 1 - t
    const [a, b, c] = [minus(p1, p0), minus(p2, p1), minus(p3, p2)]
    return unit([
      s * s * a[0] + 2 * s * t * b[0] + t * t * c[0],
      s * s * a[1] + 2 * s * t * b[1] + t * t * c[1],
    ])
  }
  const fit = (start: number, end: number, depth: number): Piece[] => {
    const arcs = biarc(at(start), slope(start), at(end), slope(end))
    const worst = Math.max(
      ...Array.from({ length: 7 }, (_, k) => {
        const point = at(start + ((end - start) * (k + 1)) / 8)
        return Math.min(...arcs.map((arc) => gap(arc, point)))
      }),
    )
    if (worst <= tolerance || depth >= 8) return arcs
    const middle = (start + end) / 2
    return [...fit(start, middle, depth + 1), ...fit(middle, end, depth + 1)]
  }
  return fit(0, 1, 0)
}

function bend(from: Point, step: Step): number {
  if (!("to" in step) || step.fillet !== undefined) return 0
  const { to } = step
  if (step.through) {
    finite(step.through, "through")
    const u = minus(from, step.through),
      v = minus(to, step.through)
    const side = cross(minus(step.through, from), v)
    if (Math.abs(side) <= 1e-9 * dot(u, u) + 1e-9 * dot(v, v))
      throw new RangeError(
        `An arc through ${coordinates(step.through)} needs three points that are not in a line`,
      )
    return (Math.sign(side) * (size(u) * size(v) + dot(u, v))) / Math.abs(cross(u, v))
  }
  finite(step.around, "around")
  const a = minus(from, step.around),
    b = minus(to, step.around)
  if (Math.abs(size(a) - size(b)) > 1e-6 * Math.max(size(a), size(b)))
    throw new RangeError(
      `An arc around ${coordinates(step.around)} needs both ends at the same distance from it`,
    )
  const sweep = between(a, b)
  if (Math.PI - Math.abs(sweep) < 1e-9)
    throw new RangeError(
      "A half turn around a center can go either way: give a point it passes through",
    )
  return Math.tan(sweep / 4)
}

/**
 * Lay lines and arcs end to end. A step is a point to draw a line to, `{ to, through }` for the arc
 * through a third point, `{ to, around }` for the shorter arc about a center, or `{ to, fillet }`
 * to round that one corner. `fillet` rounds every other corner, and `smooth` eases each fillet
 * into its sides as a squircle does. A fillet too large for its corner is an error, unless `fit`
 * shrinks it to what the sides leave. The curve closes back to its first step unless `open` is set,
 * and the first step then describes that closing line or arc.
 */
export function curve(
  steps: readonly Step[],
  {
    fillet = 0,
    smooth = false,
    fit = false,
    open = false,
  }: { fillet?: number; smooth?: boolean; fit?: boolean; open?: boolean } = {},
): Curve {
  if (!Number.isFinite(fillet) || fillet < 0)
    throw new RangeError("fillet must be finite and not negative")
  if (steps.length < 2) throw new RangeError("A curve needs at least two steps")
  const ends = steps.map((step) => ("to" in step ? step.to : step))
  ends.forEach((point) => finite(point, "A step"))
  const given = steps.map((step) => {
    if (!("to" in step) || step.fillet === undefined) return fillet
    if (!Number.isFinite(step.fillet) || step.fillet < 0)
      throw new RangeError("fillet must be finite and not negative")
    return step.fillet
  })
  if (
    open &&
    steps.some(
      (step, i) => "to" in step && (i === 0 || i === steps.length - 1) && step.fillet !== undefined,
    )
  )
    throw new TypeError("Only a corner can have a fillet, and an open curve has none at its ends")
  if (open && "to" in steps[0]!) throw new TypeError("An open curve starts at a point")
  const list = (open ? steps.slice(1) : [...steps.slice(1), steps[0]!]).map((step, i): Piece => {
    const from = ends[i]!,
      to = ends[(i + 1) % ends.length]!
    if (!fit && same(from, to))
      throw new RangeError(
        `Two steps in a row end at ${coordinates(to)}. A closed curve returns to its start by itself`,
      )
    return { from, to, bulge: bend(from, step) }
  })
  // The corner at the end of each piece takes the fillet of the step that reaches it. An open curve
  // has no corner after its last piece.
  const radii = list.map((_, i) => given[(i + 1) % steps.length]!).slice(0, open ? -1 : undefined)
  if (smooth && !radii.some(Boolean)) throw new TypeError("smooth shapes fillets: give a fillet")
  // A side that shrank to nothing is only reached with fit. It leaves no room for the fillets at its
  // ends, so its neighbors meet in a sharp corner.
  const drawn = list.flatMap((piece, i) => {
    if (same(piece.from, piece.to)) return []
    const next = list[i + 1] ?? list[0]!
    return [{ piece, radius: same(next.from, next.to) ? 0 : (radii[i] ?? 0) }]
  })
  if (!drawn.length) throw new RangeError("A curve needs two steps that are apart")
  const kept = drawn.map(({ piece }) => piece)
  const corners = drawn.map(({ radius }) => radius).slice(0, open ? -1 : undefined)
  return join(fillets(kept, { radii: corners, smooth, fit }), !open)
}

export function circle(radius: number, { at = [0, 0] }: { at?: Point } = {}): Curve {
  positive(radius, "radius")
  finite(at, "at")
  const start: Point = [at[0] + radius, at[1]]
  return {
    start,
    segments: [
      { to: [at[0] - radius, at[1]], bulge: 1 },
      { to: start, bulge: 1 },
    ],
  }
}

/** Twice the signed area. Positive when the curve winds the way `polar` angles grow. */
function area(list: readonly Piece[]): number {
  return list.reduce((sum, piece) => {
    const chord = cross(piece.from, piece.to)
    if (straight(piece.bulge)) return sum + chord
    const { radius, sweep } = circleOf(piece)
    return sum + chord + radius * radius * (sweep - Math.sin(sweep))
  }, 0)
}

/**
 * The curve moved sideways by distance. A positive distance grows a closed curve and shrinks it
 * when negative. An open curve moves to the right of its travel, the side a closed curve wound like
 * `polar` angles grows toward. Outer corners become arcs about the original corner, so every
 * point stays at the distance. A fillet or short side that the distance uses up disappears, and its
 * neighbors meet in a corner.
 */
export function offset(shape: Curve, distance: number): Curve {
  if (!Number.isFinite(distance)) throw new RangeError("distance must be finite")
  const list = pieces(shape)
  if (distance === 0 || !list.length) return shape
  const loop = closes(shape)
  const wound = Math.sign(area(list))
  const side = loop ? wound * distance : distance
  const moved = list.flatMap((piece, i): Piece[] => {
    const next = list[i + 1] ?? (loop ? list[0] : undefined)
    const angle = next ? turnAt(piece, next) : 0
    const raw = survives(piece, side) ? [shift(piece, side)] : []
    if (!next || Math.abs(angle) < 1e-9 || angle * side < 0) return raw
    const out = (at: Piece, end: 0 | 1) => plus(piece.to, right(tangent(at, end)), side)
    return [...raw, { from: out(piece, 1), to: out(next, 0), bulge: Math.tan(angle / 4) }]
  })
  const scale = Math.max(...moved.flatMap(({ from, to }) => [...from, ...to].map(Math.abs)))
  // Moved pieces run past each other at inner corners. Cut them wherever they cross and keep the
  // stretches that are nowhere closer to the original than the distance.
  const near = Math.abs(distance) - 1e-10 * scale
  const far = (point: Point) => list.every((piece) => away(piece, point) >= near)
  const kept = moved.flatMap((piece, i) => {
    const cuts: End[] = [
      { point: piece.from, u: 0 },
      ...moved
        .flatMap((other, j) => (i === j ? [] : meet(track(piece), track(other))))
        .map((point) => ({ point, u: along(piece, point) }))
        .filter(({ u }) => u > 1e-9 && u < 1 - 1e-9)
        .toSorted((p, q) => p.u - q.u),
      { point: piece.to, u: 1 },
    ]
    const runs: [End, End][] = []
    cuts.slice(1).forEach((end, k) => {
      const start = cuts[k]!
      if (size(minus(end.point, start.point)) < 1e-9 * scale && end.u - start.u < 0.5) return
      if (!far(sample(piece, (start.u + end.u) / 2))) return
      const last = runs.at(-1)
      if (last && last[1].u >= start.u - 1e-9) last[1] = end
      else runs.push([start, end])
    })
    return runs.map(([start, end]) => part(piece, start, end))
  })
  const touch = (a: Piece, b: Piece) => size(minus(a.to, b.from)) < 1e-6 * scale
  const whole = kept.every((piece, i) => {
    const next = kept[i + 1] ?? (loop ? kept[0] : undefined)
    return !next || touch(piece, next)
  })
  if (
    !kept.length ||
    !whole ||
    // An inset by exactly half the width leaves two sides on top of each other.
    (loop && area(kept) * wound < 1e-9 * distance ** 2)
  )
    throw collapse()
  return join(kept, loop)
}

/** The distance from a point to a piece, which ends where its line or circle goes on. */
function away(piece: Piece, point: Point): number {
  const u = along(piece, point)
  return u > 0 && u < 1
    ? gap(piece, point)
    : Math.min(size(minus(point, piece.from)), size(minus(point, piece.to)))
}

function map(shape: Curve, change: (point: Point) => Point, flip = false): Curve {
  const { start, segments } = shape
  return {
    start: change(start),
    segments: segments.map(({ to, bulge }) => ({ to: change(to), bulge: flip ? -bulge : bulge })),
  }
}

/** Turn by rotate radians about the origin, scale, then move the origin to at. */
export function move(
  shape: Curve,
  { at = [0, 0], rotate = 0, scale = 1 }: { at?: Point; rotate?: number; scale?: number },
): Curve {
  finite(at, "at")
  if (!Number.isFinite(rotate)) throw new RangeError("rotate must be finite")
  positive(scale, "scale")
  return map(shape, (point) => plus(at, spin(point, rotate), scale))
}

/** Reflect across the line through at, which runs at angle radians from the x axis. */
export function mirror(
  shape: Curve,
  { at = [0, 0], angle = 0 }: { at?: Point; angle?: number } = {},
): Curve {
  finite(at, "at")
  if (!Number.isFinite(angle)) throw new RangeError("angle must be finite")
  return map(
    shape,
    (point) => {
      const [x, y] = spin(minus(point, at), -angle)
      return plus(at, spin([x, -y], angle))
    },
    true,
  )
}

/**
 * Lay count copies of an open curve around a center, each turned a further 1 / count of a turn,
 * and join them into one closed curve. Ends that do not meet are joined by a line.
 */
export function repeat(shape: Curve, { count, around }: { count: number; around: Point }): Curve {
  if (!Number.isSafeInteger(count) || count < 2)
    throw new RangeError("count must be an integer of at least 2")
  finite(around, "around")
  if (closes(shape)) throw new TypeError("repeat joins copies of an open curve")
  const copies = Array.from({ length: count }, (_, i) =>
    map(shape, (point) => plus(around, spin(minus(point, around), (i * turn) / count))),
  )
  const scale = Math.max(1, ...pieces(shape).flatMap(({ to }) => to.map(Math.abs)))
  const near = (a: Point, b: Point) => size(minus(a, b)) <= 1e-9 * scale
  const start = copies[0]!.start
  const segments: Segment[] = []
  for (const copy of copies) {
    const end = segments.at(-1)?.to
    if (end && !near(end, copy.start)) segments.push({ to: copy.start, bulge: 0 })
    segments.push(...copy.segments)
  }
  const last = segments.at(-1)!
  if (near(last.to, start)) segments[segments.length - 1] = { to: start, bulge: last.bulge }
  else segments.push({ to: start, bulge: 0 })
  return { start, segments }
}

/**
 * Points along the curve, no further than tolerance from it, and never more than 1 / 24 of a turn
 * apart on an arc, so an extruded arc stays one smooth surface. A closed curve does not repeat its
 * start.
 */
export function points(shape: Curve, { tolerance = 0.1 }: { tolerance?: number } = {}): Point[] {
  positive(tolerance, "tolerance")
  const out: Point[] = [shape.start]
  for (const piece of pieces(shape)) {
    if (!straight(piece.bulge)) {
      const { center, radius, sweep } = circleOf(piece)
      const step = Math.min(turn / 24, 2 * Math.acos(Math.max(-1, 1 - tolerance / radius)))
      const count = Math.ceil(Math.abs(sweep) / step - 1e-9)
      const from = minus(piece.from, center)
      for (let i = 1; i < count; i++) out.push(plus(center, spin(from, (i / count) * sweep)))
    }
    out.push(piece.to)
  }
  if (closes(shape)) out.pop()
  return out
}

/** How long a curve is from end to end. */
export function extent(shape: Curve): number {
  return pieces(shape).reduce((sum, piece) => sum + lengthOf(piece), 0)
}

/**
 * Where an arrowhead of this length points at the end of a curve. Over a line that is the way the
 * curve ends. Over an arc it leans by half of what the arc turns under it, so the wings straddle
 * the arc. An arc that runs into a shorter last line counts for the part under the head, so the
 * head turns smoothly when that line shrinks away.
 */
export function heading(shape: Curve, length: number): number {
  const list = pieces(shape)
  const last = list.at(-1)!
  const [x, y] = tangent(last, 1)
  const line = straight(last.bulge) ? lengthOf(last) : 0
  const arc = line ? list.at(-2) : last
  const ahead = Math.atan2(y, x)
  if (!arc || line >= length || (line && Math.abs(turnAt(arc, last)) > 1e-6)) return ahead
  const covered = Math.min(length - line, lengthOf(arc))
  return ahead - (2 * Math.atan(arc.bulge) * covered ** 2) / lengthOf(arc) / length
}

/** SVG path data with exact arcs. */
export function commands(shape: Curve): string {
  let d = "M" + coordinates(shape.start)
  for (const piece of pieces(shape)) {
    if (straight(piece.bulge)) d += "L" + coordinates(piece.to)
    else {
      const { radius } = circleOf(piece)
      const flags = (Math.abs(piece.bulge) > 1 ? "1 " : "0 ") + (piece.bulge > 0 ? "1 " : "0 ")
      d += `A${radius} ${radius} 0 ${flags}${coordinates(piece.to)}`
    }
  }
  return closes(shape) ? d + "Z" : d
}

/** A closed outline as points, from a curve or a list of points. */
export function polygon(shape: readonly Point[] | Curve): readonly Point[] {
  if (!("segments" in shape)) return shape
  if (!closes(shape)) throw new TypeError("An outline must be a closed curve")
  return points(shape)
}
