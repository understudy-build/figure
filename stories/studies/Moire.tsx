import * as Fig from "@understudy-build/figure/react"
import { useId, useState } from "react"

import { line } from "../animation/drawing"
import { Caption, scrub } from "./experiment"
import { clamp, degrees, each } from "./parts"

const low = 72,
  high = 75,
  bands = high - low,
  gain = high / bands,
  pitch = 360 / high
const ray = (radius: number, angle: number) => Fig.polar([0, 0], { radius, angle: angle * degrees })

// A groove occupies half the pitch. Both sheets twist by 62° from hub to rim.
const edge = (offset: number) =>
  each(46).map((i) => ray(50 + (124 * i) / 45, 62 * (i / 45 - 1) + offset))
function grating(count: number) {
  const d = line([...edge(-90 / count), ...edge(90 / count).toReversed()]) + "Z"
  return (
    <g fill="#0b2322" stroke="none">
      {each(count).map((i) => (
        <Fig.Path key={i} d={d} attrs={{ transform: "rotate(" + (360 * i) / count + ")" }} />
      ))}
    </g>
  )
}
const fixed = grating(low),
  moving = grating(high)

function Dial({ angle }: { angle: number | null }) {
  const foil = useId(),
    cap = useId()

  const solo = angle === null
  const { unit, count, label } = solo
    ? { unit: "GROOVES", count: low, label: `Single sheet with ${low} spiral grooves` }
    : {
        unit: "BANDS",
        count: bands,
        label: `Rotating the upper sheet ${angle} degrees turns the interference bands ${(angle * gain).toFixed(2)} degrees.`,
      }
  return (
    <Fig.Figure viewBox={[0, 0, 450, 450]} label={label}>
      <defs>
        <linearGradient id={foil} x2="1" y2=".75">
          <stop stopColor="#b5ecdb" />
          <stop offset=".48" stopColor="#fbe4ab" />
          <stop offset="1" stopColor="#a8e1cd" />
        </linearGradient>
        <radialGradient id={cap}>
          <stop stopColor="#173632" />
          <stop offset=".83" stopColor="#102322" />
          <stop offset="1" stopColor="#081a1a" />
        </radialGradient>
      </defs>
      <g transform="translate(225 225)">
        <Fig.Scale
          kind="radial"
          center={[0, 0]}
          radius={186}
          steps={180}
          majorLength={11}
          minorLength={5}
          stroke="#adcfc4"
        />
        {each(12).map((i) => (
          <Caption key={i} at={ray(210, i * 30 - 90)} size={11} fill="#bccec2">
            {i * 30}
          </Caption>
        ))}
        <circle r={180} fill="#071919" stroke="#70948a" />
        <circle r={174} fill={"url(#" + foil + ")"} stroke="none" />
        <g transform="rotate(-90)">{fixed}</g>
        {!solo && <g transform={"rotate(" + (angle - 90) + ")"}>{moving}</g>}
        <circle r={50} fill={"url(#" + cap + ")"} stroke="#aabdb2" strokeWidth=".8" />
        <circle r={45} fill="none" stroke="#618078" strokeWidth=".6" />
        <Caption at={[0, -13]} size={11} fill="#bbd8c6">
          {unit}
        </Caption>
        <Caption at={[0, 12]} size={24} fill="#ffe0a6">
          {count}
        </Caption>
        {!solo &&
          each(bands).map((i) => (
            <g key={i} transform={"rotate(" + (angle * gain - 90 + (360 * i) / bands) + ")"}>
              <path d="M173 0L188 -6V6Z" fill="#ffc47d" stroke="#0e2021" strokeWidth="1.5" />
              <path d="M188 0H199" stroke="#ffc47d" strokeWidth="2" />
            </g>
          ))}
      </g>
    </Fig.Figure>
  )
}

function Readings({ angle }: { angle: number | null }) {
  const { title, value, lines, hint, pattern } =
    angle === null
      ? {
          title: "Single sheet",
          value: "—",
          lines: "Off",
          hint: "Stack the sheets to compare the lines.",
          pattern: "—",
        }
      : {
          title: "Visual gain",
          value: gain + "×",
          lines: high + " lines",
          hint: "Follow a gold pointer where the curved lines coincide.",
          pattern: (angle * gain).toFixed(2) + "°",
        }
  return (
    <div className="readings">
      <div>
        <small>{title}</small>
        <strong>{value}</strong>
      </div>
      <hr />
      <p>
        Fixed <b>{low} lines</b>
      </p>
      <p>
        Moving <b>{lines}</b>
      </p>
      <hr />
      <div className="legend">{hint}</div>
      <p>
        Pattern <b>{pattern}</b>
      </p>
    </div>
  )
}

function Report({ angle }: { angle: number | null }) {
  return (
    <output>
      {angle === null ? (
        "One sheet has evenly spaced curved lines. Stack the other sheet to see three bright bands emerge."
      ) : (
        <>
          Turn the upper sheet <strong>{angle.toFixed(2)}°</strong> and the three bands travel{" "}
          <strong>{(angle * gain).toFixed(2)}°</strong>. At 4.8° the pattern looks exactly as it did
          at 0°.
        </>
      )}
    </output>
  )
}

export function Moire({ poster }: { poster: boolean }) {
  const [deg, rotate] = useState(1.2),
    [solo, setSolo] = useState(false)
  const angle = solo ? null : deg
  const dial = <Dial angle={angle} />
  if (poster)
    return (
      <figure className="experiment moire">
        <div className="field">{dial}</div>
      </figure>
    )
  return (
    <figure className="experiment moire">
      <div className="field">
        <div
          {...scrub(
            (fraction) => rotate(Math.round(100 * pitch * clamp((fraction - 0.1) / 0.8)) / 100),
            { disabled: solo },
          )}
        >
          {dial}
        </div>
        <Readings angle={angle} />
      </div>

      <div className="adjust">
        <button type="button" onClick={() => setSolo(!solo)}>
          {solo ? "Stack both" : "Lift top sheet"}
        </button>
        <input
          type="range"
          min="0"
          max={pitch}
          step=".01"
          aria-label="Turn upper sheet"
          aria-valuetext={deg.toFixed(2) + " degrees"}
          disabled={solo}
          value={deg}
          onChange={(event) => rotate(event.currentTarget.valueAsNumber)}
        />
        <span>{deg.toFixed(2)}°</span>
      </div>
      <Report angle={angle} />
    </figure>
  )
}
