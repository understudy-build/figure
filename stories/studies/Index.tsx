import * as Fig from "@understudy-build/figure/react"

import { studies, experiments } from "./catalog"

// oxlint-disable-next-line import/no-unassigned-import -- Scoped to the index sheet.
import "./index.css"

const catalog = { ...studies, ...experiments }
const still = { azimuth: 0, elevation: 0 }

/** Every study on one sheet, each held at the moment that shows it best. */
export function Index() {
  return (
    <article className="sheet">
      <header>
        <h1>Studies</h1>
        <small>{Object.keys(catalog).length} sheets</small>
      </header>
      <ul>
        {Object.entries(catalog).map(([key, study]) => {
          const { number, title } = study
          return (
            <li key={key}>
              <a
                href={`./?path=/story/studies--${key.replaceAll(/(?!^)[A-Z]/g, "-$&").toLowerCase()}`}
                target="_top"
              >
                {"View" in study ? (
                  <study.View poster />
                ) : (
                  <figure>
                    <Fig.Figure
                      viewBox={[0, 0, ...study.size]}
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
