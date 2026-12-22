import type { Lens } from "./camera.ts"
import type { Edge, Face, Solid } from "./solid.ts"

/**
 * The faces of a solid as flat numbers. Face f has the loops from loops[f] up to loops[f + 1], and
 * loop l has the corners from ends[l] up to ends[l + 1].
 */
export type Shape = {
  readonly count: number
  /** The point at each corner. */
  readonly corners: Int32Array
  readonly ends: Int32Array
  readonly loops: Int32Array
  /** Three numbers for each face. */
  readonly normals: Float64Array
  /** The surface normal at each corner, three numbers each. */
  readonly bends: Float64Array
}

/** Remember an answer for as long as the list it came from lives. A solid is never changed in place. */
function once<K extends object, V>(work: (key: K) => V): (key: K) => V {
  const known = new WeakMap<K, V>()
  return (key) => {
    let value = known.get(key)
    if (value === undefined) known.set(key, (value = work(key)))
    return value
  }
}

export const shape: (faces: readonly Face[]) => Shape = once((faces) => {
  let rings = 0,
    size = 0
  for (const face of faces) {
    rings += face.loops.length
    for (const loop of face.loops) size += loop.length
  }
  const corners = new Int32Array(size),
    ends = new Int32Array(rings + 1),
    loops = new Int32Array(faces.length + 1)
  const normals = new Float64Array(faces.length * 3),
    bends = new Float64Array(size * 3)
  let ring = 0,
    at = 0
  for (let f = 0; f < faces.length; f++) {
    const face = faces[f]!
    normals[f * 3] = face.normal[0]
    normals[f * 3 + 1] = face.normal[1]
    normals[f * 3 + 2] = face.normal[2]
    for (let l = 0; l < face.loops.length; l++) {
      const loop = face.loops[l]!,
        turned = face.corners[l]!
      for (let i = 0; i < loop.length; i++) {
        const bend = turned[i]!
        corners[at] = loop[i]!
        bends[at * 3] = bend[0]
        bends[at * 3 + 1] = bend[1]
        bends[at * 3 + 2] = bend[2]
        at++
      }
      ends[++ring] = at
    }
    loops[f + 1] = ring
  }
  return { count: faces.length, corners, ends, loops, normals, bends }
})

/** The edges worth drawing. */
export const creased: (edges: readonly Edge[]) => readonly Edge[] = once((edges) =>
  edges.filter((edge) => edge.crease),
)

/** A solid as one lens sees it. */
export type Sight = {
  readonly shape: Shape
  readonly closed: boolean
  /** Three numbers for each point in the model, and the same on the page. */
  readonly points: Float64Array
  readonly page: Float64Array
  /** Faces turned toward the eye. */
  readonly front: Uint8Array
  /** Points behind the lens, which have no place on the page. Left out when there are none. */
  readonly behind: Uint8Array | undefined
}

/** The points of a solid, three numbers each. */
export function pack({ points }: Solid): Float64Array {
  const flat = new Float64Array(points.length * 3)
  for (let i = 0; i < points.length; i++) {
    const point = points[i]!
    flat[i * 3] = point[0]
    flat[i * 3 + 1] = point[1]
    flat[i * 3 + 2] = point[2]
  }
  return flat
}

export function look(
  { faces, closed }: Solid,
  { lens, points }: { lens: Lens; points: Float64Array },
): Sight {
  const known = shape(faces)
  const { count, corners, ends, loops, normals } = known
  const page = new Float64Array(points.length)
  lens.see(points, { to: page, count: points.length / 3 })
  const front = new Uint8Array(count)
  for (let f = 0; f < count; f++)
    front[f] = lens.facing(normals, f * 3, points, corners[ends[loops[f]!]!]! * 3) > 0 ? 1 : 0
  let behind: Uint8Array | undefined
  if (lens.deep)
    for (let i = 0; i < points.length; i += 3)
      if (lens.clearance(points, i) <= 0) {
        behind ??= new Uint8Array(points.length / 3)
        behind[i / 3] = 1
      }
  return { shape: known, closed, points, page, front, behind }
}
