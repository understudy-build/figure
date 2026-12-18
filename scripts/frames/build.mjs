import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

import { rolldown } from "rolldown"
import { parseSync, transformSync } from "rolldown/utils"

// Read the catalog without evaluating any study. A study may use an API missing from the base at module scope.
async function catalog(dir, section) {
  const path = resolve("stories", section, "catalog.ts")
  let { code } = transformSync(path, readFileSync(path, "utf8"))
  const { module } = parseSync("catalog.js", code)
  for (const { start, end, entries, moduleRequest } of module.staticImports.toReversed()) {
    const source = resolve("stories", section, moduleRequest.value)
    const bindings = entries.map(
      ({ importName, localName }) =>
        `const ${localName.value} = ${JSON.stringify({ source, name: importName.name })};`,
    )
    code = code.slice(0, start) + bindings.join("\n") + code.slice(end)
  }
  const file = resolve(dir, `${section}.mjs`)
  writeFileSync(file, code)
  const { studies, plates } = await import(file)
  return Object.entries(studies ?? plates).filter(([, film]) => film.orbit)
}

export function checkout(ref, dir) {
  const sha = execFileSync(
    "git",
    ["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"],
    { encoding: "utf8" },
  ).trim()
  mkdirSync(dir)
  const input = execFileSync("git", ["archive", sha, "src"], { maxBuffer: 16 * 1024 ** 2 })
  execFileSync("tar", ["-x", "-C", dir], { input })
  return dir
}

export async function build(scene, dir) {
  const input = resolve(dir, "entry.mjs")
  writeFileSync(input, scene)
  const bundle = await rolldown({
    input,
    platform: "node",
    external: /^react(-dom)?(\/|$)/,
    tsconfig: false,
    moduleTypes: { ".css": "empty" },
    resolve: {
      alias: {
        "@understudy-build/figure/react": resolve(dir, "src/adapters/react.ts"),
        "@understudy-build/figure/space": resolve(dir, "src/space.ts"),
        "@understudy-build/figure": resolve(dir, "src/index.ts"),
      },
    },
  })
  const file = resolve(dir, "draw.mjs")
  try {
    await bundle.write({ file })
  } finally {
    await bundle.close()
  }
  return file
}

export async function scenes(dir) {
  const entries = new Map()
  const helpers = JSON.stringify(resolve("scripts/frames/scenes.tsx"))
  const films = [...(await catalog(dir, "studies")), ...(await catalog(dir, "data"))]
  for (const [key, { Scene, size, title }] of films) {
    entries.set(
      key,
      `
      import { ${Scene.name} as Scene } from ${JSON.stringify(Scene.source)}
      import { study } from ${helpers}
      export const draw = study({ Scene, ...${JSON.stringify({ size, title })} })
    `,
    )
  }
  for (const [shape, widths] of Object.entries({ boxes: [8, 16], pins: [3, 6] })) {
    for (const width of widths) {
      for (const mode of ["edges", "shade", "dots"]) {
        entries.set(
          `${width ** 2} ${shape} ${mode}`,
          `
          import { grid } from ${helpers}
          export const draw = grid(${JSON.stringify({ shape, width, mode })})
        `,
        )
      }
    }
  }
  return entries
}
