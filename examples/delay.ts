export function pulse(x: number): string {
  return Array.from({ length: 321 }, (_, i) => {
    const t = 40 + i * 2
    const signal = Math.exp(-(((t - x) / 42) ** 2))
    return (i === 0 ? "M" : "L") + t + " " + (241 - 135 * signal).toFixed(2)
  }).join("")
}

export const ticks = Array.from({ length: 9 }, (_, i) => i * 20)
