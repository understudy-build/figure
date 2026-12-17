import { describe, expect, it } from "vitest"

import { toSvg, turn, type Point, type Point3 } from "../src/index.ts"
import * as space from "../src/space.ts"
import { covers } from "../src/space/cover.ts"
import { cross, dot, minus, mix, times, add, unit } from "../src/space/vector.ts"

function strokes(svg: string, weight: number): number {
  const path = svg.match(
    new RegExp(
      `<path d="([^"]*)" stroke-width="calc\\(var\\(--fig-weight, 1\\) \\* ${weight}px\\)"`,
    ),
  )
  return path?.[1]?.match(/L/g)?.length ?? 0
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
        const test = covers(solids, { camera, tolerance: 0.01 })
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
          const spans = test.hidden(p, q)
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
            const answer = spans.some(([from, to]) => s > from && s < to)
            expect(answer).toBe(hit < Infinity)
          }
        }
      }
      expect(checked).toBeGreaterThan(7000)
      expect(covered).toBeGreaterThan(700)
    })
})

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

describe("drawing", () => {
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
