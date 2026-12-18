import { expect, it } from "vitest"

import { toSvg, turn, type Mark, type Point } from "../src/index.ts"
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
const painted = (view: space.View) =>
  all(tree(view.mark)).filter((node) => node.tag === "path" && node.attrs["stroke"] === "none")

/** The area inside each closed run of path data. */
const areas = (d: string) =>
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
    .map((loop) =>
      Math.abs(
        loop.reduce((s, [x, y], i) => {
          const [u, v] = loop[(i + 1) % loop.length]!
          return s + (x * v - u * y) / 2
        }, 0),
      ),
    )
/** The area of path data whose runs do not overlap. */
const area = (d: string) => areas(d).reduce((sum, part) => sum + part, 0)

const above = space.camera({ elevation: turn / 4, azimuth: -turn / 4 })
const cube = space.box([40, 40, 40])

it("paints the faces of a part that face the eye, in one path under every line", () => {
  const view = space.view(space.camera(), [{ solid: cube, fill: "#2a6fdb" }])
  const [paint, ...rest] = painted(view)
  expect(rest).toEqual([])
  expect(paint!.attrs["fill"]).toBe("#2a6fdb")
  // Three faces of an isometric cube, each foreshortened by the same 1 / √3.
  expect(area(String(paint!.attrs["d"]))).toBeCloseTo(Math.sqrt(3) * 40 ** 2, 0)
  const [first] = kids(tree(view.mark))
  expect(kids(first!).map((node) => node.attrs["d"])).toEqual([paint!.attrs["d"]])
})

it("leaves out what a nearer part covers", () => {
  const plate = space.place(space.box([100, 100, 2]), { at: [0, 0, -2] })
  const [under, over] = painted(
    space.view(above, [
      { solid: plate, fill: "currentColor" },
      { solid: space.box([20, 20, 20]), fill: "currentColor" },
    ]),
  )
  expect(area(String(under!.attrs["d"]))).toBeCloseTo(100 ** 2 - 20 ** 2, 0)
  expect(area(String(over!.attrs["d"]))).toBeCloseTo(20 ** 2, 0)
})

it("paints under the lines of every part, so no fill thins an outline drawn before it", () => {
  const parts = [
    { solid: cube, fill: "red", attrs: { "data-part": "near" } },
    { solid: space.place(cube, { at: [60, 0, 0] }), fill: "blue", attrs: { "data-part": "far" } },
  ]
  const order = kids(tree(space.view(space.camera(), parts).mark)).map((node) =>
    kids(node).some((child) => child.attrs["stroke"] === "none") ? "paint" : "lines",
  )
  expect(order).toEqual(["paint", "paint", "lines", "lines"])
})

it("keeps a hole in a face open", () => {
  const plate = space.extrude(
    [
      [-50, -30],
      [50, -30],
      [50, 30],
      [-50, 30],
    ],
    {
      depth: 4,
      holes: [
        [
          [-10, -10],
          [10, -10],
          [10, 10],
          [-10, 10],
        ],
      ],
    },
  )
  const [paint] = painted(space.view(above, [{ solid: plate, fill: "currentColor" }]))
  // The outline and the hole are two runs of one path, and the even-odd rule leaves the hole out.
  expect(areas(String(paint!.attrs["d"])).map(Math.round)).toEqual([100 * 60, 20 * 20])
  expect(paint!.attrs["fill-rule"]).toBe("evenodd")
  const post = space.place(space.box([10, 10, 30]), { at: [30, 0, 0] })
  const [covered] = painted(
    space.view(above, [{ solid: plate, fill: "currentColor" }, { solid: post }]),
  )
  expect(area(String(covered!.attrs["d"]))).toBeCloseTo(100 * 60 - 20 * 20 - 10 * 10, 0)
})

it("takes the tone and the attributes of its part", () => {
  const svg = toSvg(
    space.view(space.camera(), [
      {
        solid: cube,
        tone: "accent",
        fill: "currentColor",
        attrs: { "fill-opacity": 0.15, id: "block" },
      },
    ]).mark,
  )
  expect(svg.match(/id="block"/g)).toHaveLength(1)
  expect(svg).toMatch(
    /<g color="var\(--fig-accent, #6948bc\)" fill-opacity="0.15"><path d="[^"]+" fill="currentColor" stroke="none"/,
  )
})

it("paints nothing for a phantom part, or for a part that asks for no fill", () => {
  expect(painted(space.view(space.camera(), [{ solid: cube }]))).toEqual([])
  expect(
    painted(space.view(space.camera(), [{ solid: cube, phantom: true, fill: "red" }])),
  ).toEqual([])
  const plain = toSvg(space.view(space.camera(), [{ solid: cube, shade: true }]).mark)
  expect(plain).not.toContain("fill=")
})

it("paints a turned part without a seam between its facets", () => {
  const rod = space.lathe(
    [
      [0, 0],
      [20, 0],
      [20, 60],
      [0, 60],
    ],
    { steps: 48 },
  )
  const [paint, ...rest] = painted(space.view(space.camera(), [{ solid: rod, fill: "red" }]))
  expect(rest).toEqual([])
  // A cylinder seen from an elevation e shows its side, 2rh cos e, and one end, πr² sin e.
  const elevation = Math.asin(1 / Math.sqrt(3))
  const silhouette = 2 * 20 * 60 * Math.cos(elevation) + Math.PI * 20 ** 2 * Math.sin(elevation)
  expect(area(String(paint!.attrs["d"])) / silhouette).toBeCloseTo(1, 2)
})
