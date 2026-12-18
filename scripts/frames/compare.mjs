/* oxlint-disable no-await-in-loop -- Running batches concurrently would make them compete for CPU. */
import { once } from "node:events"
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { Worker } from "node:worker_threads"

import { build, checkout, scenes } from "./build.mjs"
import { aggregate, balance, limit, representative, shardLimit, trials, verdict } from "./timing.ts"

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

async function sample(files, order) {
  const workers = {}
  try {
    let cycles = 1
    for (const side of order) {
      if (!files[side]) return null
      const worker = start(files[side])
      workers[side] = worker
      try {
        const ms = await batch(worker, 1)
        cycles = Math.max(1, Math.ceil(7 / ms))
      } catch (error) {
        if (side === "head") throw error
        console.log("Base could not draw:", error)
        return null
      }
    }

    const [first, second] = order
    for (let i = 1; i < 4; i++) {
      const ms = await batch(workers[second], cycles)
      await batch(workers[first], cycles)
      cycles = Math.max(1, Math.ceil(7 / ms))
    }
    const pairs = []
    for (let i = 0; i < 9; i++) {
      const [a, b] = i % 2 ? order : [second, first]
      pairs.push({ [a]: await batch(workers[a], cycles), [b]: await batch(workers[b], cycles) })
    }
    return representative(pairs)
  } finally {
    await Promise.all(Object.values(workers).map((worker) => worker.terminate()))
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
  const files = { base, head }
  for (let i = 0; i < trials; i++) {
    // Draw the candidate before skipping a scene the base cannot build or run.
    const forward = await sample(files, ["head", "base"])
    if (!forward) return null
    const reverse = await sample(files, ["base", "head"])
    if (!reverse) return null
    results.push(balance(forward, reverse))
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
    `The group fails above ${shardLimit}× geometric mean time across at least three comparable scenes.`,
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
      rows.push({
        name,
        status: result.slower ? "Slower" : "Pass",
        base: result.base,
        head: result.head,
      })
      summarize(label, result)
    } catch (error) {
      console.error(error)
      process.exitCode = 1
      rows.push({ name, status: "Error" })
      lines.push(`| ${label} | | | Error |`)
    }
  }
  const ratios = rows.filter((row) => row.base).map((row) => row.head / row.base)
  const mean = aggregate(ratios)
  if (mean) summarize("Geometric mean", mean)
  else lines.push("| Geometric mean | | | Fewer than three comparisons |")
  // The comment job formats this file and decides nothing, so the limits live in one place.
  if (process.env.FRAME_RESULTS)
    writeFileSync(
      process.env.FRAME_RESULTS,
      JSON.stringify({
        limit,
        groupLimit: shardLimit,
        scenes: rows,
        mean: {
          count: ratios.length,
          ...(mean && { ratio: mean.ratio }),
          status: !mean ? "Too few comparisons" : mean.slower ? "Slower" : "Pass",
        },
      }),
    )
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
