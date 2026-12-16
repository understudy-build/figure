import type { StoryObj } from "@storybook/html-vite"
import * as Fig from "@understudy-build/figure/react"
import { animate } from "motion"
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react"
import { createRoot } from "react-dom/client"
import * as story from "storybook/preview-api"

// oxlint-disable-next-line import/no-unassigned-import -- Scoped to the animation plates.
import "./player.css"

type Film = {
  title: string
  number: string
  caption: string
  seconds: number
  chapters: readonly [name: string, start: number][]
  Scene: ComponentType<{ progress: number }>
}

function usePlayback(seconds: number) {
  const [preference] = useState(() => matchMedia("(prefers-reduced-motion: reduce)"))
  const [progress, setProgress] = useState(preference.matches ? 1 : 0)
  const [from, playFrom] = useState<number | null>(preference.matches ? null : 0)
  const loop = useRef<HTMLInputElement>(null)
  const playing = from !== null

  useEffect(() => {
    function changed() {
      if (preference.matches) playFrom(null)
    }
    preference.addEventListener("change", changed)
    return () => preference.removeEventListener("change", changed)
  }, [preference])

  useLayoutEffect(() => {
    if (from === null) return
    let active = true
    // Animate the drawing's input. Every frame is reproducible with the slider.
    function run(position: number): ReturnType<typeof animate> {
      return animate(position, 1, {
        duration: seconds * (1 - position),
        ease: "linear",
        onUpdate: (value) => {
          if (active) setProgress(value)
        },
        onComplete: () => {
          if (loop.current?.checked) playback = run(0)
          else playFrom(null)
        },
      })
    }
    let playback = run(from)
    return () => {
      // Ignore the outgoing animation's final update after a seek.
      active = false
      playback.stop()
    }
  }, [from, seconds])

  function seek(value: number) {
    playFrom(null)
    setProgress(value)
  }
  function toggle() {
    if (playing) {
      playFrom(null)
      return
    }
    const position = progress === 1 ? 0 : progress
    setProgress(position)
    playFrom(position)
  }
  return { progress, playing, toggle, seek, loop }
}

function Player({ title, number, caption, seconds, chapters, Scene }: Film) {
  const { progress, playing, toggle, seek, loop } = usePlayback(seconds)
  const action = playing ? "Pause" : progress === 1 ? "Replay" : "Play"
  const current = chapters.findLastIndex(([, start]) => progress >= start)
  return (
    <article className="film">
      <header>
        <h1>{title}</h1>
        <small>Motion / {number}</small>
      </header>
      <figure>
        <Fig.Figure
          viewBox={[0, 0, 800, 440]}
          label={title}
          attrs={{ style: "background:transparent" }}
          theme={{ accent: "var(--accent)" }}
        >
          <Fig.Path
            d="M17 22h10m-5 -5v10M773 22h10m-5 -5v10M17 418h10m-5 -5v10M773 418h10m-5 -5v10"
            opacity={0.45}
          />
          <Scene progress={progress} />
        </Fig.Figure>
        <div className="transport">
          <button type="button" className="play" onClick={toggle}>
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
              {playing ? <path d="M3 2h3v12H3zm7 0h3v12h-3z" /> : <path d="M3 1l11 7-11 7z" />}
            </svg>
            {action}
          </button>
          <input
            aria-label="Timeline"
            type="range"
            min="0"
            max="1"
            step="0.001"
            value={progress}
            aria-valuetext={`${(progress * seconds).toFixed(2)} seconds`}
            onChange={(event) => seek(event.currentTarget.valueAsNumber)}
            style={{ backgroundSize: `${progress * 100}% 2px, 100% 2px, 100% 4px` }}
          />
          <span className="time">
            {(progress * seconds).toFixed(2)}
            <span> / {seconds}s</span>
          </span>
          <label>
            <input ref={loop} type="checkbox" />
            Loop
          </label>
        </div>
      </figure>
      <div role="group" aria-label="Chapters" className="chapters">
        {chapters.map(([name, time], i) => (
          <button
            type="button"
            key={name}
            onClick={() => seek(time)}
            aria-current={current === i ? "step" : undefined}
          >
            <span>0{i + 1}</span> {name}
          </button>
        ))}
      </div>
      <footer>
        <span>fig. {number}</span>
        <p>{caption}</p>
      </footer>
    </article>
  )
}

export function film(options: Film): StoryObj {
  return scene(() => <Player {...options} />)
}

export function scene(View: ComponentType): StoryObj {
  return {
    render: () => {
      const [globals] = story.useGlobals()
      const main = story.useMemo(() => document.createElement("main"), [])
      main.dataset["material"] = globals["material"]
      story.useEffect(() => {
        const root = createRoot(main)
        root.render(<View />)
        return () => root.unmount()
      }, [main, View])
      return main
    },
  }
}
