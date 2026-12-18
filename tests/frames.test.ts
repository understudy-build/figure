import { expect, it } from "vitest"

import { limit, median, verdict } from "../scripts/frames/timing.ts"

it("ignores an isolated pause in a pair or a single slow worker", () => {
  const pairs = [1, 0.99, 1.01, 1, 8, 1, 1.01, 1, 0.98]
  expect(verdict([median(pairs), 1.7, 0.99])).toEqual({ ratio: 1, slower: false })
})

it("requires a majority of trials above the limit for one scene", () => {
  expect(verdict([limit, limit + 0.01, 1]).slower).toBe(false)
  expect(verdict([limit + 0.02, 1, limit + 0.01]).slower).toBe(true)
})

it("cannot pass a scene with missing or invalid measurements", () => {
  for (const ratios of [[], [1], [1, 1], [1, NaN, 1], [1, Infinity, 1], [0, 1, 1]]) {
    expect(() => verdict(ratios)).toThrow(RangeError)
  }
})
