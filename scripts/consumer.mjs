import { execFileSync } from "node:child_process"
import {
  cpSync,
  realpathSync,
  symlinkSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"

import { build } from "vite"

import manifest from "../package.json" with { type: "json" }
import { frameworks } from "./frameworks.ts"

const cwd = mkdtempSync(join(tmpdir(), "figure-consumer-"))
try {
  const pkg = join(cwd, "node_modules/@understudy-build/figure")
  mkdirSync(pkg, { recursive: true })
  const archive = join(cwd, "figure.tgz")
  execFileSync("pnpm", ["pack", "--out", archive], { stdio: "pipe" })
  execFileSync("tar", ["-xzf", archive, "-C", pkg, "--strip-components=1"])
  cpSync("tests/consumer", cwd, { recursive: true })
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ type: "module" }))
  const run = (cmd, args) => execFileSync(cmd, args, { cwd, stdio: "inherit" })
  run("tsrs", ["-p", "."])
  run("tsrs", [
    "--ignoreConfig",
    "--strict",
    "--noEmit",
    "--module",
    "nodenext",
    "--target",
    "es2024",
    "browser.ts",
  ])
  run(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import * as fig from "@understudy-build/figure"
    const drawing=fig.drawing({ label:"Node", viewBox:[0,0,100,100] }, [fig.point([10,10])])
    if (!fig.toSvg(drawing).includes('<circle')) throw Error("No circle in the packed drawing")
  `,
  ])
  // Run the core checks before exposing any framework to this consumer.
  for (const name of [...Object.keys(manifest.peerDependencies), "@types/react"]) {
    const target = join(cwd, "node_modules", name)
    mkdirSync(dirname(target), { recursive: true })
    symlinkSync(realpathSync(join("node_modules", name)), target, "dir")
  }
  run("tsrs", [
    "--ignoreConfig",
    "--strict",
    "--noEmit",
    "--module",
    "nodenext",
    "--target",
    "es2024",
    "frameworks.ts",
  ])
  cpSync("examples", join(cwd, "examples"), { recursive: true })
  await build({
    root: cwd,
    configFile: false,
    plugins: frameworks(),
    logLevel: "error",
    build: {
      write: false,
      lib: {
        entry: ["React.tsx", "Signal.solid.tsx", "Signal.vue", "Signal.svelte"].map((file) =>
          join(cwd, "examples", file),
        ),
        formats: ["es"],
      },
    },
  })
  console.log("Packed core, DOM types and four framework examples passed.")
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
