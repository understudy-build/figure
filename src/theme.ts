import type { Attributes, Mark } from "./svg.ts"

export type Tone = "ink" | "muted" | "accent"
export type Theme = Readonly<{
  paper?: string
  ink?: string
  muted?: string
  accent?: string
  guide?: number
  weight?: number
  font?: string
  fontSize?: number
  halo?: number
}>

export function color(tone: Tone): string {
  return tone === "accent"
    ? "var(--fig-accent, #6948bc)"
    : tone === "muted"
      ? "var(--fig-muted, #767676)"
      : "var(--fig-ink, currentColor)"
}

export function paint({ tone, ...attrs }: Attributes): Attributes {
  return tone ? { color: color(tone), ...attrs } : attrs
}

function declarations(theme: Theme): string {
  return Object.entries(theme)
    .map(([key, value]) => {
      const token = key === "fontSize" ? "font-size" : key
      return "--fig-" + token + ":" + value + (key === "fontSize" ? "px" : "")
    })
    .join(";")
}

// Inherited tokens sit below the drawing's own styles. Local overrides win.
export function themed(
  mark: Mark,
  { inherited, theme }: { inherited?: Theme | undefined; theme?: Theme | undefined },
): Mark {
  if (!inherited && !theme) return mark
  return (render) =>
    mark((tag, node) => {
      if (tag !== "svg") return render(tag, node)
      const style = [
        inherited && declarations(inherited),
        node.attrs["style"],
        theme && declarations(theme),
      ]
        .filter(Boolean)
        .join(";")
      return render(tag, { ...node, attrs: { ...node.attrs, style } })
    })
}
