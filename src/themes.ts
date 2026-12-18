import type { Theme } from "./theme.ts"
// Named fonts come before the generic one: some SVG readers know no `ui-monospace` and no `monospace`.
const font = "ui-monospace, SFMono-Regular, Menlo, Consolas, DejaVu Sans Mono, monospace"
const base = { font, fontSize: 13, weight: 1, halo: 5 }
export const paper: Theme = {
  ...base,
  paper: "#ebeae5",
  ink: "#191918",
  muted: "#565550",
  accent: "#6948bc",
  guide: 0.3,
}
export const ink: Theme = {
  ...base,
  paper: "#181817",
  ink: "#f2f1e9",
  muted: "#bcbab2",
  accent: "#b8a2ff",
  guide: 0.33,
}
export const blueprint: Theme = {
  ...base,
  paper: "#123468",
  ink: "#f0f5ff",
  muted: "#a9c5eb",
  accent: "#ffda79",
  guide: 0.35,
  weight: 1.2,
}
export const graphite: Theme = {
  ...base,
  paper: "#f6f5f2",
  ink: "#403f3c",
  muted: "#827e77",
  accent: "#171614",
  guide: 0.22,
  weight: 0.85,
  font: "Georgia, serif",
  fontSize: 14,
}
export const technical: Theme = {
  ...base,
  paper: "#ffffff",
  ink: "#0e1012",
  muted: "#5a656e",
  accent: "#cf261f",
  guide: 0.25,
  font: "Arial, sans-serif",
  halo: 4,
}
export const terminal: Theme = {
  ...base,
  paper: "#07150f",
  ink: "#80efa8",
  muted: "#6caf8a",
  accent: "#dbff83",
  guide: 0.25,
  weight: 1.25,
}
