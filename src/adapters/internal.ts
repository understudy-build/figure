import * as annotations from "../annotation.ts"
import type { Curve } from "../curve.ts"
import type { Point } from "../geometry.ts"
import * as marks from "../marks.ts"
import { scale as makeScale, type Scale } from "../scale.ts"
import { drawing, type Mark, type Attributes, type Renderer, type ViewBox } from "../svg.ts"
import { themed, type Theme, type Tone } from "../theme.ts"

export type Style = {
  tone?: Tone
  stroke?: string
  strokeWidth?: string | number
  fill?: string
  opacity?: number
  attrs?: Attributes
}
export type ProviderProps<T> = { theme: Theme; children?: T }
export type FigureProps<T> = { theme?: Theme } & (
  | { drawing: Mark; children?: never; viewBox?: never; label?: never; attrs?: never }
  | { drawing?: never; viewBox: ViewBox; label: string; attrs?: Attributes; children?: T }
)
export type PointProps = Style & { at: Point; radius?: number; open?: boolean }
export type ArrowProps = Style & { from: Point; to: Point }
export type GuideProps = ArrowProps & { dashed?: boolean }
export type PathProps = Style & { d: string | Curve }
export type TextProps<T> = Style & { at: Point; children?: T }
export type ScaleProps = Style & Scale
export type DimensionProps = ArrowProps & { label: string; offset?: number }
export type AngleProps = Style & {
  at: Point
  from: number
  to: number
  radius: number
  label: string
}
export type LeaderProps = Style & { at: Point; to: Point; label: string }
export type MarkProps = { of: Mark }
export type DetailProps<T> = Style & Parameters<typeof annotations.detail>[0] & { children?: T }

function attributes({ tone, stroke, strokeWidth, fill, opacity, attrs }: Style): Attributes {
  return {
    ...(tone !== undefined && { tone }),
    ...(stroke !== undefined && { stroke }),
    ...(strokeWidth !== undefined && { "stroke-width": strokeWidth }),
    ...(fill !== undefined && { fill }),
    ...(opacity !== undefined && { opacity }),
    ...attrs,
  }
}

// Only this private group represents a host slot. A real SVG group passes through.
const placeholder: Attributes = {}
const slot: Mark = (render) => render("g", { attrs: placeholder, children: [] })
export function insert<T>(
  mark: Mark,
  { render, children }: { render: Renderer<T>; children: () => T },
): T {
  return mark((tag, node) => (node.attrs === placeholder ? children() : render(tag, node)))
}

export function figure(
  props: FigureProps<unknown>,
  { inherited, defaultSlot }: { inherited: Theme | undefined; defaultSlot?: unknown },
): Mark {
  if (props.drawing !== undefined) {
    if (
      props.viewBox !== undefined ||
      props.label !== undefined ||
      props.children != null ||
      defaultSlot != null ||
      props.attrs !== undefined
    )
      throw new TypeError("Pass a drawing or compose a figure with a viewBox and label")
    return themed(props.drawing, { inherited, theme: props.theme })
  }
  return drawing(
    {
      viewBox: props.viewBox,
      label: props.label,
      attrs: props.attrs ?? {},
      theme: { ...inherited, ...props.theme },
    },
    [slot],
  )
}

export function point(props: PointProps): Mark {
  return marks.point(props.at, { ...props, attrs: attributes(props) })
}
export function guide(props: GuideProps): Mark {
  return marks.guide(props.from, { ...props, attrs: attributes(props) })
}
export function arrow(props: ArrowProps): Mark {
  return marks.stroke(marks.arrowData(props.from, props.to), attributes(props))
}
export function path(props: PathProps): Mark {
  return marks.path(props.d, attributes(props))
}
export function text(props: TextProps<unknown>): Mark {
  return marks.text([slot], { at: props.at, attrs: attributes(props) })
}
export function scale(props: ScaleProps): Mark {
  return makeScale({ ...props, attrs: attributes(props) })
}
export function dimension(props: DimensionProps): Mark {
  return annotations.dimension(props.from, { ...props, attrs: attributes(props) })
}
export function angle(props: AngleProps): Mark {
  return annotations.angle(props.at, { ...props, attrs: attributes(props) })
}
export function leader(props: LeaderProps): Mark {
  return annotations.leader(props.at, { ...props, attrs: attributes(props) })
}
export function detail(props: DetailProps<unknown>): Mark {
  const { id, at, center, radius, zoom } = props
  return annotations.detail({ id, at, center, radius, zoom, attrs: attributes(props) }, [slot])
}

export const themeKey: unique symbol = Symbol("Figure theme")
export type Tree = null | { tag: string; attrs: Attributes; children: string | readonly Tree[] }
export function tree(mark: Mark): Tree {
  return insert<Tree>(mark, { render: (tag, node) => ({ tag, ...node }), children: () => null })
}
