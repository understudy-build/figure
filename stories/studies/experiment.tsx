import * as Fig from "@understudy-build/figure/react"
import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type PointerEvent,
  type ReactNode,
} from "react"

import { scene } from "../animation/player"

// oxlint-disable-next-line import/no-unassigned-import -- Scoped to interactive studies.
import "./experiment.css"

export type Experiment = {
  title: string
  number: string
  caption: string
  View: ComponentType<{ poster: boolean }>
}

export function experiment({ title, number, caption, View }: Experiment) {
  return scene(() => (
    <article>
      <header>
        <h1>{title}</h1>
        <small>Interactive / {number}</small>
      </header>
      <View poster={false} />
      <footer>
        <span>fig. {number}</span>
        <p>{caption}</p>
      </footer>
    </article>
  ))
}

export function useWidth() {
  const ref = useRef<HTMLElement>(null)
  const [width, set] = useState(720)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) set(entry.contentRect.width)
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, narrow: width < 540 }
}

// The range input provides the same adjustment by keyboard.
export function scrub(change: (fraction: number) => void, { disabled }: { disabled: boolean }) {
  if (disabled) return {}
  function move(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    change((event.clientX - left) / width)
  }
  return {
    className: "scrub",
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button || !event.isPrimary) return
      event.currentTarget.setPointerCapture(event.pointerId)
      move(event)
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event)
    },
  }
}

export function Caption({
  at,
  fill,
  size,
  weight = 450,
  anchor = "middle",
  children,
}: {
  at: Fig.Point
  fill: string
  size: number
  weight?: number
  anchor?: "middle" | "start" | "end"
  children: ReactNode
}) {
  return (
    <Fig.Text
      at={at}
      fill={fill}
      attrs={{ "font-size": size, "font-weight": weight, "text-anchor": anchor }}
    >
      {children}
    </Fig.Text>
  )
}
