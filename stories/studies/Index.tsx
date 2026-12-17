import * as Fig from "@understudy-build/figure/react"

import { studies } from "./catalog"

// oxlint-disable-next-line import/no-unassigned-import -- Scoped to the index sheet.
import "./index.css"

const still = { azimuth: 0, elevation: 0 }

/** Every study on one sheet, each held at the moment that shows it best. */
export function Index() {
  return (
    <article className="sheet">
      <header>
        <h1>Studies</h1>
        <small>{Object.keys(studies).length} sheets</small>
      </header>
      <ul>
        {Object.entries(studies).map(([key, { number, title, poster, Scene, size }]) => (
          <li key={key}>
            <a
              href={`./?path=/story/studies--${key.replaceAll(/(?!^)[A-Z]/g, "-$&").toLowerCase()}`}
              target="_top"
            >
              <figure>
                <Fig.Figure
                  viewBox={[0, 0, ...size]}
                  label={`${title}, still`}
                  attrs={{ style: "background:transparent" }}
                  theme={{ accent: "var(--accent)" }}
                >
                  <Scene progress={poster} turn={still} />
                </Fig.Figure>
              </figure>
              <span>{number}</span> {title}
            </a>
          </li>
        ))}
      </ul>
    </article>
  )
}
