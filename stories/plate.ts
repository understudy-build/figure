import { useArgs, useMemo, useGlobals } from "storybook/preview-api"

import { toElement } from "../src/dom.ts"
import * as fig from "../src/index.ts"

type Plate = {
  number: string
  title: string
  caption: string
  control: string
  arg: string
  value: number
  range: readonly [min: number, max: number, step: number]
  unit?: string
  draw: (value: number) => fig.Mark
}

function tag<T extends keyof HTMLElementTagNameMap>(
  name: T,
  content = "",
): HTMLElementTagNameMap[T] {
  const node = document.createElement(name)
  node.textContent = content
  return node
}

export function plate(options: Plate): HTMLElement {
  const [, updateArgs] = useArgs()
  const [globals] = useGlobals()
  // Keep the focused slider and open source panel when Controls redraws the SVG.
  const view = useMemo(
    () => build(options, (value) => updateArgs({ [options.arg]: value })),
    [options.number],
  )
  view.main.dataset["material"] = globals["material"]
  view.refresh(options)
  return view.main
}

function build(
  { number, title, caption, control, range, unit = "" }: Plate,
  commit: (value: number) => void,
) {
  const main = tag("main")
  const article = tag("article")
  const header = tag("header")
  header.append(tag("h1", title), tag("small", "Figure / " + number))
  const frame = tag("figure")
  const image = tag("div")
  const row = tag("div")
  row.className = "adjust"
  const input = tag("input")
  input.type = "range"
  input.id = "control-" + number
  input.min = String(range[0])
  input.max = String(range[1])
  input.step = String(range[2])
  const label = tag("label", control)
  label.htmlFor = input.id
  const output = tag("output")
  output.htmlFor.add(input.id)
  row.append(label, input, output)
  frame.append(image, row)
  const footer = tag("footer")
  footer.append(tag("span", "fig. " + number), tag("p", caption))
  const source = tag("details")
  const code = tag("pre")
  code.setAttribute("role", "region")
  code.setAttribute("aria-label", "SVG markup")
  code.tabIndex = 0
  source.append(tag("summary", "SVG source"), code)
  article.append(header, frame, footer, source)
  main.append(article)
  let draw: Plate["draw"]
  let drawing: fig.Mark
  function showSource() {
    code.textContent = source.open ? fig.toSvg(drawing).replaceAll("><", ">\n<") : ""
  }
  function update() {
    drawing = draw(input.valueAsNumber)
    image.replaceChildren(toElement(drawing))
    output.value = input.value + unit
    showSource()
  }
  source.addEventListener("toggle", showSource)
  input.addEventListener("input", update)
  input.addEventListener("change", () => commit(input.valueAsNumber))
  return {
    main,
    refresh(options: Plate) {
      draw = options.draw
      input.value = String(options.value)
      update()
    },
  }
}

export const accent = "var(--accent, #6948bc)"
export const paper = "var(--fig-paper, white)"
export const fine = "var(--fine, #999)"
export const halo: fig.Attributes = { "paint-order": "stroke", stroke: paper, "stroke-width": 6 }
export function circle([cx, cy]: fig.Point, r: number, attrs?: fig.Attributes): fig.Mark {
  return fig.element("circle", { attrs: { cx, cy, r, ...attrs } })
}
