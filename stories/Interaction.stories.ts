import type { Meta, StoryObj } from "@storybook/html-vite"
import { useGlobals, useMemo } from "storybook/preview-api"

import { plant } from "../examples/Drag"
import { valve } from "../examples/Valve"

export default { title: "Interaction" } satisfies Meta

function example(
  { title, caption }: { title: string; caption: string },
  start: (svg: SVGSVGElement) => void,
): StoryObj {
  return {
    render: () => {
      const [globals] = useGlobals()
      const page = useMemo(() => {
        const main = document.createElement("main")
        const article = document.createElement("article")
        const header = document.createElement("header")
        const heading = document.createElement("h1")
        heading.textContent = title
        header.append(heading)
        const figure = document.createElement("figure")
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
        // Taller than its viewBox, so the drawing sits between two empty bands.
        svg.setAttribute("height", "480")
        start(svg)
        figure.append(svg)
        const footer = document.createElement("footer")
        footer.textContent = caption
        article.append(header, figure, footer)
        main.append(article)
        return main
      }, [title])
      page.dataset["material"] = globals["material"]
      return page
    },
  }
}

export const Drag = example(
  { title: "Lay out a pipe", caption: "Drag the pump, the filter or the tank. The pipe follows." },
  plant,
)
export const Press = example(
  { title: "Open a valve", caption: "Click the valve, or focus it and press Space." },
  valve,
)
