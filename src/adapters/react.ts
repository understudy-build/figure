import {
  Fragment,
  createElement,
  createContext,
  useContext,
  type ReactNode,
  type ReactElement,
} from "react"

import type { Renderer, Attributes } from "../svg.ts"
import type { Theme } from "../theme.ts"
import * as p from "./internal.ts"

export { polar, projection, turn, type Point3 } from "../geometry.ts"
export type { Theme, Tone } from "../theme.ts"
export type { Attributes, ViewBox } from "../svg.ts"
export type Mark = import("../svg.ts").Mark
export type Point = import("../geometry.ts").Point

const names = new Map<string, string>()

/** The React name of an SVG attribute. A drawing repeats a few names thousands of times. */
function prop(name: string): string {
  let known = names.get(name)
  if (known === undefined) names.set(name, (known = renamed(name)))
  return known
}

function renamed(name: string): string {
  if (name === "class") return "className"
  if (name === "tabindex") return "tabIndex"
  if (name.startsWith("aria-") || name.startsWith("data-")) return name
  return name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase())
}

function style(css: string) {
  return Object.fromEntries(
    css
      .split(";")
      .filter(Boolean)
      .map((rule) => {
        const i = rule.indexOf(":")
        const key = rule.slice(0, i).trim()
        return [key.startsWith("--") ? key : prop(key), rule.slice(i + 1).trim()]
      }),
  )
}

function properties(attrs: Attributes) {
  const out: Record<string, unknown> = {}
  for (const name in attrs)
    if (Object.hasOwn(attrs, name))
      out[prop(name)] = name === "style" ? style(String(attrs[name])) : attrs[name]
  return out
}
const render: Renderer<ReactElement> = (tag, { attrs, children }) => {
  const props = properties(attrs)
  return typeof children === "string"
    ? createElement(tag, props, children)
    : createElement(tag, props, ...children)
}
const context = createContext<Theme>({})
export function ThemeProvider({ theme, children }: p.ProviderProps<ReactNode>): ReactElement {
  return createElement(context.Provider, { value: { ...useContext(context), ...theme } }, children)
}

function wrap(mark: Mark, children: ReactNode): ReactElement {
  return p.insert<ReactElement>(mark, {
    render,
    children: () => createElement(Fragment, null, children),
  })
}

export function Figure(props: p.FigureProps<ReactNode>): ReactElement {
  return wrap(p.figure(props, { inherited: useContext(context) }), props.children)
}
export function Point(props: p.PointProps): ReactElement {
  return p.point(props)(render)
}
export function Guide(props: p.GuideProps): ReactElement {
  return p.guide(props)(render)
}
export function Arrow(props: p.ArrowProps): ReactElement {
  return p.arrow(props)(render)
}
export function Path(props: p.PathProps): ReactElement {
  return p.path(props)(render)
}
export function Hatch(props: p.HatchProps): ReactElement {
  return p.hatch(props)(render)
}
export function Text(props: p.TextProps<ReactNode>): ReactElement {
  return wrap(p.text(props), props.children)
}
export function Scale(props: p.ScaleProps): ReactElement {
  return p.scale(props)(render)
}
export function Dimension(props: p.DimensionProps): ReactElement {
  return p.dimension(props)(render)
}
export function Angle(props: p.AngleProps): ReactElement {
  return p.angle(props)(render)
}
export function Leader(props: p.LeaderProps): ReactElement {
  return p.leader(props)(render)
}
/** Draw a core mark, such as a view of a 3D scene, among other components. */
export function Mark({ of }: p.MarkProps): ReactElement {
  return of(render)
}
export function Detail(props: p.DetailProps<ReactNode>): ReactElement {
  return wrap(p.detail(props), props.children)
}
