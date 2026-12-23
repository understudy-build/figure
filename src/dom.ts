import type { Point } from "./geometry.ts"
import type { Mark, Renderer } from "./svg.ts"

/** A tag waits for the node in its place: a renderer reaches the children before the root. */
type Place = (old?: ChildNode | null) => SVGElement

/** The attributes a drawing wrote on its root. Any other belongs to the page. */
const written = new WeakMap<Element, readonly string[]>()

const place =
  (owner: Document): Renderer<Place> =>
  (tag, { attrs, children }) =>
  (old) => {
    const node = matches(old, tag) ? old : owner.createElementNS("http://www.w3.org/2000/svg", tag)
    for (const name of written.get(node) ?? node.getAttributeNames())
      if (!Object.hasOwn(attrs, name)) node.removeAttribute(name)
    for (const [name, value] of Object.entries(attrs))
      if (node.getAttribute(name) !== String(value)) node.setAttribute(name, String(value))
    if (written.has(node)) written.set(node, Object.keys(attrs))
    if (typeof children === "string") {
      if (node.firstElementChild || node.textContent !== children) node.textContent = children
      return node
    }
    let next = node.firstChild
    for (const child of children) {
      const drawn = child(next)
      if (drawn !== next) {
        if (next) next.replaceWith(drawn)
        else node.append(drawn)
      }
      next = drawn.nextSibling
    }
    while (next) {
      const extra = next
      next = extra.nextSibling
      extra.remove()
    }
    return node
  }

function matches(node: ChildNode | null | undefined, tag: string): node is SVGElement {
  return node?.nodeName === tag
}

/** Pass the owner's document to draw inside an iframe or another realm. */
export function toElement(mark: Mark, owner: Document = document): SVGElement {
  const node = mark(place(owner))()
  written.set(node, node.getAttributeNames())
  return node
}

/**
 * Draw into an `<svg>`, the first time and every time after. A tag drawn again in the same place
 * keeps its node, with the listeners, focus and pointer capture on it. The drawing owns everything
 * inside the `<svg>`; attributes the page set on the `<svg>` itself stay unless the drawing sets
 * them too. Nothing changes if the mark throws.
 */
export function draw(mark: Mark, svg: SVGSVGElement): void {
  const root = mark(place(svg.ownerDocument))
  if (!written.has(svg)) written.set(svg, [])
  if (root(svg) !== svg) throw new TypeError("Expected a drawing, with <svg> as its root tag")
}

/** The point of a drawing under a pointer event, or under any client coordinates. */
export function toPoint(
  { clientX, clientY }: { clientX: number; clientY: number },
  svg: SVGSVGElement,
): Point {
  const matrix = svg.getScreenCTM()
  const { width, height } = svg.getBoundingClientRect()
  // Chromium gives an <svg> that is hidden or off the page an identity matrix instead of null.
  if (!matrix || !width || !height) throw new Error("Expected an <svg> that shows on the page")
  const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
  return [x, y]
}
