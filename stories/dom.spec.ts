import { resolve } from "node:path"

import { expect, test, type Page } from "@playwright/test"
import { rolldown } from "rolldown"

import type * as dom from "../src/dom.ts"
import type * as core from "../src/index.ts"

// The page gets the library as one script, so a test reads like the code of an app.
declare const fig: typeof core & typeof dom

async function library(): Promise<string> {
  const build = await rolldown({
    input: "library",
    plugins: [
      {
        name: "library",
        resolveId: (id) => (id === "library" ? id : null),
        load: (id) =>
          id === "library"
            ? ["index", "dom"]
                .map((file) => `export * from ${JSON.stringify(resolve(`src/${file}.ts`))}`)
                .join("\n")
            : null,
      },
    ],
  })
  try {
    const { output } = await build.generate({ format: "iife", name: "fig" })
    return output[0].code
  } finally {
    await build.close()
  }
}

let script: string
test.beforeAll(async () => {
  script = await library()
})
async function open(page: Page, body: string) {
  await page.setContent("<!doctype html><style>body{margin:0}</style>" + body)
  await page.addScriptTag({ content: script })
}

test("drawing again keeps the nodes, listeners and focus of the tags that stay", async ({
  page,
}) => {
  await open(page, `<svg width="200" height="200"></svg>`)
  const result = await page.evaluate(() => {
    const svg = document.querySelector("svg")!
    const dial = (degrees: number) =>
      fig.drawing({ viewBox: [0, 0, 100, 100], label: `${degrees}°`, attrs: { role: "group" } }, [
        fig.group([fig.point([degrees, 50])], { tabindex: 0, "data-knob": "" }),
        fig.text(`${degrees}°`, { at: [50, 90] }),
      ])
    fig.draw(dial(10), svg)
    const before = [...svg.querySelectorAll("*")]
    const knob = svg.querySelector<SVGElement>("[data-knob]")!
    const seen: string[] = []
    for (const type of ["blur", "focus", "press"])
      knob.addEventListener(type, () => seen.push(type))
    knob.focus()
    fig.draw(dial(20), svg)
    knob.dispatchEvent(new Event("press"))
    const after = [...svg.querySelectorAll("*")]
    return {
      same: before.length === 3 && after.every((node, i) => node === before[i]),
      focused: document.activeElement === knob,
      seen,
      cx: svg.querySelector("circle")?.getAttribute("cx"),
      text: svg.textContent,
      label: svg.getAttribute("aria-label"),
    }
  })
  expect(result).toEqual({
    same: true,
    focused: true,
    seen: ["focus", "press"],
    cx: "20",
    text: "20°",
    label: "20°",
  })
})

test("drawing again leaves the same tree as drawing afresh", async ({ page }) => {
  await open(page, "<svg></svg>")
  const pairs = await page.evaluate(() => {
    const svg = document.querySelector("svg")!
    const scenes: core.Mark[][] = [
      [fig.guide([0, 0], { to: [9, 9], dashed: true }), fig.text("a", { at: [5, 5] })],
      // An attribute goes, a tag changes in the middle, and a child is added.
      [fig.guide([0, 0], { to: [9, 9] }), fig.point([1, 1]), fig.text("b", { at: [5, 5] })],
      // Text turns into tags that read the same, then back.
      [fig.text([fig.element("tspan", { children: "b" })], { at: [5, 5] })],
      [fig.text("b", { at: [5, 5] })],
      [fig.text("", { at: [5, 5] })],
      [],
      [fig.group([fig.group([fig.point([1, 1])])])],
    ]
    return scenes.map((marks) => {
      const mark = fig.drawing({ viewBox: [0, 0, 10, 10], label: "Scene" }, marks)
      fig.draw(mark, svg)
      return [svg.isEqualNode(fig.toElement(mark)), svg.outerHTML] as const
    })
  })
  for (const [equal, html] of pairs) expect(equal, html).toBe(true)
})

test("the page keeps its attributes on the root and the drawing takes its own back", async ({
  page,
}) => {
  await open(page, `<svg id="dial" class="wide">\n<title>Loading</title></svg>`)
  const result = await page.evaluate(() => {
    const mark = (attrs: core.Attributes) =>
      fig.drawing({ viewBox: [0, 0, 10, 10], label: "Dial", attrs }, [])
    const watched = ["id", "class", "data-state", "tabindex"]
    const svg = document.querySelector("svg")!
    fig.draw(mark({ "data-state": "busy", tabindex: 0 }), svg)
    const first = watched.filter((name) => svg.hasAttribute(name))
    fig.draw(mark({ tabindex: 0 }), svg)
    const made = fig.toElement(mark({ "data-state": "busy" }))
    made.id = "made"
    if (made instanceof SVGSVGElement) fig.draw(mark({}), made)
    return {
      first,
      second: watched.filter((name) => svg.hasAttribute(name)),
      made: watched.filter((name) => made.hasAttribute(name)),
      inside: svg.childNodes.length,
    }
  })
  expect(result).toEqual({
    first: ["id", "class", "data-state", "tabindex"],
    second: ["id", "class", "tabindex"],
    made: ["id"],
    inside: 0,
  })
})

test("a mark that cannot be drawn leaves the svg as it was", async ({ page }) => {
  await open(page, "<svg></svg>")
  const result = await page.evaluate(() => {
    const svg = document.querySelector("svg")!
    const root = { viewBox: [0, 0, 10, 10], label: "Dial" } as const
    fig.draw(fig.drawing(root, [fig.point([1, 1])]), svg)
    const before = svg.outerHTML
    const attempt = (mark: core.Mark) => {
      try {
        fig.draw(mark, svg)
      } catch (error) {
        return error instanceof Error ? error.name : "unknown"
      }
      return "drawn"
    }
    const errors = [
      attempt(fig.drawing(root, [fig.point([2, 2]), fig.point([Number.NaN, 0])])),
      attempt(fig.group([fig.point([2, 2])])),
    ]
    return { errors, unchanged: svg.outerHTML === before }
  })
  expect(result).toEqual({ errors: ["RangeError", "TypeError"], unchanged: true })
})

test("a pointer lands on the drawing's own units under letterboxing and transforms", async ({
  page,
}) => {
  // 200 by 100 units in a square of 400: scale 2, with an empty band of 100 above and below.
  await open(
    page,
    `<svg viewBox="0 0 200 100" width="400" height="400" style="display:block"></svg>
     <svg viewBox="-50 -50 200 100" preserveAspectRatio="xMinYMin slice" width="400" height="400"></svg>
     <div style="transform:translate(40px,20px) rotate(30deg) scale(.5)">
       <svg viewBox="0 0 200 100" width="400" height="400"><circle cx="150" cy="30" r="5" /></svg>
     </div>`,
  )
  const points = await page.evaluate(() => {
    const [boxed, cut, turned] = [...document.querySelectorAll("svg")] as const
    if (!boxed || !cut || !turned) throw new Error("Missing svg")
    const corner = cut.getBoundingClientRect()
    const spot = document.querySelector("circle")!.getBoundingClientRect()
    return [
      fig.toPoint(new PointerEvent("pointermove", { clientX: 300, clientY: 160 }), boxed),
      fig.toPoint({ clientX: corner.x + 40, clientY: corner.y + 80 }, cut),
      fig.toPoint({ clientX: spot.x + spot.width / 2, clientY: spot.y + spot.height / 2 }, turned),
    ] as const
  })
  expect(points[0][0]).toBeCloseTo(150)
  expect(points[0][1]).toBeCloseTo(30)
  expect(points[1][0]).toBeCloseTo(-40)
  expect(points[1][1]).toBeCloseTo(-30)
  expect(points[2][0]).toBeCloseTo(150, 1)
  expect(points[2][1]).toBeCloseTo(30, 1)
})

test("an svg that does not show has no point under the pointer", async ({ page }) => {
  await open(
    page,
    `<svg viewBox="0 0 9 9" style="display:none"></svg>
     <svg viewBox="0 0 9 9" width="0" height="0"></svg>`,
  )
  const errors = await page.evaluate(() => {
    const detached = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    detached.setAttribute("viewBox", "0 0 9 9")
    return [...document.querySelectorAll("svg"), detached].map((svg) => {
      try {
        return fig.toPoint({ clientX: 1, clientY: 1 }, svg).join(" ")
      } catch (error) {
        return error instanceof Error ? error.message : "unknown"
      }
    })
  })
  expect(errors).toEqual(Array(3).fill("Expected an <svg> that shows on the page"))
})
