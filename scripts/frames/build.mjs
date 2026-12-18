import { execFileSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { resolve } from "node:path"

import { rolldown } from "rolldown"

export async function build(ref, dir) {
  const sha = execFileSync(
    "git",
    ["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"],
    { encoding: "utf8" },
  ).trim()
  mkdirSync(dir)
  const input = execFileSync("git", ["archive", sha, "src"], { maxBuffer: 16 * 1024 ** 2 })
  execFileSync("tar", ["-x", "-C", dir], { input })
  const bundle = await rolldown({
    input: "scripts/frames/scenes.tsx",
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
