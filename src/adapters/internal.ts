import * as annotations from "../annotation.ts"
import type { Curve } from "../curve.ts"
import type { Point } from "../geometry.ts"
import { hatch as makeHatch } from "../hatch.ts"
import * as marks from "../marks.ts"
import { scale as makeScale, type Scale } from "../scale.ts"
import {
  drawing,
  type Mark,
  type Attributes,
  type Renderer,
  type Style,
  type ViewBox,
} from "../svg.ts"
import { themed, type Theme } from "../theme.ts"

export type { Style }
export type ProviderProps<T> = { theme: Theme; children?: T }
export type FigureProps<T> = { theme?: Theme } & (
  | { drawing: Mark; children?: never; viewBox?: never; label?: never; attrs?: never }
  | { drawing?: never; viewBox: ViewBox; label: string; attrs?: Attributes; children?: T }
)
export type PointProps = Style & { at: Point; radius?: number; open?: boolean }
type Span = { from: Point; to: Point }
export type ArrowProps = Style &
  ((Span & { along?: never }) | { along: Curve; from?: never; to?: never })
export type GuideProps = Style & Span & { dashed?: boolean }
export type PathProps = Style & { d: string | Curve }
export type HatchProps = PathProps & { pitch?: number; angle?: number }
export type TextProps<T> = Style & { at: Point; children?: T }
export type ScaleProps = Style & Scale
export type DimensionProps = Style & Span & { label: string; offset?: number }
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

export function point({ at, ...rest }: PointProps): Mark {
  return marks.point(at, rest)
}
export function guide({ from, ...rest }: GuideProps): Mark {
  return marks.guide(from, rest)
}
export function arrow({ along, from, to, ...style }: ArrowProps): Mark {
  if (!along) return marks.arrow(from, { to, ...style })
  if (from || to) throw new TypeError("Pass an arrow a curve along, or from and to")
  return marks.arrowAlong(along, style)
}
export function path({ d, ...style }: PathProps): Mark {
  return marks.path(d, style)
}
export function hatch({ d, ...rest }: HatchProps): Mark {
  return makeHatch(d, rest)
}
export function text({ children: _children, ...rest }: TextProps<unknown>): Mark {
  return marks.text([slot], rest)
}
export function scale(props: ScaleProps): Mark {
  return makeScale(props)
}
export function dimension({ from, ...rest }: DimensionProps): Mark {
  return annotations.dimension(from, rest)
}
export function angle({ at, ...rest }: AngleProps): Mark {
  return annotations.angle(at, rest)
}
export function leader({ at, ...rest }: LeaderProps): Mark {
  return annotations.leader(at, rest)
}
export function detail({ children: _children, ...rest }: DetailProps<unknown>): Mark {
  return annotations.detail(rest, [slot])
}

export const themeKey: unique symbol = Symbol("Figure theme")
export type Tree = null | { tag: string; attrs: Attributes; children: string | readonly Tree[] }
export function tree(mark: Mark): Tree {
  return insert<Tree>(mark, { render: (tag, node) => ({ tag, ...node }), children: () => null })
}
