import { expect, test } from "vitest"

import { cast, remaining, removable, side, total } from "../stories/studies/voxels"

test("carving reaches the layer bound without losing a cell of either silhouette", () => {
  const solid = remaining(0)
  const sparse = remaining(removable)
  const disk = cast(solid, 0)
  const triangle = cast(solid, 1)
  expect(solid).toHaveLength(total)
  // Every intermediate arrangement contains the core and is a subset of the solid.
  expect(cast(sparse, 0)).toEqual(disk)
  expect(cast(sparse, 1)).toEqual(triangle)
  let bound = 0
  for (let z = 0; z < side; z++) {
    const widths = [disk, triangle].map(
      (mask) => [...mask].filter((cell) => cell % side === z).length,
    )
    bound += Math.max(...widths)
  }
  expect(bound).toBe(193)
  expect(sparse).toHaveLength(bound)
})
