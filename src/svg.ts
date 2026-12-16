import { color, paint, themed, type Tone, type Theme } from "./theme.ts"
export type Attributes = Readonly<Record<string, string | number> & { tone?: Tone }>

/** One call per SVG tag. Text is plain data, distinct from already rendered children. */
export type Renderer<T> = (
  tag: string,
  element: {
    attrs: Attributes
    children: readonly T[] | string
  },
) => T

/** Apply a mark to any renderer, without building an intermediate scene tree. */
export type Mark = <T>(render: Renderer<T>) => T

const name = /^[a-zA-Z_][\w.:-]*$/

export function element(
  tag: string,
  {
    attrs = {},
    children = [],
  }: {
    attrs?: Attributes
    children?: readonly Mark[] | string
  } = {},
): Mark {
  return (render) => {
    if (!name.test(tag)) throw new TypeError("Invalid SVG tag name")
    for (const [key, value] of Object.entries(attrs)) {
      if (!name.test(key)) throw new TypeError("Invalid SVG attribute name")
      if (typeof value === "number" && !Number.isFinite(value))
        throw new RangeError("Invalid SVG number in " + key)
    }
    return render(tag, {
      attrs: attrs.tone ? paint(attrs) : attrs,
      children: typeof children === "string" ? children : children.map((child) => child(render)),
    })
  }
}

export function group(children: readonly Mark[], attrs?: Attributes): Mark {
  return element("g", { attrs: attrs ?? {}, children })
}

export type ViewBox = readonly [x: number, y: number, width: number, height: number]

export function drawing(
  {
    viewBox,
    label,
    theme,
    attrs,
  }: {
    viewBox: ViewBox
    label: string
    theme?: Theme
    attrs?: Attributes
  },
  children: readonly Mark[],
): Mark {
  if (!viewBox.every(Number.isFinite) || viewBox[2] <= 0 || viewBox[3] <= 0)
    throw new RangeError("Expected a finite viewBox with positive width and height")
  return themed(
    element("svg", {
      attrs: {
        fill: "none",
        color: color("ink"),
        "stroke-width": "var(--fig-weight, 1)",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "font-family": "var(--fig-font, monospace)",
        "font-size": "var(--fig-font-size, 13px)",
        ...attrs,
        style: ["background:var(--fig-paper, transparent)", attrs?.["style"]]
          .filter(Boolean)
          .join(";"),
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: viewBox.join(" "),
        role: "img",
        "aria-label": label,
      },
      children,
    }),
    { theme },
  )
}

function escape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

const serialize: Renderer<string> = (tag, { attrs, children }) => {
  const start = Object.entries(attrs)
    .map(([key, value]) => " " + key + '="' + escape(String(value)) + '"')
    .join("")
  const content = typeof children === "string" ? escape(children) : children.join("")
  return "<" + tag + start + ">" + content + "</" + tag + ">"
}

export function toSvg(mark: Mark, options: { theme?: Theme } = {}): string {
  return themed(mark, options)(serialize)
}
