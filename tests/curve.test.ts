import { describe, expect, it } from "vitest"

import {
  circle,
  curve,
  mirror,
  move,
  offset,
  path,
  points,
  repeat,
  toSvg,
  turn,
  type Curve,
  type Point,
  type Step,
} from "../src/index.ts"
import * as space from "../src/space.ts"

function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

type Piece =
  | { kind: "line"; from: Point; to: Point }
  | {
      kind: "arc"
      from: Point
      to: Point
      center: Point
      radius: number
      start: number
      sweep: number
    }

/** An independent reading of the SVG path data, with arcs centered as the SVG spec describes. */
function read(curveOrData: Curve | string): Piece[] {
  const d =
    typeof curveOrData === "string"
      ? curveOrData
      : (toSvg(path(curveOrData)).match(/d="([^"]*)"/)?.[1] ?? "")
  const tokens = d.match(/[MLAZ]|-?[\d.]+(?:e[-+]?\d+)?/g) ?? []
  const pieces: Piece[] = []
  let at: Point = [0, 0],
    first: Point = [0, 0]
  for (let i = 0; i < tokens.length;) {
    const command = tokens[i++]
    const next = () => Number(tokens[i++])
    if (command === "M") first = at = [next(), next()]
    else if (command === "L") {
      const to: Point = [next(), next()]
      pieces.push({ kind: "line", from: at, to })
      at = to
    } else if (command === "Z") {
      if (Math.hypot(at[0] - first[0], at[1] - first[1]) > 1e-9)
        pieces.push({ kind: "line", from: at, to: first })
      at = first
    } else if (command === "A") {
      let radius = next()
      next()
      next()
      const large = next(),
        positive = next()
      const to: Point = [next(), next()]
      const x = (at[0] - to[0]) / 2,
        y = (at[1] - to[1]) / 2
      radius = Math.max(radius, Math.hypot(x, y))
      const k =
        (large === positive ? -1 : 1) *
        Math.sqrt(Math.max(0, (radius ** 2 - x * x - y * y) / (x * x + y * y)))
      const cx = k * y,
        cy = -k * x
      const center: Point = [cx + (at[0] + to[0]) / 2, cy + (at[1] + to[1]) / 2]
      const start = Math.atan2(y - cy, x - cx)
      let sweep = Math.atan2(-y - cy, -x - cx) - start
      if (positive && sweep < 0) sweep += turn
      if (!positive && sweep > 0) sweep -= turn
      pieces.push({ kind: "arc", from: at, to, center, radius, start, sweep })
      at = to
    } else throw new Error("Unexpected path command " + command)
  }
  return pieces
}

function distance(p: Point, pieces: readonly Piece[]): number {
  return Math.min(
    ...pieces.map((piece) => {
      const ends = Math.min(
        Math.hypot(p[0] - piece.from[0], p[1] - piece.from[1]),
        Math.hypot(p[0] - piece.to[0], p[1] - piece.to[1]),
      )
      if (piece.kind === "line") {
        const [ax, ay] = piece.from,
          dx = piece.to[0] - ax,
          dy = piece.to[1] - ay
        const t = ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)
        if (t < 0 || t > 1) return ends
        return Math.abs((p[0] - ax) * dy - (p[1] - ay) * dx) / Math.hypot(dx, dy)
      }
      // The turn from the start of the arc to the point, in the direction the arc runs.
      const angle = Math.atan2(p[1] - piece.center[1], p[0] - piece.center[0]) - piece.start
      const turned = (((Math.sign(piece.sweep) * angle) % turn) + turn) % turn
      const on = turned <= Math.abs(piece.sweep) + 1e-9
      const radial = Math.abs(
        Math.hypot(p[0] - piece.center[0], p[1] - piece.center[1]) - piece.radius,
      )
      return on ? Math.min(radial, ends) : ends
    }),
  )
}

const direction = (piece: Piece, end: 0 | 1): Point => {
  if (piece.kind === "line") {
    const dx = piece.to[0] - piece.from[0],
      dy = piece.to[1] - piece.from[1]
    return [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)]
  }
  const angle = piece.start + end * piece.sweep
  const s = Math.sign(piece.sweep)
  return [-Math.sin(angle) * s, Math.cos(angle) * s]
}

/** Twice the shoelace area of a polygon. */
const area = (polygon: readonly Point[]) =>
  polygon.reduce((sum, [x, y], i) => {
    const [u, v] = polygon.at(i - 1)!
    return sum + u * y - x * v
  }, 0) / 2

/** A star-shaped outline whose corners are lines or arcs through a third point. */
function outline(next: () => number): Step[] {
  const count = 3 + Math.floor(next() * 6)
  const angles = Array.from({ length: count }, (_, i) => ((i + 0.2 + next() * 0.6) / count) * turn)
  const corners = angles.map((angle): Point => {
    const radius = 50 + next() * 50
    return [radius * Math.cos(angle), radius * Math.sin(angle)]
  })
  return corners.map((to, i): Step => {
    if (next() < 0.6) return to
    const from = corners.at(i - 1)!
    const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
    const out = (next() - 0.4) * 0.3
    return { to, through: [middle[0] * (1 + out), middle[1] * (1 + out)] }
  })
}

/** Run a property over random cases, skipping the ones a RangeError rules out. */
function cases(seed: number, run: (next: () => number) => void): number {
  const next = random(seed)
  let passed = 0
  for (let i = 0; i < 160; i++) {
    try {
      run(next)
      passed++
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
    }
  }
  return passed
}

/** The corners of a shape, rounded, in reading order. */
const cornersOf = (shape: Curve) =>
  points(shape)
    .map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6])
    .toSorted((a, b) => a[1]! - b[1]! || a[0]! - b[0]!)
const inset6 = (steps: Step[], fillet: number) => offset(curve(steps, { fillet }), -6)

const box = (width: number): Point[] => [
  [0, 0],
  [width, 0],
  [width, 40],
  [0, 40],
]

describe("curves", () => {
  it("draws arcs that pass through every sampled point", () => {
    const passed = cases(1, (next) => {
      const shape = curve(outline(next), { fillet: next() * 12 })
      const pieces = read(shape)
      for (const point of points(shape, { tolerance: 0.05 }))
        expect(distance(point, pieces)).toBeLessThan(1e-6)
    })
    expect(passed).toBeGreaterThan(100)
  })

  it("rounds every corner with an arc of the fillet radius, tangent to both neighbors", () => {
    const passed = cases(2, (next) => {
      const fillet = 1 + next() * 10
      const pieces = read(curve(outline(next), { fillet }))
      pieces.forEach((piece, i) => {
        const after = pieces[(i + 1) % pieces.length]!
        const [a, b] = [direction(piece, 1), direction(after, 0)]
        expect(a[0] * b[1] - a[1] * b[0]).toBeCloseTo(0, 6)
        expect(a[0] * b[0] + a[1] * b[1]).toBeGreaterThan(0)
      })
    })
    expect(passed).toBeGreaterThan(60)
  })

  it("keeps every point of an offset at the distance from the original", () => {
    let grew = 0
    const passed = cases(3, (next) => {
      const shape = curve(outline(next), { fillet: next() * 8 })
      const distanceBy = (next() - 0.5) * 30
      const moved = offset(shape, distanceBy)
      const original = read(shape)
      for (const point of points(moved, { tolerance: 0.05 }))
        expect(distance(point, original)).toBeCloseTo(Math.abs(distanceBy), 6)
      const before = Math.abs(area(points(shape))),
        after = Math.abs(area(points(moved)))
      expect(Math.sign(after - before)).toBe(Math.sign(distanceBy))
      if (distanceBy > 0) grew++
    })
    expect(passed).toBeGreaterThan(100)
    expect(grew).toBeGreaterThan(40)
  })

  it("moves an open curve to the right of its travel for a positive distance", () => {
    const shape = curve(
      [
        [0, 0],
        [100, 0],
      ],
      { open: true },
    )
    expect(points(offset(shape, 5))).toEqual([
      [0, -5],
      [100, -5],
    ])
  })

  it("encloses the area of a circle and of a rounded rectangle", () => {
    const fine = { tolerance: 1e-4 }
    expect(area(points(circle(10, { at: [3, 4] }), fine))).toBeCloseTo(Math.PI * 100, 2)
    const rectangle = curve(
      [
        [0, 0],
        [80, 0],
        [80, 50],
        [0, 50],
      ],
      { fillet: 12 },
    )
    expect(area(points(rectangle, fine))).toBeCloseTo(80 * 50 - (4 - Math.PI) * 144, 1)
    // One corner keeps its own radius, and a zero keeps another sharp.
    const mixed = curve(
      [[0, 0], [80, 0], { to: [80, 50], fillet: 20 }, { to: [0, 50], fillet: 0 }],
      { fillet: 12 },
    )
    expect(area(points(mixed, fine))).toBeCloseTo(80 * 50 - (1 - Math.PI / 4) * (2 * 144 + 400), 1)
  })

  it("eases a smooth fillet into its sides along a squircle cubic, with tangent arcs", () => {
    const square: Point[] = [
      [-100, -100],
      [100, -100],
      [100, 100],
      [-100, 100],
    ]
    const pieces = read(curve(square, { fillet: 30, smooth: true }))
    const reach = 1.528 * 30,
      pull = 0.18 * reach
    const controls: Point[] = [
      [100 - reach, -100],
      [100 - pull, -100],
      [100, -100 + pull],
      [100, -100 + reach],
    ]
    for (let i = 0; i <= 64; i++) {
      const t = i / 64,
        s = 1 - t
      const weights = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
      const at = (k: 0 | 1) =>
        controls.reduce((sum, control, j) => sum + weights[j]! * control[k], 0)
      expect(distance([at(0), at(1)], pieces)).toBeLessThan(0.03)
    }
    pieces.forEach((piece, i) => {
      const [a, b] = [direction(piece, 1), direction(pieces[(i + 1) % pieces.length]!, 0)]
      expect(a[0] * b[1] - a[1] * b[0]).toBeCloseTo(0, 6)
    })
    expect(() =>
      curve([[0, 0], [100, 0], { to: [0, 100], through: [80, 80] }], { fillet: 5, smooth: true }),
    ).toThrow(new TypeError("A smooth fillet joins two lines"))
  })

  it("draws a full circle as two exact arcs", () => {
    expect(toSvg(path(circle(10, { at: [20, 30] })))).toContain(
      'd="M30 30A10 10 0 0 1 10 30A10 10 0 0 1 30 30Z"',
    )
  })

  it("takes an arc about a center the short way, and through a point either way", () => {
    const around = read(curve([[10, 0], { to: [0, 10], around: [0, 0] }], { open: true }))[0]!
    expect(around.kind === "arc" && around.radius).toBeCloseTo(10, 9)
    expect(around.kind === "arc" && around.sweep).toBeCloseTo(turn / 4)
    const through = read(curve([[10, 0], { to: [0, 10], through: [-10, 0] }], { open: true }))[0]!
    expect(through.kind === "arc" && through.sweep).toBeCloseTo((-3 * turn) / 4)
  })

  it("joins copies of an open curve around a center", () => {
    const c = Math.cos(turn / 8),
      s = Math.sin(turn / 8)
    const tooth = curve(
      [
        [40, -4],
        [48, -2],
        { to: [48, 2], around: [0, 0] },
        [40, 4],
        { to: [40 * c + 4 * s, 40 * s - 4 * c], around: [0, 0] },
      ],
      { open: true },
    )
    const wheel = repeat(tooth, { count: 8, around: [0, 0] })
    const sampled = points(wheel)
    expect(sampled.length).toBe((points(tooth).length - 1) * 8)
    const pieces = read(wheel)
    for (const [x, y] of sampled) {
      expect(distance([x * c - y * s, x * s + y * c], pieces)).toBeLessThan(1e-9)
    }
  })

  it("moves and mirrors a curve without changing its shape", () => {
    const shape = curve(outline(random(9)), { fillet: 4 })
    const twice = move(shape, { at: [10, -20], rotate: 1, scale: 2 })
    expect(area(points(twice, { tolerance: 0.2 })) / area(points(shape))).toBeCloseTo(4, 9)
    const flipped = mirror(shape, { at: [5, 5], angle: turn / 8 })
    expect(area(points(flipped))).toBeCloseTo(-area(points(shape)), 6)
    for (const [x, y] of points(flipped)) expect(distance([y, x], read(shape))).toBeLessThan(1e-9)
  })

  it("raises an extruded or turned curve into a solid with smooth arcs", () => {
    const plate = space.extrude(
      curve(
        [
          [-40, -30],
          [40, -30],
          [40, 30],
          [-40, 30],
        ],
        { fillet: 0.5 },
      ),
      { depth: 4, holes: [circle(10)] },
    )
    // A small fillet and a hole still read as smooth: only the plate's outlines are creases.
    const creases = plate.edges.filter((edge) => edge.crease)
    const sides = plate.points.filter(([, , z]) => z === 0).length
    expect(creases.length).toBe(sides * 2)
    const vertical = plate.edges.filter(
      (edge) => edge.crease && plate.points[edge.ends[0]]![2] !== plate.points[edge.ends[1]]![2],
    )
    expect(vertical).toEqual([])
    const washer = space.lathe(
      curve(
        [
          [10, 0],
          [20, 0],
          [20, 5],
          [10, 5],
        ],
        { fillet: 1 },
      ),
      { steps: 12 },
    )
    expect(washer.closed).toBe(true)
  })

  it("insets past a fillet or a chamfer to a sharp corner, and still refuses to turn inside out", () => {
    const inset = [
      [-54, -34],
      [54, -34],
      [54, 34],
      [-54, 34],
    ]
    const sorted = inset.toSorted((a, b) => a[1]! - b[1]! || a[0]! - b[0]!)
    const square: Step[] = [
      [-60, -40],
      [60, -40],
      [60, 40],
      [-60, 40],
    ]
    expect(cornersOf(inset6(square, 5))).toEqual(sorted)
    expect(cornersOf(inset6(square, 6))).toEqual(sorted)
    expect(cornersOf(inset6([[-60, -40], [58, -40], [60, -38], ...square.slice(2)], 0))).toEqual(
      sorted,
    )
    // A smooth corner is a chain of arcs, and an inset can use up any number of them.
    const eased = curve(square, { fillet: 14, smooth: true })
    for (const depth of [8, 14, 20, 25]) {
      const left = area(points(offset(eased, -depth)))
      const sharp = (120 - 2 * depth) * (80 - 2 * depth)
      expect(Math.abs(left)).toBeLessThanOrEqual(sharp)
      expect(Math.abs(left)).toBeGreaterThan(sharp - (4 - Math.PI) * 14 ** 2)
    }
    expect(cornersOf(offset(eased, -30))).toEqual(
      [
        [-30, -10],
        [30, -10],
        [30, 10],
        [-30, 10],
      ].toSorted((a, b) => a[1]! - b[1]! || a[0]! - b[0]!),
    )
    expect(() => offset(curve(square, { fillet: 5 }), -40)).toThrow(RangeError)
    const dumbbell = curve([
      [-50, -20],
      [-10, -20],
      [-10, -3],
      [10, -3],
      [10, -20],
      [50, -20],
      [50, 20],
      [10, 20],
      [10, 3],
      [-10, 3],
      [-10, 20],
      [-50, 20],
    ])
    expect(() => offset(dumbbell, -5)).toThrow(RangeError)
  })

  it("leaves a curve whose fillets fit as it is, and shrinks the rest without breaking a tangent", () => {
    let strict = 0,
      shrunk = 0
    const next = random(5)
    for (let i = 0; i < 300; i++) {
      const steps = outline(next).map((step): Step =>
        "to" in step || next() < 0.7 ? step : { to: step, fillet: next() * 150 },
      )
      const fillet = 1 + next() * 80
      const fitted = curve(steps, { fillet, fit: true })
      try {
        expect(fitted).toEqual(curve(steps, { fillet }))
        strict++
      } catch (error) {
        if (!(error instanceof RangeError)) throw error
        shrunk++
      }
      const pieces = read(fitted)
      pieces.forEach((piece, k) => {
        const [a, b] = [direction(piece, 1), direction(pieces[(k + 1) % pieces.length]!, 0)]
        expect(a[0] * b[1] - a[1] * b[0]).toBeCloseTo(0, 4)
        expect(a[0] * b[0] + a[1] * b[1]).toBeGreaterThan(0)
      })
    }
    expect(strict).toBeGreaterThan(30)
    expect(shrunk).toBeGreaterThan(100)
  })

  it("divides a side between the fillets that overrun it, by what each asks for", () => {
    const radii = (shape: Curve) =>
      read(shape).flatMap((piece) => (piece.kind === "arc" ? [piece.radius] : []))
    for (const radius of radii(curve(box(20), { fillet: 12, fit: true })))
      expect(radius).toBeCloseTo(10, 9)
    // 15 and 5 on a side of 10 keep their ratio. The corners at the other end have room.
    const mixed = radii(
      curve([[0, 0], { to: [10, 0], fillet: 15 }, { to: [10, 40], fillet: 4 }, [0, 40]], {
        fillet: 5,
        fit: true,
      }),
    )
    expect(mixed.map((radius) => Math.round(radius * 1e6) / 1e6)).toEqual([
      6.666667, 4, 5, 3.333333,
    ])
    // Smooth fillets reach 1.528 radii along a side, so two of them fill 20 units at 6.54.
    const smooth = curve(box(20), { fillet: 12, smooth: true, fit: true })
    const largest = curve(box(20), { fillet: 10 / 1.528, smooth: true })
    const outlineOf = read(largest)
    for (const point of points(smooth)) expect(distance(point, outlineOf)).toBeLessThan(1e-6)
  })

  it("follows a side down to nothing without a jump", () => {
    const shapes: Record<string, (side: number) => Curve> = {
      lines: (side) =>
        curve(
          [
            [0, 0],
            [side, 0],
            [side + 10, 40],
            [0, 40],
          ],
          { fillet: 12, fit: true },
        ),
      smooth: (side) =>
        curve(
          [
            [0, 0],
            [side, 0],
            [side + 10, 40],
            [0, 40],
          ],
          { fillet: 12, smooth: true, fit: true },
        ),
      "a line and an arc": (side) =>
        curve([[0, 0], [side, 0], { to: [side, 40], through: [side + 15, 20] }, [0, 40]], {
          fillet: 12,
          fit: true,
        }),
      "two arcs": (side) =>
        curve(
          [
            { to: [0, 0], through: [side / 2, side / 3] },
            { to: [side, 0], through: [side / 2, -side / 4] },
          ],
          { fillet: 4, fit: true },
        ),
      route: (side) =>
        curve(
          [
            [0, 0],
            [40, 0],
            [40, side],
            [90, side],
          ],
          { fillet: 12, open: true, fit: true },
        ),
    }
    for (const [name, shape] of Object.entries(shapes)) {
      let last = shape(40)
      for (let side = 39.9; side > -0.05; side -= 0.1) {
        // Two arcs go as one, so that shape ends before its last side does.
        const least = name === "two arcs" ? 0.1 : 0
        const now = shape(Math.max(least, Math.round(side * 10) / 10))
        const before = read(last)
        const moved = Math.max(...points(now).map((point) => distance(point, before)))
        expect({ name, side, jumped: moved > 0.5 }).toEqual({ name, side, jumped: false })
        last = now
      }
    }
  })

  it("keeps a corner sharp where no fillet fits", () => {
    const back: Point[] = [
      [0, 0],
      [40, 0],
      [10, 0],
    ]
    expect(() => curve(back, { fillet: 5, open: true })).toThrow(/^A fillet of 5 is larger/)
    expect(points(curve(back, { fillet: 5, open: true, fit: true }))).toEqual(back)
    // A side of no length leaves its neighbors to meet in one corner.
    const route: Point[] = [
      [0, 0],
      [40, 0],
      [40, 0],
      [40, 30],
    ]
    expect(() => curve(route, { open: true })).toThrow(/^Two steps in a row end at 40 0/)
    expect(points(curve(route, { fillet: 5, open: true, fit: true }))).toEqual(
      route.toSpliced(2, 1),
    )
    expect(() => curve(route.slice(1, 3), { fillet: 5, fit: true })).toThrow(
      new RangeError("A curve needs two steps that are apart"),
    )
  })

  it("rejects a fillet larger than its corner, a collapsed offset and arcs that cannot be drawn", () => {
    const corners: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]
    const square = curve(corners)
    expect(() => curve(corners, { fillet: 6 })).toThrow(/^A fillet of 6 is larger than the corner/)
    expect(() => offset(square, -5)).toThrow(RangeError)
    expect(() => offset(circle(4), -4)).toThrow(RangeError)
    expect(() => curve([[0, 0], { to: [10, 0], through: [20, 0] }])).toThrow(
      new RangeError("An arc through 20 0 needs three points that are not in a line"),
    )
    expect(() =>
      curve([
        [0, 0],
        [Number.NaN, 1],
        [2, 2],
      ]),
    ).toThrow(RangeError)
    expect(() =>
      space.extrude(
        curve(
          [
            [0, 0],
            [1, 1],
          ],
          { open: true },
        ),
        { depth: 1 },
      ),
    ).toThrow(new TypeError("An outline must be a closed curve"))
  })
})
