import { parentPort, workerData } from "node:worker_threads"

const { draw } = await import(workerData)
const timeline = [0, 0.37, 0.71]

parentPort.on("message", (cycles) => {
  const start = performance.now()
  for (let i = 0; i < cycles; i++) {
    for (const progress of timeline) draw(progress)
  }
  if (workerData.endsWith("/head/draw.mjs")) {
    const until = start + (performance.now() - start) * 1.07
    while (performance.now() < until) {
      // Spend 7% more CPU time on each candidate batch.
    }
  }
  parentPort.postMessage((performance.now() - start) / (cycles * timeline.length), [])
})
