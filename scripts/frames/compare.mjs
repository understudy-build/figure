/* oxlint-disable no-await-in-loop -- Running batches concurrently would make them compete for CPU. */
import { once } from "node:events"
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { Worker } from "node:worker_threads"

import { build, checkout, scenes } from "./build.mjs"
import { aggregate, limit, representative, shardLimit, trials, verdict } from "./timing.ts"

const shards = [
  [
    "TurbofanCutaway",
    "RadialEngine",
    "ChipPackage",
    "GenevaDrive",
    "36 pins edges",
    "64 boxes shade",
    "9 pins edges",
  ],
  [
    "HopfFibration",
    "HydraulicManifold",
    "MarineChronometer",
    "UniversalJoint",
    "36 pins shade",
    "64 boxes edges",
    "9 pins dots",
  ],
  [
    "BallValve",
    "EpicyclicGears",
    "256 boxes shade",
    "DipoleField",
    "Convolution",
    "36 pins dots",
    "9 pins shade",
  ],
  [
    "FourHands",
    "256 boxes dots",
    "64 boxes dots",
    "ShadowStudy",
    "CameraStage",
    "BezelMacro",
    "256 boxes edges",
  ],
]

async function batch(worker, cycles) {
  worker.postMessage(cycles, [])
  const [time] = await once(worker, "message")
  return time
}

function start(file) {
  return new Worker(new URL("./worker.mjs", import.meta.url), { workerData: file })
}

async function sample(files) {
  const head = start(files.head)
  let base
  try {
    // Load and draw the full timeline on head before treating any base failure as a new scene.
    await batch(head, 1)
    if (!files.base) return null
    base = start(files.base)
    let ms
    try {
      ms = await batch(base, 1)
    } catch (error) {
      console.log("Base could not draw:", error)
      return null
    }
    let cycles = Math.max(1, Math.ceil(7 / ms))
    for (let i = 1; i < 4; i++) {
      ms = await batch(base, cycles)
      await batch(head, cycles)
      cycles = Math.max(1, Math.ceil(7 / ms))
    }
    const pairs = []
    for (let i = 0; i < 9; i++) {
      const [first, second] = i % 2 ? [head, base] : [base, head]
      const a = await batch(first, cycles)
      const b = await batch(second, cycles)
      pairs.push(i % 2 ? { head: a, base: b } : { base: a, head: b })
    }
    return representative(pairs)
  } finally {
    await Promise.all([base?.terminate(), head.terminate()])
  }
}

async function measure(scene, dirs) {
  const head = await build(scene, dirs.head)
  let base
  try {
    base = await build(scene, dirs.base)
  } catch (error) {
    console.log("Base could not build:", error)
  }
  const results = []
  for (let i = 0; i < trials; i++) {
    const pair = await sample({ base, head })
    if (pair === null) return null
    results.push(pair)
  }
  console.log("Trials", results)
  return verdict(results)
}

async function compare(names, { entries, dirs }) {
  const rows = []
  const lines = [
    "### Drawing time",
    "",
    `A scene fails above ${limit}× base time in at least two of three trials.`,
    "",
    `The shard fails above ${shardLimit}× geometric mean time across at least three comparable scenes.`,
    "",
    "| Scene | Candidate / base | Change | Result |",
    "|---|---:|---:|---|",
  ]
  function summarize(name, { ratio, slower }) {
    if (slower) process.exitCode = 1
    lines.push(
      `| ${name} | ${ratio.toFixed(4)} | ${((ratio - 1) * 100).toFixed(1)}% | ${slower ? "Slower" : "Pass"} |`,
    )
  }
  for (const name of names) {
    console.log(name)
    const label = name.replaceAll(/[^a-zA-Z0-9 -]/gu, (char) => `&#${char.codePointAt(0)};`)
    try {
      const result = await measure(entries.get(name), dirs)
      if (!result) {
        rows.push({ name, status: "New" })
        lines.push(`| ${label} | | | New (not compared) |`)
        continue
      }
      rows.push({ name, status: "Compared", base: result.base, head: result.head })
      summarize(label, result)
    } catch (error) {
      console.error(error)
      process.exitCode = 1
      rows.push({ name, status: "Error" })
      lines.push(`| ${label} | | | Error |`)
    }
  }
  const mean = aggregate(
    rows.filter((row) => row.status === "Compared").map((row) => row.head / row.base),
  )
  if (mean) summarize("Geometric mean", mean)
  else lines.push("| Geometric mean | | | Fewer than three comparisons |")
  if (process.env.FRAME_RESULTS) writeFileSync(process.env.FRAME_RESULTS, JSON.stringify(rows))
  const report = lines.join("\n") + "\n"
  console.log(report)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report)
}

const [base, head, shard] = process.argv.slice(2)
const selected = shards.filter((_, i) => shard === undefined || shard === String(i + 1))
if (!base || !head || !selected.length)
  throw new Error(`Usage: pnpm frames <base> <head> [1-${shards.length}]`)
process.env.NODE_ENV = "production"
const dir = mkdtempSync("node_modules/.frames-")
try {
  const dirs = { base: checkout(base, dir + "/base"), head: checkout(head, dir + "/head") }
  const entries = await scenes(dir)
  for (const name of entries.keys()) {
    if (!shards.flat().includes(name))
      shards.reduce((a, b) => (a.length <= b.length ? a : b)).push(name)
  }
  for (const names of selected)
    await compare(
      names.filter((name) => entries.has(name)),
      { entries, dirs },
    )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
