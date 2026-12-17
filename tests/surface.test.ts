import { describe, expect, it } from "vitest"

import {
  detail,
  dimension,
  element,
  group,
  path,
  point,
  scale,
  text,
  turn,
  type Mark,
  type Point,
  type Point3,
} from "../src/index.ts"
import * as space from "../src/space.ts"

type Node = { tag: string; attrs: Record<string, string | number>; children: Node[] | string }
const tree = (mark: Mark): Node =>
  mark<Node>((tag, { attrs, children }) => ({
    tag,
    attrs: { ...attrs },
    children: typeof children === "string" ? children : [...children],
  }))
const kids = (node: Node): Node[] => (typeof node.children === "string" ? [] : node.children)
const all = (node: Node): Node[] => [node, ...kids(node).flatMap(all)]
const drawn = (view: space.View, tag: string) => all(tree(view.mark)).filter((n) => n.tag === tag)

/** Subpaths of the path data this module writes: M, L and Z only. */
const runs = (d: string): Point[][] =>
  d
    .split("M")
    .filter(Boolean)
    .map((run) =>
      run
        .replace("Z", "")
        .split("L")
        .map((pair): Point => {
          const [x, y] = pair.trim().split(" ").map(Number)
          return [x!, y!]
        }),
    )
const area = (d: string) =>
  runs(d).reduce(
    (sum, loop) =>
      sum +
      loop.reduce((s, [x, y], i) => {
        const [u, v] = loop[(i + 1) % loop.length]!
        return s + (x * v - u * y) / 2
      }, 0),
    0,
  )
const gap = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point) => {
  const dx = bx - ax,
    dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const dot = (a: Point3, b: Point3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** An independent answer: intersect one ray with every face and count its winding there. */
function blocked(spot: Point3, { eye, solids }: { eye: Point3; solids: readonly space.Solid[] }) {
  const ray: Point3 = [eye[0] - spot[0], eye[1] - spot[1], eye[2] - spot[2]]
  let nearest = Infinity
  for (const { points, faces } of solids)
    for (const { loops, normal } of faces) {
      const slope = dot(normal, ray)
      if (Math.abs(slope) < 1e-9) continue
      const p = points[loops[0]![0]!]!
      const t = dot(normal, [p[0] - spot[0], p[1] - spot[1], p[2] - spot[2]]) / slope
      if (t < -1e-3 || t > 1) continue
      const hit: Point3 = [spot[0] + ray[0] * t, spot[1] + ray[1] * t, spot[2] + ray[2] * t]
      let winding = 0
      for (const loop of loops)
        loop.forEach((index, i) => {
          const a = points[loop.at(i - 1)!]!,
            b = points[index]!
          const u: Point3 = [a[0] - hit[0], a[1] - hit[1], a[2] - hit[2]],
            v: Point3 = [b[0] - hit[0], b[1] - hit[1], b[2] - hit[2]]
          const c: Point3 = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
          ]
          winding += Math.atan2(dot(normal, c), dot(u, v))
        })
      if (Math.abs(winding) > Math.PI) nearest = Math.min(nearest, t * Math.hypot(...ray))
    }
  return nearest
}

const randomPose = (next: () => number): space.Pose => ({
  rotate: { x: next() * turn, y: next() * turn, z: next() * turn },
  at: [next() * 60 - 30, next() * 60 - 30, next() * 60 - 30],
  scale: 0.5 + next(),
})
const randomCamera = (next: () => number, distance: number) =>
  space.camera({
    origin: [300, 200],
    azimuth: next() * turn,
    elevation: next() * 2 - 1,
    zoom: 1 + next() * 2,
    distance,
  })
/** Where the brief says a mark point lands: on the plane, with y flipped. */
const expected = (camera: space.Camera, where: space.Pose, [x, y]: Point) =>
  camera.project(space.pose(where)([x, -y, 0]))

const lens = space.camera({ distance: 300, zoom: 2 })
const tilted = (d: string) =>
  drawn(space.view(lens, [space.surface([path(d)], { rotate: { x: 0.4 } })]), "path")[0]!.attrs["d"]
// Looking down x, the plane faces the camera with its marks upright and twice their size.
const front = space.camera({ azimuth: 0, elevation: 0, zoom: 2 })
const facing: space.Pose = {
  axes: [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
}
// A wall in front of the left half of the plane.
const wall = space.place(space.box([10, 40, 80]), { at: [10, -20, -40] })
const dots = (parts: space.Part[]) =>
  drawn(
    space.view(front, [...parts, space.surface([point([0, 0], { radius: 10 })], { ...facing })]),
    "path",
  )
const refuse = (mark: Mark) => space.view(space.camera(), [space.surface([mark])])

describe("marks on a surface", () => {
  for (const distance of [Infinity, 600])
    it(`puts every corner where the camera projects it, ${distance < Infinity ? "in perspective" : "in parallel"}`, () => {
      const next = random(distance < Infinity ? 3 : 4)
      for (let trial = 0; trial < 40; trial++) {
        const where = randomPose(next)
        const camera = randomCamera(next, distance)
        const corners = Array.from({ length: 6 }, (): Point => [
          next() * 160 - 80,
          next() * 160 - 80,
        ])
        // The same corners written with every straight command, absolute and relative.
        const [first, ...others] = corners
        const d =
          "M" +
          first!.join(" ") +
          others
            .map(([x, y], i) => {
              const [px, py] = corners[i]!
              return i % 3 === 0
                ? "L" + x + " " + y
                : i % 3 === 1
                  ? "l" + (x - px) + "," + (y - py)
                  : "H" + x + "V" + y
            })
            .join("")
        const view = space.view(camera, [space.surface([path(d)], { ...where })])
        const [line] = drawn(view, "path")
        const seen = runs(String(line!.attrs["d"])).flat()
        // H then V passes through the corner between them.
        const want = [
          first!,
          ...others.flatMap((corner, i): Point[] =>
            i % 3 === 2 ? [[corner[0], corners[i]![1]], corner] : [corner],
          ),
        ]
        expect(seen.length).toBe(want.length)
        seen.forEach((at, i) => {
          const [x, y] = expected(camera, where, want[i]!)
          expect(at[0]).toBeCloseTo(x, 1)
          expect(at[1]).toBeCloseTo(y, 1)
        })
      }
    })

  it("draws curves within a twentieth of a pixel of the projected curve, at any zoom", () => {
    const next = random(9)
    const strays: number[] = [],
      bulges: number[] = []
    for (let trial = 0; trial < 8; trial++) {
      const where = randomPose(next)
      const camera = randomCamera(next, trial % 2 ? 260 : Infinity)
      const c: Point = [next() * 40 - 20, next() * 40 - 20]
      const r = 10 + next() * 40
      const p = Array.from({ length: 4 }, (): Point => [next() * 120 - 60, next() * 120 - 60])
      const circle = (t: number): Point => [
        c[0] + r * Math.cos(t * turn),
        c[1] + r * Math.sin(t * turn),
      ]
      const shapes: { mark: Mark; at: (t: number) => Point }[] = [
        {
          mark: path(
            `M${c[0] + r} ${c[1]}A${r} ${r} 0 1 1 ${c[0] - r} ${c[1]}a${r} ${r} 0 0 1 ${2 * r} 0`,
          ),
          at: circle,
        },
        { mark: point(c, { radius: r, open: true }), at: circle },
        {
          mark: path("M" + p.map((corner, i) => (i === 1 ? "C" : " ") + corner.join(" ")).join("")),
          at(t) {
            const s = 1 - t
            const w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
            const sum = (k: number) => w.reduce((total, wi, i) => total + wi * p[i]![k]!, 0)
            return [sum(0), sum(1)]
          },
        },
      ]
      for (const { mark, at } of shapes) {
        const view = space.view(camera, [space.surface([mark], where)])
        const truth = Array.from({ length: 2001 }, (_, i) => expected(camera, where, at(i / 2000)))
        /** Distance to the projected curve, refined on the segments by the nearest sample. */
        const away = (q: Point) => {
          let best = 0
          truth.forEach(([x, y], i) => {
            const [bx, by] = truth[best]!
            if (Math.hypot(q[0] - x, q[1] - y) < Math.hypot(q[0] - bx, q[1] - by)) best = i
          })
          const near = truth[best]!
          return Math.min(
            gap(q, truth[Math.max(0, best - 1)]!, near),
            gap(q, near, truth[Math.min(truth.length - 1, best + 1)]!),
          )
        }
        for (const run of runs(String(drawn(view, "path").at(-1)!.attrs["d"])))
          run.forEach((q, i) => {
            strays.push(away(q))
            const before = run[Math.max(0, i - 1)]!
            bulges.push(away([(q[0] + before[0]) / 2, (q[1] + before[1]) / 2]))
          })
      }
    }
    expect(strays.length).toBeGreaterThan(1000)
    // Coordinates are written to a hundredth.
    expect(Math.max(...strays)).toBeLessThan(0.01)
    expect(Math.max(...bulges)).toBeLessThan(0.06)
  })

  it("reads relative path data the same as absolute", () => {
    expect(tilted("m10 10c5 0 10 5 10 10s-5 10-10 10q-10 0-10-10t10-10a8 8 0 0 0 16 0z")).toBe(
      tilted("M10 10C15 10 20 15 20 20S15 30 10 30Q0 30 0 20T10 10A8 8 0 0 0 26 10Z"),
    )
  })

  for (const distance of [Infinity, 380])
    it(`agrees with ray casting about what solids hide, ${distance < Infinity ? "in perspective" : "in parallel"}`, () => {
      const next = random(distance < Infinity ? 21 : 22)
      let checked = 0,
        covered = 0
      for (let scene = 0; scene < 10; scene++) {
        const solids = Array.from({ length: 5 }, () =>
          space.place(space.box([20 + 40 * next(), 20 + 40 * next(), 20 + 40 * next()]), {
            rotate: { x: next() * turn, y: next() * turn, z: next() * turn },
            at: [next() * 120 - 60, next() * 120 - 60, next() * 120 - 60],
          }),
        )
        const camera = randomCamera(next, distance)
        const lines = Array.from({ length: 12 }, () => ({
          where: randomPose(next),
          from: [next() * 160 - 80, next() * 160 - 80] satisfies Point,
          to: [next() * 160 - 80, next() * 160 - 80] satisfies Point,
        }))
        const view = space.view(camera, [
          ...solids.map((solid) => ({ solid, edges: false })),
          ...lines.map(({ where, from, to }) =>
            space.surface([path("M" + from.join(" ") + "L" + to.join(" "))], where),
          ),
        ])
        const parts = kids(tree(view.mark))
        lines.forEach(({ where, from, to }, k) => {
          const strokes = all(parts[solids.length + k]!)
            .filter((n) => n.tag === "path")
            .flatMap((n) => runs(String(n.attrs["d"])))
          const placed = space.pose(where)
          const at = (s: number): Point3 => {
            const x = from[0] + (to[0] - from[0]) * s,
              y = from[1] + (to[1] - from[1]) * s
            return placed([x, -y, 0])
          }
          const reach = distance < Infinity ? distance : 900
          const hidden = (s: number) => {
            const base: Point3 = distance < Infinity ? [0, 0, 0] : at(s)
            const eye: Point3 = [
              base[0] + camera.out[0] * reach,
              base[1] + camera.out[1] * reach,
              base[2] + camera.out[2] * reach,
            ]
            return blocked(at(s), { eye, solids })
          }
          for (let s = 0.025; s < 1; s += 0.05) {
            if (distance < Infinity && camera.clearance(at(s)) < 20) continue
            const hit = hidden(s)
            if (hit < 0.5) continue
            if ([s - 0.008, s + 0.008].some((n) => hidden(n) < Infinity !== hit < Infinity))
              continue
            const q = camera.project(at(s))
            const shown = strokes.some((run) =>
              run.some((p, i) => i > 0 && gap(q, run[i - 1]!, p) < 0.05),
            )
            checked++
            if (hit < Infinity) covered++
            expect(shown).toBe(hit === Infinity)
          }
        })
      }
      expect(checked).toBeGreaterThan(1500)
      expect(covered).toBeGreaterThan(200)
    })

  for (const distance of [Infinity, 400])
    it(`shows a dial engraved on a plate from above and hides it from below, ${distance < Infinity ? "in perspective" : "in parallel"}`, () => {
      const plate = space.box([120, 120, 12])
      const dial = scale({ kind: "radial", center: [0, 0], radius: 40, steps: 60 })
      const ticks = (elevation: number) => {
        const view = space.view(space.camera({ elevation, distance }), [
          { solid: plate },
          space.surface([dial], { at: [0, 0, 12] }),
        ])
        const surface = kids(tree(view.mark))[1]!
        return all(surface)
          .filter((n) => n.tag === "path")
          .reduce((sum, n) => sum + (String(n.attrs["d"]).match(/M/g)?.length ?? 0), 0)
      }
      expect(ticks(0.6)).toBe(60)
      expect(ticks(-0.6)).toBe(0)
    })
})

describe("fills and labels on a surface", () => {
  it("keeps exactly the part of a dot that no solid covers", () => {
    const [whole] = dots([])
    expect(String(whole!.attrs["d"]).match(/M/g)).toHaveLength(1)
    expect(area(String(whole!.attrs["d"]))).toBeCloseTo(Math.PI * 400, -1)
    const [half] = dots([{ solid: wall, edges: false }])
    expect(Math.abs(area(String(half!.attrs["d"])) / (Math.PI * 200) - 1)).toBeLessThan(0.01)
    expect(half!.attrs["fill"]).toBe("currentColor")
    const [none] = dots([{ solid: space.place(wall, { at: [0, 30, 0] }), edges: false }])
    expect(none).toBeUndefined()
  })

  it("draws an open dot as a fill under a stroke", () => {
    const [fill, stroke] = drawn(
      space.view(front, [space.surface([point([0, 0], { radius: 6, open: true })], { ...facing })]),
      "path",
    )
    expect(fill!.attrs["stroke"]).toBe("none")
    expect(fill!.attrs["fill"]).toBe("var(--fig-paper, white)")
    expect(stroke!.attrs["fill"]).toBe("none")
  })

  it("keeps labels as text, placed on the plane, and hides them once anything covers them", () => {
    const where: space.Pose = { rotate: { x: 0.7, z: 0.4 }, at: [0, 0, 10] }
    const camera = space.camera({ zoom: 1.5 })
    const label = text("XII", {
      at: [12, -30],
      attrs: { "paint-order": "stroke", stroke: "var(--fig-paper, white)" },
    })
    const [shown] = drawn(space.view(camera, [space.surface([label], { ...where })]), "text")
    expect(shown!.children).toBe("XII")
    expect(shown!.attrs["stroke"]).toBe("var(--fig-paper, white)")
    const [a, b, c, d, e, f] = String(shown!.attrs["transform"])
      .match(/-?[\d.]+/g)!
      .map(Number)
    const page = ([x, y]: Point): Point => [a! * x + c! * y + e!, b! * x + d! * y + f!]
    for (const local of [
      [12, -30],
      [20, -30],
      [12, -20],
    ] as Point[]) {
      const [x, y] = expected(camera, where, local)
      expect(page(local)[0]).toBeCloseTo(x, 1)
      expect(page(local)[1]).toBeCloseTo(y, 1)
    }
    // A pin standing on the end of the label.
    const pinned = (at: Point) =>
      drawn(
        space.view(camera, [
          { solid: space.place(space.box([3, 3, 20]), { at: space.pose(where)([...at, 0]) }) },
          space.surface([label], { ...where }),
        ]),
        "text",
      ).length
    expect(pinned([20, 30])).toBe(0)
    expect(pinned([60, 30])).toBe(1)
  })

  it("turns a label seen from behind so it still reads left to right", () => {
    const label = text("12", { at: [0, 0], attrs: { "text-anchor": "start" } })
    const read = (elevation: number) => {
      const [shown] = drawn(
        space.view(space.camera({ elevation }), [space.surface([label])]),
        "text",
      )
      const [a, b, c, d] = String(shown!.attrs["transform"])
        .match(/-?[\d.e]+/g)!
        .map(Number)
      return { upright: a! * d! - b! * c! > 0, anchor: shown!.attrs["text-anchor"] }
    }
    expect(read(0.6)).toEqual({ upright: true, anchor: "start" })
    expect(read(-0.6)).toEqual({ upright: true, anchor: "end" })
  })

  it("keeps a dimension label at the middle of its span and its lines at their weight", () => {
    const where: space.Pose = { rotate: { y: 0.5 }, at: [0, 0, 20] }
    const camera = space.camera({ zoom: 3, distance: 500 })
    const view = space.view(camera, [
      space.surface(
        [dimension([-30, 10], { to: [30, -20], label: "67", attrs: { "stroke-width": 0.6 } })],
        where,
      ),
    ])
    const [label] = drawn(view, "text")
    const [a, b, c, d, e, f] = String(label!.attrs["transform"])
      .match(/-?[\d.e]+/g)!
      .map(Number)
    const x = Number(label!.attrs["x"]),
      y = Number(label!.attrs["y"])
    const heading = Math.atan2(-30, 60)
    const middle: Point = [0 - 24 * Math.sin(heading), -5 + 24 * Math.cos(heading)]
    const [px, py] = expected(camera, where, middle)
    expect(a! * x + c! * y + e!).toBeCloseTo(px, 1)
    expect(b! * x + d! * y + f!).toBeCloseTo(py, 1)
    expect(all(tree(view.mark)).some((n) => n.attrs["stroke-width"] === 0.6)).toBe(true)
  })

  it("draws a dashed circle as one stroke so its dashes run on", () => {
    const view = space.view(space.camera({ distance: 300 }), [
      space.surface([
        group([point([0, 0], { radius: 30, open: true, attrs: { fill: "none" } })], {
          "stroke-dasharray": "4 3",
        }),
      ]),
    ])
    const [ring] = drawn(view, "path")
    expect(String(ring!.attrs["d"]).match(/M/g)).toHaveLength(1)
    expect(drawn(view, "g").some((n) => n.attrs["stroke-dasharray"] === "4 3")).toBe(true)
  })

  it("refuses content it cannot place on a plane", () => {
    expect(() =>
      refuse(detail({ id: "d", at: [0, 0], center: [40, 0], radius: 10, zoom: 2 }, [])),
    ).toThrow(/<clipPath>/)
    expect(() => refuse(element("image", { attrs: { href: "a.png" } }))).toThrow(TypeError)
    expect(() => refuse(path("M0 0L"))).toThrow(TypeError)
    expect(() => refuse(path("M0 0L1e999 0"))).toThrow(RangeError)
  })
})
