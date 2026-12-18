import { parentPort, workerData } from "node:worker_threads"

const { draw } = await import(workerData)
const timeline = [0, 0.37, 0.71]

parentPort.on("message", (cycles) => {
  const start = performance.now()
  for (let i = 0; i < cycles; i++) {
    for (const progress of timeline) draw(progress)
  }
  parentPort.postMessage((performance.now() - start) / (cycles * timeline.length), [])
})
