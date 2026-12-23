import {
  defineComponent,
  type DefineComponent,
  inject,
  provide,
  h,
  Fragment,
  type FunctionalComponent,
  type VNode,
  type InjectionKey,
  type PropType,
  type Slots,
} from "vue"

import type { Renderer } from "../svg.ts"
import type { Theme } from "../theme.ts"
import * as p from "./internal.ts"

export { polar, projection, turn, type Point3 } from "../geometry.ts"
export { width } from "../marks.ts"
export type { Theme, Tone } from "../theme.ts"
export type { Attributes, ViewBox } from "../svg.ts"
export type Mark = import("../svg.ts").Mark
export type Point = import("../geometry.ts").Point

const key: InjectionKey<() => Theme> = Symbol("Figure theme")
const empty = (): Theme => ({})

export const ThemeProvider: DefineComponent<{ theme: Theme }> = defineComponent({
  name: "FigureThemeProvider",
  props: { theme: { type: Object as PropType<Theme>, required: true } },
  setup(props, { slots }) {
    const parent = inject(key, empty)
    provide(key, () => ({ ...parent(), ...props.theme }))
    return () => slots["default"]?.()
  },
})

const render: Renderer<VNode> = (tag, { attrs, children }) =>
  h(tag, attrs, typeof children === "string" ? children : [...children])
function component<P extends object>(
  draw: (props: P, slots: Slots) => Mark,
  keys: string[],
): FunctionalComponent<P> {
  const view: FunctionalComponent<P> = (props, { slots }) =>
    p.insert(draw(props, slots), {
      render,
      children: () => h(Fragment, slots["default"]?.() ?? []),
    })
  view.props = keys
  view.inheritAttrs = false
  return view
}

export const Figure: FunctionalComponent<p.FigureProps<never>> = component<p.FigureProps<never>>(
  (props, slots) =>
    p.figure(props, { inherited: inject(key, empty)(), defaultSlot: slots["default"] }),
  ["drawing", "viewBox", "label", "theme", "attrs"],
)
const style = ["attrs", "tone", "stroke", "strokeWidth", "fill", "opacity"]
export const Point: FunctionalComponent<p.PointProps> = component<p.PointProps>(
  (props) => p.point({ ...props, open: flag(props.open) }),
  [...style, "at", "radius", "open"],
)
export const Guide: FunctionalComponent<p.GuideProps> = component<p.GuideProps>(
  (props) => p.guide({ ...props, dashed: flag(props.dashed) }),
  [...style, "from", "to", "dashed"],
)
export const Arrow: FunctionalComponent<p.ArrowProps> = component<p.ArrowProps>(p.arrow, [
  ...style,
  "from",
  "to",
  "along",
])
export const Path: FunctionalComponent<p.PathProps> = component<p.PathProps>(p.path, [
  ...style,
  "d",
])
export const Hatch: FunctionalComponent<p.HatchProps> = component<p.HatchProps>(p.hatch, [
  ...style,
  "d",
  "pitch",
  "angle",
])
export const Text: FunctionalComponent<p.TextProps<never>> = component<p.TextProps<never>>(p.text, [
  ...style,
  "at",
])
export const Scale: FunctionalComponent<p.ScaleProps> = component<p.ScaleProps>(p.scale, [
  ...style,
  "kind",
  "center",
  "from",
  "radius",
  "aspect",
  "length",
  "steps",
  "major",
  "majorLength",
  "minorLength",
])
export const Dimension: FunctionalComponent<p.DimensionProps> = component<p.DimensionProps>(
  p.dimension,
  [...style, "from", "to", "label", "offset"],
)
export const Angle: FunctionalComponent<p.AngleProps> = component<p.AngleProps>(p.angle, [
  ...style,
  "at",
  "from",
  "to",
  "radius",
  "label",
])
export const Leader: FunctionalComponent<p.LeaderProps> = component<p.LeaderProps>(p.leader, [
  ...style,
  "at",
  "to",
  "label",
])
/** Draw a core mark, such as a view of a 3D scene, among other components. */
export const Mark: FunctionalComponent<p.MarkProps> = component<p.MarkProps>(({ of }) => of, ["of"])
export const Detail: FunctionalComponent<p.DetailProps<never>> = component<p.DetailProps<never>>(
  p.detail,
  [...style, "id", "at", "center", "radius", "zoom"],
)
function flag(value: boolean | "" | undefined): boolean {
  return value === "" || Boolean(value)
}
