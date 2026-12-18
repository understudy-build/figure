/* oxlint-disable no-await-in-loop -- Frames are drawn and encoded in order. */
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, extname, resolve } from "node:path"
import { pipeline } from "node:stream/promises"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

import { chromium } from "@playwright/test"
import { rolldown } from "rolldown"

const usage = `Usage: pnpm film <Key> [options]

Draw a film from a catalog to a video, frame by frame, or to stills.

  <Key>                 A key of stories/studies/catalog.ts or stories/data/catalog.ts
  --out <path>          .mp4 or .gif, or a folder for stills (default films/<Key>.mp4)
  --at <a,b,...>        Draw stills at these moments, from 0 to 1, in place of a film
  --fps <n>             Frames per second (default 30)
  --scale <n>           Pixels per drawing unit (default 2)
  --material <name>     paper or ink (default paper)
  --seconds <n>         Play the film over this long in place of its own length
  --hold <n>            Seconds to stay on the last frame (default 1.5, or 0 for a loop)
  --azimuth <radians>   Turn the camera of a solid drawing
  --elevation <radians>  Use --elevation=-0.2 for negative angles
  --file <path>         Draw a scene that is in no catalog yet, with --name and --size
  --name <export>
  --size <WxH>          (default 960x540)
`

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    at: { type: "string" },
    fps: { type: "string", default: "30" },
    scale: { type: "string", default: "2" },
    material: { type: "string", default: "paper" },
    seconds: { type: "string" },
    hold: { type: "string" },
    azimuth: { type: "string", default: "0" },
    elevation: { type: "string", default: "0" },
    file: { type: "string" },
    name: { type: "string" },
    size: { type: "string", default: "960x540" },
    help: { type: "boolean", default: false },
  },
})
const key = options.file ? options.name : positionals[0]
if (options.help || !key) {
  console.log(usage)
  process.exit(options.help ? 0 : 1)
}
const number = (name) => {
  const value = Number(options[name])
  if (!options[name]?.trim() || !Number.isFinite(value))
    throw new RangeError(`--${name} takes a number`)
  return value
}

if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) throw new Error("Expected a film key or scene name")
if (!["paper", "ink"].includes(options.material)) throw new Error("--material takes paper or ink")
const moments = options.at?.split(",").map((token) => {
  const moment = Number(token)
  if (!token.trim() || !(moment >= 0 && moment <= 1))
    throw new RangeError("--at takes moments from 0 to 1")
  return moment
})
const scale = number("scale")
const fps = number("fps")
if (scale <= 0 || fps <= 0) throw new RangeError("--scale and --fps must be positive")
if (!/^[1-9]\d*x[1-9]\d*$/.test(options.size)) throw new RangeError("--size takes WIDTHxHEIGHT")
const turn = { azimuth: number("azimuth"), elevation: number("elevation") }
const path = (file) => JSON.stringify(resolve(file))

// One folder per run, so several films can be drawn at once.
const work = resolve("node_modules/.film", String(process.pid))
mkdirSync(work, { recursive: true })

/** Bundle the catalogs for Node, so a frame is drawn by the same components the player mounts. */
async function load() {
  const films = options.file
    ? `import { ${key} as Scene } from ${path(options.file)}
       const [width, height] = ${JSON.stringify(options.size.split("x").map(Number))}
       const films = { ${key}: { Scene, size: [width, height], title: ${JSON.stringify(key)}, orbit: true, seconds: 10 } }`
    : `import { studies } from ${path("stories/studies/catalog.ts")}
       import { plates } from ${path("stories/data/catalog.ts")}
       const films = { ...studies, ...plates }`
  const input = resolve(work, "entry.mjs")
  writeFileSync(
    input,
    `import { createElement } from "react"
     import { renderToStaticMarkup } from "react-dom/server"
     import { Sheet } from ${path("stories/animation/sheet.tsx")}
     ${films}
     export const film = films[${JSON.stringify(key)}]
     export const keys = Object.keys(films)
     export const draw = (progress, turn) =>
       renderToStaticMarkup(createElement(Sheet, { film, progress, turn }))`,
  )
  const bundle = await rolldown({
    input,
    platform: "node",
    external: /^react(-dom)?(\/|$)/,
    tsconfig: false,
    moduleTypes: { ".css": "empty" },
    resolve: {
      alias: {
        "@understudy-build/figure/react": resolve("src/adapters/react.ts"),
        "@understudy-build/figure/space": resolve("src/space.ts"),
        "@understudy-build/figure/themes": resolve("src/themes.ts"),
        "@understudy-build/figure": resolve("src/index.ts"),
      },
    },
  })
  const file = resolve(work, "draw.mjs")
  try {
    await bundle.write({ file })
  } finally {
    await bundle.close()
  }
  return import(pathToFileURL(file).href)
}

const { film, keys, draw } = await load().finally(() =>
  rmSync(work, { recursive: true, force: true }),
)
if (!film) throw new Error(`No film named ${key}. Try one of: ${keys.join(", ")}`)
const [width, height] = film.size ?? [800, 440]
const css = ["stories/plate.css", "stories/animation/player.css", "stories/data/data.css"]
  .map((file) => readFileSync(file, "utf8"))
  .join("\n")

const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
  })
  const problems = []
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text())
  })
  await page.setContent(
    `<!doctype html><meta charset="utf-8"><style>${css}
      main { padding: 0; min-height: 0 }
      article { max-width: none; margin: 0 }
      figure { border: none; width: ${width}px }
    </style><main data-material="${options.material}"><article class="film"><figure id="sheet"></figure></article></main>`,
  )
  const clip = { x: 0, y: 0, width, height }
  const shoot = async (progress) => {
    const started = performance.now()
    const svg = draw(progress, turn)
    if (/\b(?:NaN|Infinity|undefined)\b/.test(svg))
      throw new Error(`Invalid SVG for ${key} at ${progress}`)
    const took = performance.now() - started
    await page.evaluate((markup) => {
      document.querySelector("#sheet").innerHTML = markup
    }, svg)
    return { png: await page.screenshot({ clip, type: "png" }), took, bytes: svg.length }
  }

  if (moments) {
    const out = resolve(options.out ?? `films/${key}`)
    mkdirSync(out, { recursive: true })
    for (const moment of moments) {
      const { png, took, bytes } = await shoot(moment)
      const stamp = moment.toFixed(3)
      const file = resolve(
        out,
        `${key}-${options.material}-${Number(stamp) === moment ? stamp : moment}.png`,
      )
      writeFileSync(file, png)
      console.log(`${file}  drawn in ${took.toFixed(1)} ms, ${(bytes / 1024).toFixed(0)} kB of SVG`)
    }
  } else {
    const out = resolve(options.out ?? `films/${key}.mp4`)
    mkdirSync(dirname(out), { recursive: true })
    const seconds = options.seconds !== undefined ? number("seconds") : film.seconds
    const hold = options.hold !== undefined ? number("hold") : film.cycle ? 0 : 1.5
    const count = Math.round(seconds * fps)
    if (
      !Number.isSafeInteger(count) ||
      count < 1 ||
      hold < 0 ||
      !Number.isSafeInteger(Math.round(hold * fps))
    )
      throw new RangeError("A film needs at least one frame and a nonnegative hold")
    if (![".mp4", ".gif"].includes(extname(out))) throw new Error("--out takes an MP4 or GIF path")
    const encode =
      extname(out) === ".gif"
        ? [
            "-vf",
            "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5",
          ]
        : [
            "-vf",
            "pad=ceil(iw/2)*2:ceil(ih/2)*2",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "16",
            "-movflags",
            "+faststart",
          ]
    const ffmpeg = spawn(
      "ffmpeg",
      ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-", ...encode]
        .concat(extname(out) === ".gif" ? [] : ["-r", String(fps)])
        .concat(out),
      { stdio: ["pipe", "inherit", "inherit"] },
    )
    let slowest = 0
    // A loop leaves out its last frame, which is its first.
    const last = film.cycle ? count : count + 1
    async function* frames() {
      for (let i = 0; i < last; i++) {
        const { png, took } = await shoot(i / count)
        slowest = Math.max(slowest, took)
        const repeats = i === last - 1 ? 1 + Math.round(hold * fps) : 1
        for (let n = 0; n < repeats; n++) yield png
        if (i % fps === 0) process.stdout.write(`\r${key}  ${i}/${last} frames`)
      }
    }
    const [[code]] = await Promise.all([once(ffmpeg, "close"), pipeline(frames(), ffmpeg.stdin)])
    if (code !== 0) throw new Error(`ffmpeg exited with ${code}`)
    console.log(`\r${out}  ${last} frames at ${fps} fps, slowest drawn in ${slowest.toFixed(1)} ms`)
  }
  if (problems.length) {
    console.error(problems.join("\n"))
    process.exitCode = 1
  }
} finally {
  await browser.close()
}
