function median(ratios: readonly number[]) {
  if (ratios.length % 2 !== 1 || ratios.some((value) => !Number.isFinite(value) || value <= 0))
    throw new RangeError("Expected an odd number of positive, finite frame time ratios")
  return ratios.toSorted((a, b) => a - b)[Math.floor(ratios.length / 2)]!
}

type Pair = { base: number; head: number }

// Keep the observed pair behind the verdict. Dividing two independent medians can give a different ratio.
export function representative(pairs: readonly Pair[]) {
  const ratios = pairs.map(({ base, head }) => head / base)
  const ratio = median(ratios)
  return pairs[ratios.indexOf(ratio)]!
}

// A multiplicative penalty on the first worker cancels when each build starts first once.
export function balance(first: Pair, second: Pair): Pair {
  return {
    base: Math.sqrt(first.base * second.base),
    head: Math.sqrt(first.head * second.head),
  }
}

export const limit = 1.2
export const trials = 3

export function verdict(results: readonly Pair[]) {
  if (results.length !== trials) throw new RangeError(`Expected ${trials} trials`)
  const { base, head } = representative(results)
  const ratio = head / base
  return { base, head, ratio, slower: ratio > limit }
}

export const shardLimit = 1.07

export function aggregate(ratios: readonly number[]) {
  // With fewer than three scenes even unchanged subsets crossed the shard limit.
  if (ratios.length < 3) return null
  const ratio = Math.exp(ratios.reduce((sum, value) => sum + Math.log(value), 0) / ratios.length)
  return { ratio, slower: ratio > shardLimit }
}
