import { parentPort, workerData } from "node:worker_threads"

const { scenes } = await import(workerData)
const timeline = [0, 0.37, 0.71]

parentPort.on("message", ({ name, cycles }) => {
  const draw = scenes.get(name)
  const start = performance.now()
  for (let i = 0; i < cycles; i++) {
    for (const progress of timeline) draw(progress)
  }
  parentPort.postMessage((performance.now() - start) / (cycles * timeline.length), [])
})
