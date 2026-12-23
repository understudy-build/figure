import type { Component, Snippet } from "svelte"

import AngleView from "./Angle.svelte"
import ArrowView from "./Arrow.svelte"
import DetailView from "./Detail.svelte"
import DimensionView from "./Dimension.svelte"
import FigureView from "./Figure.svelte"
import GuideView from "./Guide.svelte"
import HatchView from "./Hatch.svelte"
import * as p from "./internal.ts"
import LeaderView from "./Leader.svelte"
import MarkView from "./Mark.svelte"
import PathView from "./Path.svelte"
import PointView from "./Point.svelte"
import ScaleView from "./Scale.svelte"
import TextView from "./Text.svelte"
import ThemeProviderView from "./ThemeProvider.svelte"

export { polar, projection, turn, type Point3 } from "../geometry.ts"
export { width } from "../marks.ts"
export type { Theme, Tone } from "../theme.ts"
export type { Attributes, ViewBox } from "../svg.ts"
export type Mark = import("../svg.ts").Mark
export type Point = import("../geometry.ts").Point

export const ThemeProvider: Component<p.ProviderProps<Snippet>> = ThemeProviderView
export const Figure: Component<p.FigureProps<Snippet>> = FigureView
export const Point: Component<p.PointProps> = PointView
export const Guide: Component<p.GuideProps> = GuideView
export const Arrow: Component<p.ArrowProps> = ArrowView
export const Path: Component<p.PathProps> = PathView
export const Hatch: Component<p.HatchProps> = HatchView
export const Text: Component<p.TextProps<Snippet>> = TextView
export const Scale: Component<p.ScaleProps> = ScaleView
export const Dimension: Component<p.DimensionProps> = DimensionView
export const Angle: Component<p.AngleProps> = AngleView
export const Leader: Component<p.LeaderProps> = LeaderView
/** Draw a core mark, such as a view of a 3D scene, among other components. */
export const Mark: Component<p.MarkProps> = MarkView
export const Detail: Component<p.DetailProps<Snippet>> = DetailView
