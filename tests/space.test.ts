import { describe, expect, it } from "vitest"

import {
  circle,
  curve,
  points as sample,
  toSvg,
  turn,
  type Point,
  type Point3,
} from "../src/index.ts"
import * as space from "../src/space.ts"
import { Lens } from "../src/space/camera.ts"
import { Covers } from "../src/space/cover.ts"
import { look, pack } from "../src/space/shape.ts"
import { cross, dot, minus, mix, times, add, unit } from "../src/space/vector.ts"

function strokes(svg: string, weight: number): number {
  const path = svg.match(
    new RegExp(
      `<path d="([^"]*)" stroke-width="calc\\(var\\(--fig-weight, 1\\) \\* ${weight}px\\)"`,
    ),
  )
  return path?.[1]?.match(/L/g)?.length ?? 0
}
/** The total length of the lines drawn at one weight. */
function drawn(svg: string, weight: number): number {
  const path = svg.match(
    new RegExp(
      `<path d="([^"]*)" stroke-width="calc\\(var\\(--fig-weight, 1\\) \\* ${weight}px\\)"`,
    ),
  )
  let length = 0,
    at: number[] = []
  for (const [, command, x, y] of path?.[1]?.matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g) ?? []) {
    const next = [Number(x), Number(y)]
    if (command === "L") length += Math.hypot(next[0]! - at[0]!, next[1]! - at[1]!)
    at = next
  }
  return length
}
const outline = 1.3,
  crease = 0.75,
  hidden = 0.7

function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

/** An independent answer: fan the face into triangles and intersect one ray at a time. */
function blocked(point: Point3, { eye, solids }: { eye: Point3; solids: readonly space.Solid[] }) {
  const ray = minus(eye, point)
  let nearest = Infinity
  for (const { points, faces } of solids)
    for (const { loops, normal } of faces) {
      const slope = dot(normal, ray)
      if (Math.abs(slope) < 1e-9) continue
      const t = dot(normal, minus(points[loops[0]![0]!]!, point)) / slope
      if (t < -1e-3 || t > 1) continue
      const hit = add(point, times(ray, t))
      let winding = 0
      for (const loop of loops)
        loop.forEach((index, i) => {
          const a = minus(points[loop.at(i - 1)!]!, hit),
            b = minus(points[index]!, hit)
          winding += Math.atan2(dot(normal, cross(a, b)), dot(a, b))
        })
      if (Math.abs(winding) > Math.PI) nearest = Math.min(nearest, t * Math.hypot(...ray))
    }
  return nearest
}

describe("hidden lines", () => {
  it("shows nine edges of a cube and dashes the other three on request", () => {
    const cube = space.box([40, 40, 40])
    const plain = toSvg(space.view(space.camera(), [{ solid: cube }]).mark)
    expect(strokes(plain, outline)).toBe(6)
    expect(strokes(plain, crease)).toBe(3)
    expect(plain).not.toContain("stroke-dasharray")
    const xray = toSvg(space.view(space.camera(), [{ solid: cube, hidden: true }]).mark)
    expect(strokes(xray, hidden)).toBe(3)
  })

  it("hides a wire behind a wall and shows it again through a hole", () => {
    const wall = space.sheet(
      [
        [0, -50, -50],
        [0, 50, -50],
        [0, 50, 50],
        [0, -50, 50],
      ],
      [
        [
          [0, -10, -10],
          [0, 10, -10],
          [0, 10, 10],
          [0, -10, 10],
        ],
      ],
    )
    const front = space.camera({ azimuth: 0, elevation: 0 })
    const rod: space.Part = {
      wires: [
        [
          [-20, -80, 0],
          [-20, 80, 0],
        ],
      ],
    }
    const { mark, sees } = space.view(front, [{ solid: wall }, rod])
    expect(toSvg(mark)).toContain('d="M-80 0L-50 0M-10 0L10 0M50 0L80 0"')
    expect(sees([-20, 0, 0])).toBe(true)
    expect(sees([-20, 30, 0])).toBe(false)
    expect(sees([20, 30, 0])).toBe(true)
  })

  for (const distance of [Infinity, 420])
    it(`agrees with ray casting on random ${distance < Infinity ? "perspective" : "parallel"} scenes`, () => {
      const next = random(distance < Infinity ? 7 : 11)
      let checked = 0,
        covered = 0
      for (let scene = 0; scene < 14; scene++) {
        const solids = Array.from({ length: 6 }, (_, i) => {
          const base =
            i % 3 === 0
              ? space.box([20 + 40 * next(), 20 + 40 * next(), 20 + 40 * next()])
              : i % 3 === 1
                ? space.lathe(
                    [
                      [12, 0],
                      [30, 0],
                      [30, 25],
                      [12, 25],
                    ],
                    { ring: true, steps: 18 },
                  )
                : space.extrude(
                    Array.from({ length: 10 }, (__, k): Point => {
                      const r = k % 2 ? 14 : 38
                      return [r * Math.cos((k * turn) / 10), r * Math.sin((k * turn) / 10)]
                    }),
                    { depth: 14 },
                  )
          return space.place(base, {
            rotate: { x: next() * turn, y: next() * turn, z: next() * turn },
            at: [next() * 120 - 60, next() * 120 - 60, next() * 120 - 60],
          })
        })
        const camera = space.camera({
          azimuth: next() * turn,
          elevation: next() * 2 - 1,
          distance,
        })
        const lens = new Lens(camera)
        const test = new Covers(
          solids.map((solid) => look(solid, { lens, points: pack(solid) })),
          { camera, lens, tolerance: 0.01 },
        )
        for (let k = 0; k < 60; k++) {
          const anywhere = (): Point3 => [
            next() * 200 - 100,
            next() * 200 - 100,
            next() * 200 - 100,
          ]
          const a = anywhere(),
            b = anywhere()
          const p = camera.see(a),
            q = camera.see(b)
          test.line.set([...p, ...q])
          const spans = Array.from({ length: test.search() }, (_, i) => [
            test.spans[i * 2]!,
            test.spans[i * 2 + 1]!,
          ])
          for (let s = 0.05; s < 1; s += 0.1) {
            // Nearness weighs the two ends when a screen fraction maps back to the model.
            const weight = distance < Infinity ? q[2] / p[2] : 1
            const at = mix(a, b, (s * weight) / (1 - s + s * weight))
            const edge = spans.some((span) => span.some((end) => Math.abs(end - s) < 0.004))
            if (edge) continue
            const eye =
              distance < Infinity ? times(camera.out, distance) : add(at, times(camera.out, 900))
            const hit = blocked(at, { eye, solids })
            if (hit < 0.2) continue
            checked++
            if (hit < Infinity) covered++
            const answer = spans.some(([from, to]) => s > from! && s < to!)
            expect(answer).toBe(hit < Infinity)
          }
        }
      }
      expect(checked).toBeGreaterThan(7000)
      expect(covered).toBeGreaterThan(700)
    })
})

/** How far a drawing extends along a direction. */
function reach(ends: readonly Point[], [x, y]: Point): number {
  return Math.max(...ends.map(([u, v]) => u * x + v * y))
}

const folds = ({ edges }: space.Solid) => edges.filter((edge) => edge.crease).length

function travel(path: readonly Point3[]): number {
  return path.slice(1).reduce((sum, to, i) => sum + Math.hypot(...minus(to, path[i]!)), 0)
}

function volume({ points, faces }: space.Solid): number {
  let sum = 0
  for (const { loops } of faces)
    for (const loop of loops)
      for (let i = 1; i + 1 < loop.length; i++)
        sum += dot(points[loop[0]!]!, cross(points[loop[i]!]!, points[loop[i + 1]!]!)) / 6
  return sum
}

const cylinder = (radius: number) =>
  space.lathe(
    [
      [0, -40],
      [radius, -40],
      [radius, 40],
      [0, 40],
    ],
    { steps: 96 },
  )
/** A wire behind a block at the origin, drawn in equal pieces. */
const behind = (count: number) =>
  Array.from({ length: count + 1 }, (_, i): Point3 => [-30, (i / count) * 20 - 10, 20])
const hatching = (light: Point3, parts: space.Part[]) =>
  strokes(toSvg(space.view(space.camera(), parts, { light }).mark), 0.45)

/** The length of every edge and outline of a pin with this many facets. */
function rim(steps: number): number {
  const pin = space.lathe(
    [
      [0, 0],
      [10, 0],
      [10, 20],
      [0, 20],
    ],
    { steps },
  )
  const svg = toSvg(space.view(space.camera(), [{ solid: pin }]).mark)
  return drawn(svg, outline) + drawn(svg, crease)
}

describe("drawing", () => {
  it("draws a rim whole when its facets are shorter than a third of a pixel", () => {
    expect(rim(360) / rim(60)).toBeCloseTo(1, 2)
  })

  it("keeps a wire hidden however finely it is divided", () => {
    const block = space.box([40, 40, 40])
    for (const count of [1, 50, 400]) {
      const { mark } = space.view(space.camera(), [{ solid: block }, { wires: [behind(count)] }])
      expect(strokes(toSvg(mark), 0.9)).toBe(0)
    }
  })

  it("hatches a shadow only where a solid stands between the floor and the light", () => {
    const floor = space.box([200, 200, 2])
    const post = space.place(space.box([20, 20, 60]), { at: [0, 0, 2] })
    const ground: space.Part = { solid: floor, shade: "cast" }
    const low: Point3 = [0.2, 1, 0.8]
    // The floor's own far walls face away from the light but also from the camera.
    expect(hatching(low, [ground])).toBe(0)
    const short = hatching([0.2, 1, 3], [ground, { solid: post }]),
      long = hatching(low, [ground, { solid: post }])
    expect(short).toBeGreaterThan(0)
    expect(long).toBeGreaterThan(short)
  })

  it("stops lines at the lens when the camera stands inside the scene", () => {
    const { mark, sees } = space.view(space.camera({ azimuth: 0, elevation: 0, distance: 50 }), [
      { solid: space.place(space.box([10, 10, 10]), { at: [-40, 0, -5] }) },
      {
        wires: [
          [
            [-100, 8, 0],
            [200, 8, 0],
          ],
        ],
      },
    ])
    const svg = toSvg(mark)
    expect(svg).not.toMatch(/NaN|Infinity/)
    expect(strokes(svg, 0.9)).toBe(1)
    expect(sees([60, 0, 0])).toBe(false)
    expect(sees([0, 0, 0])).toBe(true)
  })

  it("draws nothing for a line seen end on", () => {
    const { mark } = space.view(space.camera({ azimuth: 0, elevation: 0 }), [
      {
        wires: [
          [
            [0, 0, 0],
            [30, 0, 0],
          ],
        ],
      },
    ])
    expect(toSvg(mark)).not.toContain("<path")
  })

  it("rejects shapes and wires it could only draw wrongly", () => {
    const line: Point[] = [
      [0, 0],
      [5, 5],
      [9, 9],
    ]
    expect(() => space.extrude(line, { depth: 2 })).toThrow("enclose an area")
    expect(() => space.box([0, 4, 4])).toThrow(RangeError)
    const wires: Point3[][] = [
      [
        [0, 0, 0],
        [Number.NaN, 0, 0],
      ],
    ]
    expect(() => space.view(space.camera(), [{ wires }])).toThrow("finite")
  })
})

describe("solids", () => {
  it("traces the seam of crossing rods at the radius of both", () => {
    const rod = cylinder(10)
    const beam = space.place(cylinder(14), { rotate: { x: turn / 4 } })
    const wires = space.seam(rod, beam)
    expect(wires.length).toBeGreaterThan(100)
    for (const [x, y, z] of wires.flat()) {
      expect(Math.hypot(x, y)).toBeCloseTo(10, 1)
      expect(Math.hypot(x, z)).toBeCloseTo(14, 1)
    }
    // Two closed loops, one on each side, leave no loose end.
    const ends = new Map<string, number>()
    for (const end of wires.flat()) {
      const key = end.map((v) => Math.round(v * 1e4) / 1e4 + 0).join(" ")
      ends.set(key, (ends.get(key) ?? 0) + 1)
    }
    expect([...ends.values()].filter((count) => count % 2)).toEqual([])
    expect(space.seam(rod, space.place(beam, { at: [90, 0, 0] }))).toEqual([])
  })

  const washer = space.lathe(
    [
      [10, 0],
      [30, 0],
      [30, 8],
      [10, 8],
    ],
    { ring: true, steps: 120 },
  )
  it("closes every builder with its faces pointing out", () => {
    const solids = {
      box: space.box([2, 3, 4]),
      washer,
      ball: space.sphere(10),
      plate: space.extrude(
        [
          [0, 0],
          [0, 20],
          [20, 20],
          [20, 0],
        ],
        {
          depth: 5,
          holes: [
            [
              [5, 5],
              [15, 5],
              [15, 15],
              [5, 15],
            ],
          ],
        },
      ),
      loop: space.tube(
        Array.from({ length: 80 }, (_, i): Point3 => {
          const t = (i / 80) * turn
          return [30 * Math.cos(t), 30 * Math.sin(t), 9 * Math.sin(3 * t)]
        }),
        { radius: 4, closed: true, steps: 24 },
      ),
    }
    for (const solid of Object.values(solids)) {
      expect(solid.closed).toBe(true)
      expect(volume(solid)).toBeGreaterThan(0)
    }
    expect(volume(solids.box)).toBeCloseTo(24)
    expect(volume(solids.plate)).toBeCloseTo(1500)
    expect(volume(solids.ball) / ((4 / 3) * Math.PI * 1000)).toBeCloseTo(1, 1)
  })

  it("halves a ring and caps it with two section faces", () => {
    const half = space.cut(washer, { normal: [0, 1, 0], offset: 0.3 })
    expect(half.closed).toBe(true)
    const caps = half.faces.filter((face) => face.section)
    expect(caps).toHaveLength(1)
    expect(caps[0]!.loops).toHaveLength(2)
    const through = space.cut(washer, { normal: [0, 1, 0] })
    expect(through.closed).toBe(true)
    expect(volume(through) / volume(washer)).toBeCloseTo(0.5, 5)
  })

  it("opens a wedge where several planes overlap", () => {
    const open = space.cut(washer, [{ normal: [1, 0, 0] }, { normal: [0, 1, 0] }])
    expect(open.closed).toBe(true)
    expect(volume(open) / volume(washer)).toBeCloseTo(0.75, 5)
    expect(open.faces.filter((face) => face.section)).toHaveLength(2)
  })

  it("keeps volume under any cut", () => {
    const next = random(5)
    const star = space.extrude(
      Array.from({ length: 14 }, (_, k): Point => {
        const r = k % 2 ? 16 : 40
        return [r * Math.cos((k * turn) / 14), r * Math.sin((k * turn) / 14)]
      }),
      {
        depth: 20,
        holes: [
          Array.from({ length: 12 }, (_, k): Point => [
            9 * Math.cos((k * turn) / 12),
            9 * Math.sin((k * turn) / 12),
          ]),
        ],
      },
    )
    for (let i = 0; i < 60; i++) {
      const normal = unit([next() - 0.5, next() - 0.5, next() - 0.5])
      const offset = next() * 30 - 10
      const solid = i % 2 ? star : washer
      const one = space.cut(solid, { normal, offset }),
        other = space.cut(solid, { normal: times(normal, -1), offset: -offset })
      expect(one.closed && other.closed).toBe(true)
      expect(volume(one) + volume(other)).toBeCloseTo(volume(solid), 3)
    }
  })

  it("leaves a solid alone when the plane only touches it, and nothing when it is all in front", () => {
    const cube = space.box([10, 10, 10])
    const same = space.cut(cube, { normal: [0, 0, 1], offset: 10 })
    expect(volume(same)).toBeCloseTo(1000)
    expect(same.faces.some((face) => face.section)).toBe(false)
    expect(space.cut(cube, { normal: [0, 0, 1], offset: -1 }).faces).toHaveLength(0)
    expect(space.cut(cube, { normal: [0, 0, 1], offset: 0 }).faces).toHaveLength(0)
  })
})

/** An independent answer: count the faces a ray from the point crosses. */
function contains({ points, faces }: space.Solid, point: Point3): boolean {
  const ray = unit([0.3127, 0.5413, 0.7801])
  let odd = false
  for (const { loops, normal } of faces) {
    const slope = dot(normal, ray)
    if (Math.abs(slope) < 1e-12) continue
    const t = dot(normal, minus(points[loops[0]![0]!]!, point)) / slope
    if (t <= 0) continue
    const hit = add(point, times(ray, t))
    let winding = 0
    for (const loop of loops)
      loop.forEach((index, i) => {
        const a = minus(points[loop.at(i - 1)!]!, hit),
          b = minus(points[index]!, hit)
        winding += Math.atan2(dot(normal, cross(a, b)), dot(a, b))
      })
    if (Math.abs(winding) > Math.PI) odd = !odd
  }
  return odd
}

const rod = (radius: number, length: number) =>
  space.lathe(
    [
      [0, 0],
      [radius, 0],
      [radius, length],
      [0, length],
    ],
    { steps: 24 },
  )
const draw = (solid: space.Solid, camera = space.camera()) =>
  toSvg(space.view(camera, [{ solid }]).mark)
const lone = (solid: space.Solid) => solid.edges.filter((edge) => edge.faces.length % 2).length

describe("joining and carving", () => {
  const shapes = [
    (next: () => number) => space.box([10 + 30 * next(), 10 + 30 * next(), 10 + 30 * next()]),
    (next: () => number) => rod(5 + 15 * next(), 10 + 40 * next()),
    (next: () => number) => space.sphere(8 + 16 * next(), { steps: 16 }),
  ]
  const posed = (next: () => number) =>
    space.place(shapes[Math.floor(next() * 3)]!(next), {
      rotate: { x: next() * turn, y: next() * turn, z: next() * turn },
      at: [next() * 30 - 15, next() * 30 - 15, next() * 30 - 15],
    })
  // Flush and coincident placements: shared faces, a face inside another, the same solid twice.
  const block = space.box([20, 20, 20])
  const flush: [string, space.Solid, space.Solid][] = [
    ["the same box", block, block],
    ["boxes face to face", block, space.place(block, { at: [20, 0, 0] })],
    ["boxes sharing part of a face", block, space.place(block, { at: [12, 7, 0] })],
    ["a box sharing its top", block, space.place(space.box([8, 8, 6]), { at: [0, 0, 14] })],
    ["a boss on a box", block, space.place(rod(5, 9), { at: [0, 0, 20] })],
    ["a hole ending on a face", block, space.place(rod(5, 12), { at: [3, -2, 8] })],
    [
      "a rod along an edge",
      block,
      space.place(rod(4, 30), { rotate: { y: turn / 4 }, at: [-15, 10, 20] }),
    ],
    [
      "a box standing on an edge",
      block,
      space.place(block, { rotate: { z: turn / 8 }, at: [0, 0, 20] }),
    ],
    [
      "a rod touching a box face along a line",
      rod(10, 20),
      space.place(block, { at: [-20, 0, 0] }),
    ],
    ["a box corner on a rod axis", rod(10, 20), space.place(block, { at: [-10, -10, 0] })],
  ]
  // On a grid of 5 and turned by quarters, shapes share faces, edges, corners and tangent lines.
  const snapped = (next: () => number) => {
    const size = () => 10 * (1 + Math.floor(next() * 3))
    const shape = [
      () => space.box([size(), size(), size()]),
      () => rod(10, 20),
      () => space.sphere(10, { steps: 16 }),
    ][Math.floor(next() * 3)]!()
    const step = () => Math.floor(next() * 4) * 5 - 10
    return space.place(shape, {
      rotate: { x: (Math.floor(next() * 2) * turn) / 4, z: (Math.floor(next() * 4) * turn) / 4 },
      at: [step(), step(), step()],
    })
  }
  const next = random(3)
  const pairs: [string, space.Solid, space.Solid][] = Array.from({ length: 48 }, (_, i) => {
    const pose = i % 2 ? snapped : posed
    return [`${i % 2 ? "snapped" : "random"} pair ${i}`, pose(next), pose(next)]
  })

  for (const [name, a, b] of [...flush, ...pairs])
    it(`adds up volumes and agrees with ray casting for ${name}`, () => {
      const joined = space.join(a, b),
        shared = space.overlap(a, b),
        carved = space.carve(a, b)
      for (const solid of [joined, shared, carved]) {
        expect(solid.closed).toBe(true)
        expect(lone(solid)).toBe(0)
      }
      const scale = volume(a) + volume(b)
      expect((volume(joined) + volume(shared) - volume(a) - volume(b)) / scale).toBeCloseTo(0, 6)
      expect((volume(carved) + volume(shared) - volume(a)) / scale).toBeCloseTo(0, 6)
      const dots = random(name.length)
      for (let k = 0; k < 120; k++) {
        const point: Point3 = [dots() * 70 - 35, dots() * 70 - 35, dots() * 70 - 35]
        const inA = contains(a, point),
          inB = contains(b, point)
        expect(contains(joined, point)).toBe(inA || inB)
        expect(contains(shared, point)).toBe(inA && inB)
        expect(contains(carved, point)).toBe(inA && !inB)
      }
    })

  it("draws the same lines for two flush boxes as for one long box", () => {
    const half = space.box([20, 20, 20])
    const pair = space.join(
      space.place(half, { at: [-10, 0, 0] }),
      space.place(half, { at: [10, 0, 0] }),
    )
    const whole = draw(space.box([40, 20, 20]))
    // The seam splits some edges in two, so compare how much is drawn rather than how many lines.
    expect(drawn(draw(pair), outline)).toBeCloseTo(drawn(whole, outline), 2)
    expect(drawn(draw(pair), crease)).toBeCloseTo(drawn(whole, crease), 2)
  })

  it("leaves a drilled rod smooth where the hole does not show", () => {
    const shaft = rod(20, 80)
    const drill = space.place(rod(6, 30), { rotate: { x: -turn / 4 }, at: [0, 0, 40] })
    const drilled = space.carve(shaft, drill)
    const back = space.camera({ azimuth: turn / 2 + turn / 4, elevation: 0.3 })
    expect(draw(drilled, back)).toBe(draw(shaft, back))
    const front = space.camera({ azimuth: turn / 4, elevation: 0.3 })
    expect(draw(drilled, front)).not.toBe(draw(shaft, front))
  })

  it("cuts and carves in either order", () => {
    const shaft = rod(20, 80)
    const drill = space.place(rod(6, 50), { rotate: { x: turn / 4 }, at: [0, 25, 40] })
    const plane: space.Plane = { normal: [0, -1, 0] }
    const first = space.cut(space.carve(shaft, drill), plane),
      second = space.carve(space.cut(shaft, plane), drill)
    expect(volume(first)).toBeCloseTo(volume(second), 6)
    for (const solid of [first, second]) {
      expect(solid.closed).toBe(true)
      expect(solid.faces.some((face) => face.section)).toBe(true)
    }
  })

  it("refuses an open surface", () => {
    const pane = space.sheet([
      [0, 0, 0],
      [10, 0, 0],
      [0, 10, 0],
    ])
    expect(() => space.join(block, pane)).toThrow(RangeError)
    expect(() => space.carve(pane, block)).toThrow("closed solids")
  })
})

const square = (half: number): Point[] => [
  [-half, -half],
  [half, -half],
  [half, half],
  [-half, half],
]
const level = (z: number, half: number) => square(half).map(([x, y]): Point3 => [x, y, z])

describe("sweeps, lofts and rims", () => {
  it("sweeps a profile along a path without twisting it", () => {
    const straight = space.sweep(square(2), {
      path: [
        [0, 0, 0],
        [0, 0, 10],
        [0, 0, 30],
      ],
    })
    expect(straight.closed).toBe(true)
    expect(volume(straight)).toBeCloseTo(480)
    const ring = space.sweep(square(2), {
      path: Array.from({ length: 48 }, (_, i): Point3 => [
        40 * Math.cos((i / 48) * turn),
        40 * Math.sin((i / 48) * turn),
        0,
      ]),
      closed: true,
    })
    expect(ring.closed).toBe(true)
    expect(volume(ring) / (16 * 40 * turn)).toBeCloseTo(1, 2)
  })

  it("draws the whole outline of blocks, cones and coarse balls where they end", () => {
    const plate = curve(
      [
        [-75, -48],
        [75, -48],
        [75, 48],
        [-75, 48],
      ],
      { fillet: 8 },
    )
    const block = space.extrude(plate, { depth: 72, rim: { round: 5 } })
    const cone = space.lathe(
      [
        [0, -34],
        [26, -34],
        [27, -22],
        [20, 6],
        [10, 30],
        [0, 42],
      ],
      { steps: 36 },
    )
    for (let i = 0; i < 72; i++) {
      const camera = space.camera({
        azimuth: (i / 72) * turn,
        elevation: [0, 0.2, 0.6, 1][i % 4]!,
        zoom: 2,
      })
      for (const [solid, over, short] of [
        [block, 0.5, 0.1],
        [space.extrude(square(40), { depth: 50, rim: { round: 4 } }), 0.6, 0.1],
        [cone, 3, 2],
        [space.sphere(20, { steps: 12 }), 3, 0.1],
      ] as const) {
        const svg = toSvg(space.view(camera, [{ solid, shade: false }]).mark)
        const lines = [...svg.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]): Point => [
          Number(x),
          Number(y),
        ])
        const corners = solid.points.map((point) => camera.project(point))
        // A silhouette's perimeter is its mean reach over a full turn, so a gap shows as a shortfall.
        let perimeter = 0
        for (let side = 0; side < 360; side++) {
          const x = Math.cos((side / 360) * turn),
            y = Math.sin((side / 360) * turn)
          const edge = reach(corners, [x, y]),
            past = reach(lines, [x, y]) - edge
          perimeter += (edge * turn) / 360
          expect(past).toBeLessThan(over)
          expect(past).toBeGreaterThan(-short)
        }
        expect(drawn(svg, outline) / perimeter).toBeGreaterThan(0.97)
      }
    }
  })

  it("keeps the creases of a solid when it is cut", () => {
    const tube = space.tube(
      [
        [0, 0, -40],
        [0, 0, 40],
      ],
      { radius: 10, steps: 6 },
    )
    const half = space.cut(tube, { normal: [0, 0, 1] })
    // Six sides that read as one round surface, so only the two ends are drawn.
    expect(folds(tube)).toBe(12)
    expect(folds(half)).toBe(12)
  })

  it("keeps the profile's full width around sharp corners and out of the plane", () => {
    const next = random(31)
    for (let trial = 0; trial < 20; trial++) {
      // Each leg climbs, so no corner is sharp enough for the profile to run into itself.
      const path = Array.from({ length: 6 }, (_, i): Point3 => [next() * 60, next() * 60, i * 60])
      const bar = space.sweep(square(2), { path })
      expect(bar.closed).toBe(true)
      expect(volume(bar) / (16 * travel(path))).toBeCloseTo(1, 9)
    }
    const border = curve([
      [-100, -60],
      [100, -60],
      [100, 60],
      [-100, 60],
    ])
    const frame = space.sweep(circle(5), {
      path: sample(border).map(([x, y]): Point3 => [x, y, 0]),
      closed: true,
    })
    const area = volume(space.extrude(circle(5), { depth: 1 }))
    expect(volume(frame) / (area * 640)).toBeCloseTo(1, 9)
    const knot = Array.from({ length: 160 }, (_, i): Point3 => {
      const t = (i / 160) * turn
      return [
        40 * Math.sin(t) + 80 * Math.sin(2 * t),
        40 * Math.cos(t) - 80 * Math.cos(2 * t),
        -40 * Math.sin(3 * t),
      ]
    })
    const tied = space.sweep(square(4), { path: knot, closed: true })
    expect(tied.closed).toBe(true)
    expect(volume(tied) / (64 * travel([...knot, knot[0]!]))).toBeCloseTo(1, 2)
    expect(() =>
      space.sweep(square(2), {
        path: [
          [0, 0, 0],
          [10, 0, 0],
          [0, 0, 0],
        ],
      }),
    ).toThrow(RangeError)
  })

  it("lofts closed sections into a solid and open ones into a surface", () => {
    const frustum = space.loft([level(0, 10), level(12, 5)])
    expect(frustum.closed).toBe(true)
    expect(volume(frustum)).toBeCloseTo((12 / 3) * (400 + 100 + 200))
    const blade = space.loft(
      [0, 1, 2].map((k) =>
        Array.from({ length: 4 }, (_, j): Point3 => [j * 4, 20 + k * 10, j * j * k * 0.5]),
      ),
      { open: true },
    )
    expect(blade.closed).toBe(false)
    expect(blade.edges.filter((edge) => edge.crease)).toHaveLength(10)
    expect(() => space.loft([level(0, 10), level(5, 5).slice(1)])).toThrow("same number")
    expect(() =>
      space.loft([level(0, 10), level(5, 5).map(([x, y, z], i): Point3 => [x, y, z + i])]),
    ).toThrow("flat")
  })

  it("rounds and bevels the rims of an extrusion", () => {
    const plain = volume(space.extrude(square(20), { depth: 10 }))
    const round = space.extrude(square(20), { depth: 10, rim: { round: 3 }, holes: [square(5)] })
    expect(round.closed).toBe(true)
    // Each rounded edge loses a corner of 3 by 3 less a quarter circle, along the edge's length.
    const corner = 9 - (Math.PI * 9) / 4
    const loss = 2 * corner * (4 * 40 + 4 * 10)
    expect(volume(round) / (plain - 1000 - loss)).toBeCloseTo(1, 2)
    const bevel = space.extrude(square(20), { depth: 10, rim: { bevel: 2 } })
    // Four rings of edges around the levels, and a corner on each of three bands.
    expect(bevel.edges.filter((edge) => edge.crease)).toHaveLength(4 * 4 + 3 * 4)
    expect(() => space.extrude(square(20), { depth: 4, rim: { round: 3 } })).toThrow("depth")
    expect(() => space.extrude(square(2), { depth: 10, rim: { round: 3 } })).toThrow("fit")
  })
})

type Sample = { x: number; y: number }
/** Each part's own markup, found by the data-part attribute every test part carries. */
function groups(svg: string): Map<number, string> {
  return new Map(
    [...svg.matchAll(/<g data-part="(\d+)">(.*?)<\/g>/g)].map((m) => [Number(m[1]), m[2]!]),
  )
}
/** The ray through a point of the drawing, for a camera at the origin with zoom 1. */
function sight(camera: space.Camera, { x, y }: Sample): { from: Point3; along: Point3 } {
  const across = add(times(camera.right, x), times(camera.up, -y))
  return camera.distance < Infinity
    ? {
        from: times(camera.out, camera.distance),
        along: add(times(camera.out, -camera.distance), across),
      }
    : { from: add(across, times(camera.out, 1000)), along: times(camera.out, -1) }
}
/** What a ray meets first, by the same fan test as blocked. */
function meet(
  { from, along }: { from: Point3; along: Point3 },
  solids: readonly space.Solid[],
): { solid: number; normal: Point3; at: Point3 } | undefined {
  let best: { solid: number; normal: Point3; at: Point3 } | undefined,
    nearest = Infinity
  solids.forEach(({ points, faces }, s) => {
    for (const { loops: rings, normal } of faces) {
      const slope = dot(normal, along)
      if (Math.abs(slope) < 1e-9) continue
      const t = dot(normal, minus(points[rings[0]![0]!]!, from)) / slope
      if (t <= 0 || t >= nearest) continue
      const hit = add(from, times(along, t))
      let winding = 0
      for (const ring of rings)
        ring.forEach((index, i) => {
          const a = minus(points[ring.at(i - 1)!]!, hit),
            b = minus(points[index]!, hit)
          winding += Math.atan2(dot(normal, cross(a, b)), dot(a, b))
        })
      if (Math.abs(winding) > Math.PI) {
        nearest = t
        best = { solid: s, normal: slope < 0 ? normal : times(normal, -1), at: hit }
      }
    }
  })
  return best
}
const first = (line: { from: Point3; along: Point3 }, solids: readonly space.Solid[]) =>
  meet(line, solids)?.solid ?? -1

// Path data keeps two decimals, so a dot may land a hundredth of a unit off its edge.
const close = (point: Point3, test: (p: Point3) => boolean) =>
  [
    [0, 0],
    [0.03, 0],
    [-0.03, 0],
    [0, 0.03],
    [0, -0.03],
  ].some(([dx, dy]) => test([point[0] + dx!, point[1] + dy!, 0]))

describe("stipple", () => {
  // One face, so every dot lies on z = 0.
  const plate = space.sheet([
    [-100, -100, 0],
    [100, -100, 0],
    [100, 100, 0],
    [-100, 100, 0],
  ])
  const tower = space.place(space.box([40, 40, 90]), { at: [-30, -30, 0] })
  const screen = space.place(space.box([60, 8, 40]), { at: [60, 40, 0] })
  const light: Point3 = [-0.7, 0.5, 0.6]
  const solids = [plate, tower, screen]
  /** Dots as points on top of the plate, found by casting their rays back onto it. */
  function dots(camera: space.Camera): Point3[] {
    const parts: space.Part[] = [
      { solid: plate, shade: "cast", hatch: "dot", pitch: 6, attrs: { "data-part": 0 } },
      { solid: tower },
      { solid: screen },
    ]
    const markup = groups(toSvg(space.view(camera, parts, { light }).mark)).get(0) ?? ""
    const d = markup.match(/<path d="([^"]*h0)"/)?.[1] ?? ""
    return [...d.matchAll(/M([-\d.]+) ([-\d.]+)h0/g)].map((m) => {
      const { from, along } = sight(camera, { x: Number(m[1]), y: Number(m[2]) })
      return add(from, times(along, -from[2] / along[2]))
    })
  }
  const shadowed = (point: Point3) =>
    blocked(point, { eye: add(point, times(unit(light), 900)), solids: [tower, screen] }) < Infinity
  const seen = (camera: space.Camera, point: Point3) => {
    const [x, y] = camera.project(point)
    return first(sight(camera, { x, y }), solids) === 0
  }

  it("dots exactly the shadow that the camera can see, and stays put as the camera turns", () => {
    const cameras = [-0.6, 0.3, 1.2].map((azimuth) => space.camera({ azimuth, elevation: 0.6 }))
    const sets = cameras.map(dots)
    for (const [i, camera] of cameras.entries()) {
      const set = sets[i]!
      expect(set.length).toBeGreaterThan(50)
      for (const point of set) {
        expect(close(point, (p) => seen(camera, p))).toBe(true)
        expect(close(point, shadowed)).toBe(true)
      }
      // Every visible spot in shadow, away from the shadow's edge, has a dot within reach.
      const next = random(i + 1)
      let checked = 0
      for (let k = 0; k < 1500; k++) {
        const at: Point3 = [next() * 200 - 100, next() * 200 - 100, 0]
        const ring = Array.from({ length: 8 }, (_, j): Point3 => {
          const angle = (j / 8) * turn
          return [at[0] + 6 * Math.cos(angle), at[1] + 6 * Math.sin(angle), 0]
        })
        if (![at, ...ring].every((p) => shadowed(p) && seen(camera, p))) continue
        checked++
        const gap = Math.min(...set.map((p) => Math.hypot(...minus(p, at))))
        expect(gap).toBeLessThan(3 * 1.3)
      }
      expect(checked).toBeGreaterThan(20)
    }
    // A dot seen from two sides is the same dot.
    for (const point of sets[0]!) {
      if (!seen(cameras[1]!, point)) continue
      const twin = Math.min(...sets[1]!.map((p) => Math.hypot(...minus(p, point))))
      expect(twin).toBeLessThan(0.05)
    }
  })

  it("shows every dot on the near faces of a cube, however steeply it sees them", () => {
    const cube = space.box([40, 40, 40])
    for (const azimuth of [-1.4, -0.8, -0.2, 0.2, 0.8, 1.4]) {
      const camera = space.camera({ azimuth, elevation: 0.4 })
      // Lit from behind, so the three faces in view are in full shadow.
      const { mark } = space.view(camera, [{ solid: cube, shade: true, hatch: "dot", pitch: 5 }], {
        light: times(camera.out, -1),
      })
      // One dot in each square of 2.5 on three faces of 40 by 40.
      expect(toSvg(mark).match(/h0/g)).toHaveLength(3 * 16 * 16)
    }
  })
})

const widths = (markup = "") =>
  [...markup.matchAll(/stroke-width="calc\(var\(--fig-weight, 1\) \* ([\d.]+)px\)"/g)].map((m) =>
    Number(m[1]),
  )

const rail = (x: number): space.Part => ({
  wires: [
    [
      [x, -120, 0],
      [x, 120, 0],
    ],
  ],
  attrs: { "data-part": x < 0 ? 0 : 1 },
})

describe("line weight", () => {
  for (const distance of [Infinity, 300])
    it(`thins lines with distance by small steps under a ${distance < Infinity ? "perspective" : "parallel"} camera`, () => {
      const camera = space.camera({ azimuth: 0, elevation: 0.3, distance })
      const parts = [rail(-60), rail(60)]
      const plain = groups(toSvg(space.view(camera, parts).mark))
      expect(widths(plain.get(0))).toEqual([0.9])
      const faded = groups(toSvg(space.view(camera, parts, { fade: 1 }).mark))
      const near = widths(faded.get(1)),
        far = widths(faded.get(0))
      expect(Math.min(...near)).toBeGreaterThan(Math.max(...far))
      // A line that runs from near to far changes by a few percent at each step.
      const diagonal: space.Part = {
        wires: [
          [
            [120, -120, 0],
            [-120, 120, 0],
          ],
        ],
        attrs: { "data-part": 2 },
      }
      const steps = widths(
        groups(toSvg(space.view(camera, [...parts, diagonal], { fade: 1 }).mark)).get(2),
      ).toSorted((a, b) => a - b)
      expect(steps.length).toBeGreaterThan(4)
      for (let i = 1; i < steps.length; i++) expect(steps[i]! / steps[i - 1]!).toBeLessThan(1.1)
    })

  it("scales every line of a part by its weight", () => {
    const cube = space.box([40, 40, 40])
    const plain = widths(toSvg(space.view(space.camera(), [{ solid: cube, shade: true }]).mark))
    const heavy = widths(
      toSvg(space.view(space.camera(), [{ solid: cube, shade: true, weight: 2 }]).mark),
    )
    expect(heavy).toEqual(plain.map((w) => w * 2))
    expect(() => space.view(space.camera(), [{ solid: cube, weight: 0 }])).toThrow(RangeError)
    expect(() => space.view(space.camera(), [{ solid: cube }], { fade: 2 })).toThrow(RangeError)
  })
})

/** Directions of hatch segments on the drawing, in degrees from horizontal. */
function slopes(svg: string): number[] {
  const d = svg.match(/<path d="([^"]*)" stroke-width="calc\(var\(--fig-weight, 1\) \* 0.45px\)"/)
  return [...(d?.[1] ?? "").matchAll(/M([-\d.]+) ([-\d.]+)((?:L[-\d.]+ [-\d.]+)+)/g)].flatMap(
    (m) => {
      const points = [
        [m[1], m[2]],
        ...[...m[3]!.matchAll(/L([-\d.]+) ([-\d.]+)/g)].map((l) => [l[1], l[2]]),
      ].map(([x, y]) => [Number(x), Number(y)])
      return points.slice(1).map(([x, y], i) => {
        const [px, py] = points[i]!
        return (Math.atan2(Math.abs(y! - py!), Math.abs(x! - px!)) * 180) / Math.PI
      })
    },
  )
}

describe("hatch", () => {
  const side = space.camera({ azimuth: 0, elevation: 0 })
  const away: Point3 = [-1, 0.2, -0.3]

  it("rings a turned part and runs along a bar", () => {
    const wheel = space.lathe(
      [
        [0, 0],
        [50, 0],
        [50, 30],
        [0, 30],
      ],
      { steps: 48 },
    )
    const bar = space.place(cylinder(8), { rotate: { x: turn / 4 } })
    for (const solid of [wheel, bar]) {
      const svg = toSvg(
        space.view(side, [{ solid, shade: true, hatch: "contour", pitch: 3 }], { light: away })
          .mark,
      )
      const all = slopes(svg)
      expect(all.length).toBeGreaterThan(10)
      for (const slope of all) expect(slope).toBeLessThan(1)
      const plain = slopes(
        toSvg(space.view(side, [{ solid, shade: true, pitch: 3 }], { light: away }).mark),
      )
      expect(plain.some((slope) => slope > 10)).toBe(true)
    }
  })

  it("hatches a part without curves plainly, since it has no form to follow", () => {
    const plate = space.box([90, 90, 6])
    const shaded = (hatch: space.Hatch) =>
      toSvg(
        space.view(space.camera(), [{ solid: plate, shade: true, hatch }], { light: away }).mark,
      )
    expect(shaded("contour")).toBe(shaded("line"))
  })

  it("crosses lines only in the darkest tone", () => {
    const cube = space.box([40, 40, 40])
    const count = (hatch: space.Hatch, light: Point3) =>
      slopes(
        toSvg(space.view(space.camera(), [{ solid: cube, shade: true, hatch }], { light }).mark),
      )
    const dark = count("cross", away)
    expect(new Set(dark.map((slope) => Math.round(slope / 5))).size).toBeGreaterThan(2)
    expect(dark.length).toBeGreaterThan(count("line", away).length)
    const toward = space.camera().out
    expect(count("cross", toward)).toEqual(count("line", toward))
  })
})
