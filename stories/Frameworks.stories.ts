import { render } from "@solidjs/web"
import type { Meta, StoryObj } from "@storybook/html-vite"
import { createElement } from "react"
import { createRoot } from "react-dom/client"
import { useEffect, useGlobals, useMemo } from "storybook/preview-api"
import { mount, unmount } from "svelte"
import { createApp } from "vue"

import { Signal as ReactSignal } from "../examples/React"
import { Signal as SolidSignal } from "../examples/Signal.solid"
import SvelteSignal from "../examples/Signal.svelte"
import VueSignal from "../examples/Signal.vue"

export default { title: "Frameworks" } satisfies Meta

function example(name: string, start: (frame: HTMLElement) => () => void): StoryObj {
  return {
    render: () => {
      const [globals] = useGlobals()
      const view = useMemo(() => {
        const page = document.createElement("main")
        const article = document.createElement("article")
        const header = document.createElement("header")
        const title = document.createElement("h1")
        title.textContent = "Signal delay"
        const framework = document.createElement("small")
        framework.textContent = "Figure / " + name
        header.append(title, framework)
        const frame = document.createElement("figure")
        const caption = document.createElement("footer")
        caption.textContent =
          "Move the second pulse. The distance between peaks shows the delay in milliseconds."
        article.append(header, frame, caption)
        page.append(article)
        return { page, frame }
      }, [name])
      view.page.dataset["material"] = globals["material"]
      useEffect(() => start(view.frame), [view])
      return view.page
    },
  }
}

export const React = example("React", (frame) => {
  const root = createRoot(frame)
  root.render(createElement(ReactSignal))
  return () => root.unmount()
})
export const Solid = example("Solid", (frame) => render(() => SolidSignal(), frame))
export const Svelte = example("Svelte", (frame) => {
  const instance = mount(SvelteSignal, { target: frame })
  return () => {
    void unmount(instance)
  }
})
export const Vue = example("Vue", (frame) => {
  const app = createApp(VueSignal)
  app.mount(frame)
  return () => app.unmount()
})
