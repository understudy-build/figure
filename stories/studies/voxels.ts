import type { Point3 } from "@understudy-build/figure/react"

import { each } from "./parts"

export const offset = 16
export const side = 15

const depth = ([x, y, z]: Point3) => x + y + z * 0.08
function carve() {
  const core: Point3[] = []
  const shell: Point3[] = []
  for (const z of each(side)) {
    const disk = each(side).filter((x) => Math.hypot(x - 7, z - 7) <= 7.55)
    const triangle = each(side).filter((y) => Math.abs(y - 7) <= 7 - z / 2)
    // Each cube covers one cell on each wall. Pair every cell of the wider row
    // with one in the narrower row, cycling the pairing to vary the shape.
    const count = Math.max(disk.length, triangle.length)
    const phase = Math.floor(6 * Math.sin(0.53 * z)) % triangle.length
    const keep = new Set<number>()
    for (const i of each(count)) {
      const x = disk[Math.floor((i * disk.length) / count)]!
      const y =
        triangle[
          (Math.floor((i * triangle.length) / count) + phase + triangle.length) % triangle.length
        ]!
      keep.add(x * side + y)
    }
    for (const x of disk)
      for (const y of triangle) {
        const blocks = keep.has(x * side + y) ? core : shell
        blocks.push([x + offset, y + offset, z])
      }
  }
  shell.sort((a, b) => depth(a) - depth(b))
  return { core, shell }
}

const { core, shell } = carve()
export const total = core.length + shell.length
export const removable = shell.length
export function remaining(removed: number) {
  return [...core, ...shell.slice(0, removable - removed)]
}

export function cast(blocks: Point3[], axis: 0 | 1) {
  return new Set(blocks.map((block) => block[axis] * side + block[2]))
}
