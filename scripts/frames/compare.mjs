/* oxlint-disable no-await-in-loop -- Running batches concurrently would make them compete for CPU. */
import { once } from "node:events"
import { appendFileSync, mkdtempSync, rmSync } from "node:fs"
import { Worker } from "node:worker_threads"

import { build } from "./build.mjs"
import { limit, median, trials, verdict } from "./timing.ts"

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

async function batch(worker, options) {
  worker.postMessage(options, [])
  const [time] = await once(worker, "message")
  return time
}

async function sample(name, { base, head }) {
  const options = { name, cycles: 1 }
  for (let i = 0; i < 4; i++) {
    const ms = await batch(base, options)
    await batch(head, options)
    // Aim for 21 ms across the three frames, even on the smallest grids.
    options.cycles = Math.max(1, Math.ceil(7 / ms))
  }
  const ratios = []
  for (let i = 0; i < 9; i++) {
    const [first, second] = i % 2 ? [head, base] : [base, head]
    const a = await batch(first, options)
    const b = await batch(second, options)
    ratios.push(i % 2 ? a / b : b / a)
  }
  return median(ratios)
}

async function compare(files, names) {
  const results = new Map(names.map((name) => [name, []]))
  for (let trial = 0; trial < trials; trial++) {
    const [base, head] = files.map(
      (workerData) => new Worker(new URL("./worker.mjs", import.meta.url), { workerData }),
    )
    try {
      for (const name of names) {
        const ratio = await sample(name, { base, head })
        results.get(name).push(ratio)
        console.log(name, trial + 1, ratio.toFixed(4))
      }
    } finally {
      await Promise.all([base.terminate(), head.terminate()])
    }
  }
  const lines = [
    "### Drawing time",
    "",
    `A scene fails above ${limit}× base time in at least two of three trials.`,
    "",
    "| Scene | Head / base | Change | Result |",
    "|---|---:|---:|---|",
  ]
  for (const [name, measurements] of results) {
    const { ratio, slower } = verdict(measurements)
    if (slower) process.exitCode = 1
    lines.push(
      `| ${name} | ${ratio.toFixed(4)} | ${((ratio - 1) * 100).toFixed(1)}% | ${slower ? "Slower" : "Pass"} |`,
    )
  }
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
  const files = [await build(base, dir + "/base"), await build(head, dir + "/head")]
  const { scenes } = await import(files[1])
  const scheduled = shards.flat()
  for (const name of scenes.keys()) {
    if (scheduled.filter((scene) => scene === name).length !== 1)
      throw new Error(`Assign ${name} to exactly one shard`)
  }
  for (const names of selected) await compare(files, names)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
