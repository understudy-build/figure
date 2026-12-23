import { color, paint, themed, type Tone, type Theme } from "./theme.ts"
export type Attributes = Readonly<Record<string, string | number> & { tone?: Tone }>

/** How a mark is drawn. `attrs` takes any other SVG attribute under its SVG name, and wins. */
export type Style = {
  tone?: Tone
  stroke?: string
  strokeWidth?: string | number
  fill?: string
  opacity?: number
  attrs?: Attributes
}

/** The SVG attributes of a mark's style. Anything else left in its options is a mistake. */
export function attributes({
  tone,
  stroke,
  strokeWidth,
  fill,
  opacity,
  attrs,
  ...rest
}: Style): Attributes {
  const [stray] = Object.entries(rest).find(([, value]) => value !== undefined) ?? []
  if (stray !== undefined)
    throw new TypeError('Unknown option "' + stray + '". Pass SVG attributes in attrs')
  return {
    ...(tone !== undefined && { tone }),
    ...(stroke !== undefined && { stroke }),
    ...(strokeWidth !== undefined && { "stroke-width": strokeWidth }),
    ...(fill !== undefined && { fill }),
    ...(opacity !== undefined && { opacity }),
    ...attrs,
  }
}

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

function writable(key: string, value: unknown): void {
  if (typeof value !== "string" && typeof value !== "number")
    throw new TypeError("Expected a string or a number in " + key)
  if (typeof value === "number" && !Number.isFinite(value))
    throw new RangeError("Invalid SVG number in " + key)
}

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
    const painted = attrs.tone ? paint(attrs) : attrs
    // The types rule out undefined, but JavaScript and JSX pass it for an attribute to leave out.
    let gaps = false
    for (const [key, value] of Object.entries<unknown>(painted)) {
      if (!name.test(key)) throw new TypeError("Invalid SVG attribute name")
      if (value === undefined) gaps = true
      else writable(key, value)
    }
    return render(tag, {
      attrs: gaps
        ? Object.fromEntries(Object.entries(painted).filter(([, value]) => value !== undefined))
        : painted,
      children: typeof children === "string" ? children : children.map((child) => child(render)),
    })
  }
}

export function group(children: readonly Mark[], attrs: Attributes = {}): Mark {
  return element("g", { attrs, children })
}

export type ViewBox = readonly [x: number, y: number, width: number, height: number]

/** The root is an image unless `attrs.role` says it holds parts to focus or press. */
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
  // The root joins its style with others, which would turn any value into text.
  writable("style", attrs?.["style"] ?? "")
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
        role: attrs?.["role"] ?? "img",
        "aria-label": label,
      },
      children,
    }),
    { theme },
  )
}

function escape(value: string): string {
  // Path data has nothing to escape, and one look is cheaper than four copies.
  if (!/[&<>"]/.test(value)) return value
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

/** What a tag takes from the tags around it. */
type Scope = Readonly<{
  /** Theme values, by custom property name without `--fig-`. */
  tokens: Readonly<Record<string, string>>
  nested: boolean
  /** Whether the inherited paint is `currentColor`. */
  stroke: boolean
  fill: boolean
}>
/** A tag waits for its scope: a renderer reaches the children before the root. */
type Write = (scope: Scope) => string

const page: Scope = { tokens: {}, nested: false, stroke: false, fill: false }
const declaration = /(?:^|;)\s*--fig-([\w-]+)\s*:\s*([^;]+)/g
const reference = /var\(--fig-([\w-]+)(?:,(?:[^()]|\([^()]*\))*)?\)/g
const product = /calc\(([\d.]+) \* ([\d.]+)px\)/g

// Only browsers read custom properties and `calc`. Other SVG readers need the value itself.
function plain(value: string, tokens: Scope["tokens"]): string {
  if (tokens === page.tokens || !value.includes("var(--fig-")) return value
  return value
    .replace(reference, (whole, token: string) => tokens[token] ?? whole)
    .replace(product, (_, one: string, other: string) =>
      String(Math.round(Number(one) * Number(other) * 1000) / 1000),
    )
}

const serialize: Renderer<Write> =
  (tag, { attrs, children }) =>
  (scope) => {
    const style = String(attrs["style"] ?? "")
    const tokens = style.includes("--fig-")
      ? {
          ...scope.tokens,
          ...Object.fromEntries(Array.from(style.matchAll(declaration), ([, ...pair]) => pair)),
        }
      : scope.tokens
    let start = ""
    for (const [key, value] of Object.entries(attrs)) {
      start += " " + key + '="' + escape(plain(String(value), tokens)) + '"'
    }
    const follows = (key: "stroke" | "fill") =>
      attrs[key] === undefined
        ? scope[key] && !style.includes(key + ":")
        : attrs[key] === "currentColor"
    const stroke = follows("stroke"),
      fill = follows("fill")
    // Some readers fix `currentColor` where a paint is set, so a tone has to set the paint again.
    if (attrs["color"] !== undefined) {
      for (const [key, set] of Object.entries({ stroke, fill }))
        if (set && attrs[key] === undefined) start += " " + key + '="currentColor"'
    }
    const root = tag === "svg" && !scope.nested
    // A background on the root is CSS, which only a browser paints.
    const [x = 0, y = 0] = String(attrs["viewBox"] ?? "").split(" ")
    const paper =
      root && tokens["paper"]
        ? `<rect x="${x}" y="${y}" width="100%" height="100%" fill="${escape(tokens["paper"])}" stroke="none"></rect>`
        : ""
    const inner =
      tokens === scope.tokens && stroke === scope.stroke && fill === scope.fill && !root
        ? scope
        : { tokens, nested: true, stroke, fill }
    const content =
      typeof children === "string"
        ? escape(children)
        : children.map((child) => child(inner)).join("")
    return "<" + tag + start + ">" + paper + content + "</" + tag + ">"
  }

/**
 * A theme value set on the drawing is written in place of its custom property, so a full preset
 * leaves a file that any SVG reader draws like a browser. Unset values stay as `var(--fig-*)`.
 */
export function toSvg(mark: Mark, options: { theme?: Theme } = {}): string {
  return themed(mark, options)(serialize)(page)
}
