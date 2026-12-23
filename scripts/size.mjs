import { deepStrictEqual } from "node:assert"
import { resolve } from "node:path"
import { gzipSync } from "node:zlib"

import { rolldown } from "rolldown"

import manifest from "../package.json" with { type: "json" }

// Re-exporting the selected names keeps the API live without counting application code.
const bundle = async (file, names) => {
  const build = await rolldown({
    input: "consumer",
    platform: "neutral",
    plugins: [
      {
        name: "consumer",
        resolveId: (id) => (id === "consumer" ? id : null),
        load: (id) =>
          id === "consumer" ? `export ${names} from ${JSON.stringify(resolve(file))}` : null,
      },
    ],
  })
  try {
    const { output } = await build.generate({ format: "esm", minify: true })
    const [chunk] = output
    if (
      output.length !== 1 ||
      chunk.type !== "chunk" ||
      chunk.imports.length ||
      chunk.dynamicImports.length
    ) {
      throw new Error(`Expected a self-contained bundle for ${file}`)
    }
    return chunk
  } finally {
    await build.close()
  }
}

await Promise.all(
  Object.entries({
    geometry: ["polar", "projection"],
    arrow: ["drawing", "arrow", "toSvg"],
    dimension: ["drawing", "dimension", "toSvg"],
    core: null,
    dom: ["draw", "toElement", "toPoint"],
    space: null,
  }).map(async ([label, names]) => {
    const file = manifest.exports[label === "dom" || label === "space" ? "./" + label : "."].default
    const chunk = await bundle(file, names ? "{" + names.join(",") + "}" : "*")
    if (names) deepStrictEqual(new Set(chunk.exports), new Set(names))
    console.log(
      label,
      Buffer.byteLength(chunk.code),
      "B minified",
      gzipSync(chunk.code).length,
      "B gzipped",
    )
  }),
)
