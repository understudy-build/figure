import {
  Fragment,
  createElement,
  createContext,
  useContext,
  type ReactNode,
  type ReactElement,
} from "react"

import type { Renderer } from "../svg.ts"
import type { Theme } from "../theme.ts"
import * as p from "./internal.ts"

export { polar, projection, turn, type Point3 } from "../geometry.ts"
export { width } from "../marks.ts"
export type { Theme, Tone } from "../theme.ts"
export type { Attributes, ViewBox } from "../svg.ts"
export type Mark = import("../svg.ts").Mark
export type Point = import("../geometry.ts").Point

const names = new Map([
  ["class", "className"],
  ["tabindex", "tabIndex"],
])

/** The React name of an SVG attribute. A drawing repeats a few names thousands of times. */
function prop(name: string): string {
  let known = names.get(name)
  if (!known) {
    known = /^(aria|data)-/.test(name)
      ? name
      : name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase())
    names.set(name, known)
  }
  return known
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

const render: Renderer<ReactElement> = (tag, { attrs, children }) => {
  const props: Record<string, unknown> = {}
  for (const name of Object.keys(attrs))
    props[prop(name)] = name === "style" ? style(String(attrs[name])) : attrs[name]
  return createElement(tag, props, ...(typeof children === "string" ? [children] : children))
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
