import * as Fig from "@understudy-build/figure/react"

import { still, type Film } from "../animation/sheet"
import type { Experiment } from "./experiment"

// oxlint-disable-next-line import/no-unassigned-import -- Scoped to the index sheet.
import "./index.css"

/** Every sheet of a section on one page, each film held at the moment that shows it best. */
export function Index({
  title: section,
  catalog,
}: {
  /** The Storybook section the sheets are filed under. */
  title: string
  catalog: Record<string, (Film & { poster: number }) | Experiment>
}) {
  return (
    <article className="sheet">
      <header>
        <h1>{section}</h1>
        <small>{Object.keys(catalog).length} sheets</small>
      </header>
      <ul>
        {Object.entries(catalog).map(([key, study]) => {
          const { number, title } = study
          return (
            <li key={key}>
              <a
                href={`./?path=/story/${section.toLowerCase()}--${key.replaceAll(/(?!^)[A-Z]/g, "-$&").toLowerCase()}`}
                target="_top"
              >
                {"View" in study ? (
                  <study.View poster />
                ) : (
                  <figure>
                    <Fig.Figure
                      viewBox={[0, 0, ...(study.size ?? [800, 440])]}
                      label={`${title}, still`}
                      attrs={{ style: "background:transparent" }}
                      theme={{ accent: "var(--accent)" }}
                    >
                      <study.Scene progress={study.poster} turn={still} />
                    </Fig.Figure>
                  </figure>
                )}
                <span>{number}</span> {title}
              </a>
            </li>
          )
        })}
      </ul>
    </article>
  )
}
