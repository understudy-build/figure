import { dynamic } from "@solidjs/web"
import { createContext, useContext, Show, type Element } from "solid-js"

import type { Renderer } from "../svg.ts"
import type { Theme } from "../theme.ts"
import * as p from "./internal.ts"

export { polar, projection, turn, type Point3 } from "../geometry.ts"
export { width } from "../marks.ts"
export type { Theme, Tone } from "../theme.ts"
export type { Attributes, ViewBox } from "../svg.ts"
export type Mark = import("../svg.ts").Mark
export type Point = import("../geometry.ts").Point

const context = createContext<() => Theme>(() => ({}))
export function ThemeProvider(props: p.ProviderProps<Element>): Element {
  const parent = useContext(context)
  return context({
    value: () => ({ ...parent(), ...props.theme }),
    get children() {
      return props.children
    },
  })
}

const render: Renderer<Element> = (tag, { attrs, children }) => {
  const Tag = dynamic(() => tag, { static: true })
  return Tag({ ...attrs, children })
}

function reactive(draw: () => Mark, children: () => Element = () => undefined): Element {
  return Show({
    get when() {
      return draw()
    },
    keyed: true,
    children: (mark: Mark) => p.insert(mark, { render, children }),
  })
}

export function Figure(props: p.FigureProps<Element>): Element {
  const theme = useContext(context)
  return reactive(
    () => p.figure(props, { inherited: theme() }),
    () => props.children,
  )
}
export function Point(props: p.PointProps): Element {
  return reactive(() => p.point(props))
}
export function Guide(props: p.GuideProps): Element {
  return reactive(() => p.guide(props))
}
export function Arrow(props: p.ArrowProps): Element {
  return reactive(() => p.arrow(props))
}
export function Path(props: p.PathProps): Element {
  return reactive(() => p.path(props))
}
export function Hatch(props: p.HatchProps): Element {
  return reactive(() => p.hatch(props))
}
export function Text(props: p.TextProps<Element>): Element {
  return reactive(
    () => p.text(props),
    () => props.children,
  )
}
export function Scale(props: p.ScaleProps): Element {
  return reactive(() => p.scale(props))
}
export function Dimension(props: p.DimensionProps): Element {
  return reactive(() => p.dimension(props))
}
export function Angle(props: p.AngleProps): Element {
  return reactive(() => p.angle(props))
}
export function Leader(props: p.LeaderProps): Element {
  return reactive(() => p.leader(props))
}
/** Draw a core mark, such as a view of a 3D scene, among other components. */
export function Mark(props: p.MarkProps): Element {
  return reactive(() => props.of)
}
export function Detail(props: p.DetailProps<Element>): Element {
  return reactive(
    () => p.detail(props),
    () => props.children,
  )
}
