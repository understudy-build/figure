import type { Film } from "../animation/sheet"
import type { Experiment } from "../studies/experiment"
import { Discovery } from "./Discovery"
import { Drum, DrumBench } from "./Drum"
import { Keeling } from "./Keeling"
import { March } from "./March"
import { Periodic } from "./Periodic"
import { Pulsar } from "./Pulsar"
import { Quartet } from "./Quartet"
import { Relief } from "./Relief"
import { Turned } from "./Turned"

type Plate = Film & { poster: number }
const flat = { size: [960, 540] } as const
const solid = { ...flat, orbit: true } as const

export const plates = {
  TemperatureTurned: {
    ...solid,
    Scene: Turned,
    title: "Global temperature, turned",
    number: "D01",
    caption:
      "A lathe cuts one disc for each year of NASA’s GISTEMP series. Its radius tracks the mean of twelve monthly temperature anomalies against 1951–1980. The cut face reads as a chart from the side.",
    seconds: 18,
    poster: 1,
    chapters: [
      ["Cut the stock", 0],
      ["Profile", 0.3],
      ["Read the rings", 0.47],
      ["Warming", 1],
    ],
  },
  Pulsar: {
    ...solid,
    Scene: Pulsar,
    title: "CP 1919, eighty pulses",
    number: "D02",
    caption:
      "Arecibo recorded 80 successive pulses of CP 1919, one every 1.337 seconds. Each ridge shows 92 milliseconds. Turn the stack to compare the timing and intensity of the peaks.",
    seconds: 20,
    poster: 0.34,
    chapters: [
      ["Profiles", 0],
      ["Ridges", 0.24],
      ["Peak times", 0.5],
      ["Peak intensity", 0.72],
      ["Full stack", 0.95],
    ],
  },
  TidalDrum: {
    ...solid,
    Scene: Drum,
    title: "Tides on a drum",
    number: "D03",
    caption:
      "Wind the hourly sea level at Brest around a drum. At one turn per solar day, the high waters drift. At roughly one turn per lunar day, they line up.",
    seconds: 16,
    poster: 1,
    chapters: [
      ["Solar day", 0],
      ["Slowing", 0.4],
      ["Lunar day", 0.72],
      ["Spring tides", 1],
    ],
  },
  Relief: {
    ...solid,
    Scene: Relief,
    title: "Maungawhau in section",
    number: "D04",
    caption:
      "An east–west section crosses Maungawhau’s 195 m summit. A profile from the full 10 m grid measures the crater at its lower rim.",
    seconds: 14,
    poster: 1,
    chapters: [
      ["Whole hill", 0],
      ["South slope", 0.25],
      ["Summit", 0.65],
      ["Crater", 0.91],
    ],
  },
  PeriodicTable: {
    ...solid,
    Scene: Periodic,
    title: "Periodic table, raised",
    number: "D05",
    caption:
      "Each element rises according to four properties from PubChem. Seven of the ten densest elements sit side by side in period 6. Unfilled tiles mark missing values.",
    seconds: 20,
    poster: 0.12,
    chapters: [
      ["Density", 0],
      ["Melting point", 0.25],
      ["Ionization", 0.5],
      ["Electronegativity", 0.75],
    ],
  },
  Discovery: {
    ...solid,
    Scene: Discovery,
    title: "Elements, as they were found",
    number: "D06",
    caption:
      "Each cube represents one element, stacked by decade of discovery. PubChem dates 13 discoveries to 1800–1809 and lists 64 elements known by 1869.",
    seconds: 24,
    poster: 1,
    chapters: [
      ["Antiquity", 0],
      ["Longest gap", 0.14],
      ["Busiest decade", 0.36],
      ["Mendeleev", 0.5],
    ],
  },
  KeelingCurve: {
    ...flat,
    Scene: Keeling,
    title: "A lens on the Keeling curve",
    number: "D07",
    caption:
      "A 6× lens follows the seasonal swing in the Mauna Loa CO₂ series. The rise accelerated from 0.71 ppm per year in 1959–1968 to 2.47 in 2016–2025.",
    seconds: 24,
    poster: 0.72,
    chapters: [
      ["Start", 0],
      ["1964", 0.14],
      ["1990", 0.41],
      ["2015", 0.68],
      ["Latest", 0.9],
    ],
  },
  Quartet: {
    ...flat,
    Scene: Quartet,
    title: "Four sets, one line",
    number: "D08",
    caption:
      "Anscombe’s four sets of eleven points each round to the same regression line, y = 3.00 + 0.50x, and correlation, 0.82. The hatched squares show how differently the points depart from that line.",
    seconds: 20,
    cycle: true,
    poster: 0.5,
    chapters: [
      ["Scatter", 0],
      ["Curve", 0.25],
      ["Outlier", 0.5],
      ["Leverage", 0.75],
    ],
  },
  March: {
    ...flat,
    Scene: March,
    title: "Minard’s march, lined",
    number: "D09",
    caption:
      "On Minard’s map of the 1812 campaign, band width tracks the size of Napoleon’s army. Of 422,000 men who set out, 100,000 reached Moscow and 10,000 returned.",
    seconds: 20,
    poster: 1,
    chapters: [
      ["Advance", 0],
      ["Moscow", 0.43],
      ["Retreat", 0.51],
      ["Return", 0.97],
    ],
  },
} satisfies Record<string, Plate>

export const experiments = {
  FindTheTidalDay: {
    View: DrumBench,
    title: "Find the tidal day",
    number: "D10",
    caption: "Adjust the hours per turn until the two stripes of high water run straightest.",
  },
} satisfies Record<string, Experiment>
