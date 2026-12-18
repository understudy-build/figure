import { expect, it } from "vitest"

import { aggregate, balance, limit, representative, verdict } from "../scripts/frames/timing.ts"

const pair = (head: number) => ({ base: 1, head })

it("reports the observed times that produced the median paired ratio", () => {
  const middle = { base: 10, head: 11 }
  const trial = representative([{ base: 20, head: 19 }, middle, { base: 12, head: 18 }])
  expect(verdict([trial, pair(2), pair(0.9)])).toEqual({ ...middle, ratio: 1.1, slower: false })
})

it("ignores an isolated pause in a pair or a single slow worker", () => {
  const pairs = [1, 0.99, 1.01, 1, 8, 1, 1.01, 1, 0.98]
  expect(verdict([representative(pairs.map(pair)), pair(1.7), pair(0.99)]).slower).toBe(false)
})

it("requires a majority of trials above the limit for one scene", () => {
  expect(verdict([limit, limit + 0.01, 1].map(pair)).slower).toBe(false)
  expect(verdict([limit + 0.02, 1, limit + 0.01].map(pair)).slower).toBe(true)
})

it("cannot pass a scene with missing or invalid measurements", () => {
  for (const ratios of [[], [1], [1, 1], [1, NaN, 1], [1, Infinity, 1], [0, 1, 1]]) {
    expect(() => verdict(ratios.map(pair))).toThrow(RangeError)
  }
})

it("catches broad slowdowns below the individual scene limit", () => {
  const ratios = [1.08, 1.07, 1.09, 1.08, 1.06, 1.1, 1.08]
  expect(aggregate(ratios)?.slower).toBe(true)
})

it("weights reciprocal changes equally and ignores shards with too few comparisons", () => {
  expect(aggregate([1.2, 1 / 1.2, 1])?.ratio).toBeCloseTo(1)
  expect(aggregate([1.05, 1.05, 1.05])?.slower).toBe(false)
  expect(aggregate([1.08, 1.08])).toBeNull()
  expect(aggregate([])).toBeNull()
})

it("removes a first-worker penalty without hiding a real slowdown", () => {
  const trial = balance({ base: 10, head: 15 }, { base: 12.5, head: 12 })
  expect(trial.head / trial.base).toBeCloseTo(1.2)
  const unchanged = balance({ base: 10, head: 12.5 }, { base: 12.5, head: 10 })
  expect(unchanged.head).toBe(unchanged.base)
})
