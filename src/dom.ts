import type { Mark, Renderer } from "./svg.ts"

/** Pass the owner's document to draw inside an iframe or another realm. */
export function toElement(mark: Mark, owner: Document = document): SVGElement {
  const render: Renderer<SVGElement> = (tag, { attrs, children }) => {
    const node = owner.createElementNS("http://www.w3.org/2000/svg", tag)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
    if (typeof children === "string") node.textContent = children
    else node.append(...children)
    return node
  }
  return mark(render)
}
