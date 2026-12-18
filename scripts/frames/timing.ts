export function median(ratios: readonly number[]) {
  if (ratios.length % 2 !== 1 || ratios.some((value) => !Number.isFinite(value) || value <= 0))
    throw new RangeError("Expected an odd number of positive, finite frame time ratios")
  return ratios.toSorted((a, b) => a - b)[Math.floor(ratios.length / 2)]!
}

export const limit = 1.2
export const trials = 3

export function verdict(results: readonly number[]) {
  if (results.length !== trials) throw new RangeError(`Expected ${trials} trials`)
  const ratio = median(results)
  return { ratio, slower: ratio > limit }
}
