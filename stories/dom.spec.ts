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
