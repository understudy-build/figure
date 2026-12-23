import { drawing, group, path, point } from "@understudy-build/figure"
import { draw } from "@understudy-build/figure/dom"

export function valve(svg: SVGSVGElement): void {
  let open = false
  const render = () =>
    draw(
      drawing({ viewBox: [0, 0, 240, 120], label: "Supply line", attrs: { role: "group" } }, [
        path("M20 60H88M152 60H220"),
        group(
          [
            point([120, 60], { radius: 32, open: true }),
            path(open ? "M88 60H152" : "M120 28V92", { tone: "accent", strokeWidth: 3 }),
          ],
          {
            "data-valve": "",
            role: "button",
            tabindex: 0,
            "aria-label": "Supply valve open",
            "aria-pressed": String(open),
          },
        ),
      ]),
      svg,
    )
  const press = (event: Event) => {
    if (!(event.target instanceof Element) || !event.target.closest("[data-valve]")) return
    event.preventDefault()
    open = !open
    render()
  }
  svg.addEventListener("click", press)
  svg.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") press(event)
  })

  render()
}
