/* oxlint-disable no-await-in-loop -- One download at a time is kinder to the hosts. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

// Rebuilds stories/data/sets from the public files below. Run `node scripts/datasets.mjs` to
// refresh them. Pass a folder to keep the downloads between runs.
const cache = process.argv[2] && resolve(process.argv[2])
const out = resolve("stories/data/sets")
const rdatasets = "https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/"

const sources = {
  temperature: {
    url: "https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv",
    credit:
      "GISTEMP Team, GISS Surface Temperature Analysis v4, NASA Goddard Institute for Space Studies",
  },
  co2: {
    url: "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv",
    credit:
      "Monthly mean CO2 at Mauna Loa Observatory. NOAA Global Monitoring Laboratory, and Scripps Institution of Oceanography before May 1974",
  },
  relief: {
    url: rdatasets + "datasets/volcano.csv",
    credit:
      "Maungawhau (Mount Eden), Auckland, on a 10 m grid. Digitized from a topographic map by Ross Ihaka, as R's volcano dataset",
  },
  pulsar: {
    url: "https://gist.githubusercontent.com/borgar/31c1e476b8e92a11d7e9/raw/pulsar.csv",
    credit:
      "80 successive pulses of the pulsar CP 1919 at 318 MHz, recorded at Arecibo by Harold Craft (PhD thesis, Cornell, 1970). Digitized by Borgar Thorsteinsson",
  },
  tides: {
    url: "https://uhslc.soest.hawaii.edu/data/csv/fast/hourly/h822.csv",
    credit:
      "Hourly sea level at Brest, France (station 822), University of Hawaii Sea Level Center, from the Service Hydrographique et Océanographique de la Marine",
  },
  elements: {
    url: "https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/CSV",
    credit: "Periodic Table of Elements, PubChem, National Center for Biotechnology Information",
  },
  anscombe: {
    url: rdatasets + "datasets/anscombe.csv",
    credit: 'F. J. Anscombe, "Graphs in Statistical Analysis", The American Statistician 27 (1973)',
  },
  troops: {
    url: rdatasets + "HistData/Minard.troops.csv",
    credit:
      "Charles Joseph Minard, Carte figurative des pertes successives en hommes de l'Armée Française dans la campagne de Russie 1812-1813 (1869). Digitized by Leland Wilkinson, from the HistData package by Michael Friendly",
  },
  cities: { url: rdatasets + "HistData/Minard.cities.csv" },
  frost: { url: rdatasets + "HistData/Minard.temp.csv" },
}

async function text(name) {
  const file = cache && resolve(cache, name + ".csv")
  if (file && existsSync(file)) return readFileSync(file, "utf8")
  const response = await fetch(sources[name].url)
  if (!response.ok) throw new Error(`${name}: ${response.status} from ${sources[name].url}`)
  const body = await response.text()
  if (file) {
    mkdirSync(cache, { recursive: true })
    writeFileSync(file, body)
  }
  return body
}

/** Rows of a CSV file. Quoted fields may hold commas. */
function rows(body) {
  return body
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => {
      if (!line.includes('"')) return line.split(",")
      const fields = []
      for (let at = 0; at <= line.length;) {
        const quoted = line[at] === '"'
        const end = quoted ? line.indexOf('"', at + 1) : line.indexOf(",", at)
        if (quoted && (end < 0 || (end + 1 < line.length && line[end + 1] !== ",")))
          throw new RangeError("Malformed quoted CSV field")
        const stop = end < 0 ? line.length : end
        fields.push(line.slice(quoted ? at + 1 : at, stop))
        at = stop + (quoted ? 2 : 1)
      }
      return fields
    })
}

function number(value, what) {
  const parsed = Number(value)
  if (!value?.trim() || !Number.isFinite(parsed))
    throw new RangeError(`Expected a number for ${what}, got "${value}"`)
  return parsed
}
const optional = (value) => (value === "" ? null : number(value, "property"))

// Reject a changed source layout before replacing any of the checked-in sheets.
const files = new Map()
async function fixed(name, { columns, size }) {
  const table = rows(await text(name)).slice(1)
  if (table.length !== size || table.some((row) => row.length !== columns))
    throw new RangeError(`Expected ${size} rows of ${columns} columns for ${name}`)
  return table
}

function write(name, exports) {
  const { credit } = sources[name]
  const body = Object.entries(exports)
    .map(([key, { type, value, note, declaration = "" }]) => {
      const comment = note ? `/** ${note} */\n` : ""
      return `${declaration}${comment}export const ${key}: ${type} = ${JSON.stringify(value)}`
    })
    .join("\n\n")
  files.set(
    name,
    `// Written by scripts/datasets.mjs. Edit the script, not this file.\n// ${credit}\n// ${sources[name].url}\n\n${body}\n`,
  )
}

{
  const table = rows(await text("temperature")).filter(([year]) => /^\d{4}$/.test(year))
  if (!table.length || table.some((row) => row.length < 13))
    throw new RangeError("Expected twelve months per temperature row")
  const whole = table.filter((row) => row.slice(1, 13).every((value) => value !== "***"))
  const first = number(whole[0]?.[0], "first year")
  if (first !== 1880 || first + whole.length <= 2025)
    throw new RangeError("Incomplete temperature history")
  whole.forEach(([year], i) => {
    if (Number(year) !== first + i)
      throw new RangeError("A year is missing from the temperature table")
  })
  write("temperature", {
    first: { type: "number", value: first, note: "The year of the first row." },
    months: {
      type: "readonly (readonly number[])[]",
      value: whole.map((row) => row.slice(1, 13).map((value) => number(value, "anomaly"))),
      note: "Global land and ocean surface temperature of each month, January first, in °C above the 1951 to 1980 mean. One row per whole year.",
    },
  })
}

{
  const table = rows(await text("co2")).filter(([year]) => /^\d{4}$/.test(year))
  if (
    !table.length ||
    table[0][0] !== "1958" ||
    Number(table[0][1]) !== 3 ||
    Number(table.at(-1)[0]) < 2025
  )
    throw new RangeError("Incomplete CO2 history")
  table.forEach(([year, month, , ppm], i) => {
    if (!(Number(month) >= 1 && Number(month) <= 12 && Number(ppm) > 0))
      throw new RangeError("Invalid CO2 month or reading")
    const [y, m] = table[0]
    if ((Number(year) - y) * 12 + Number(month) - m !== i)
      throw new RangeError("A month is missing from the CO2 table")
  })
  write("co2", {
    first: {
      type: "readonly [year: number, month: number]",
      value: [number(table[0][0], "year"), number(table[0][1], "month")],
      note: "The month of the first value. January is 1.",
    },
    ppm: {
      type: "readonly number[]",
      value: table.map((row) => number(row[3], "ppm")),
      note: "Mole fraction of CO2 in dry air, in parts per million, one value per month.",
    },
  })
}

{
  const table = await fixed("relief", { columns: 62, size: 87 })
  write("relief", {
    cell: { type: "number", value: 10, note: "Meters between neighboring heights." },
    heights: {
      type: "readonly (readonly number[])[]",
      value: table.map((row) => row.slice(1).map((value) => number(value, "height"))),
      note: "Meters above sea level. 87 rows from north to south, each of 61 heights from east to west.",
    },
  })
}

{
  const table = rows(await text("pulsar"))
  if (table.length !== 80 || table.some((row) => row.length !== 300))
    throw new RangeError("Expected 80 pulses of 300 samples")
  write("pulsar", {
    period: { type: "number", value: 1.337, note: "Seconds between two pulses." },
    pulses: {
      type: "readonly (readonly number[])[]",
      value: table.map((row) => row.map((value) => number(value, "intensity"))),
      note: "Radio intensity of each pulse in the plot's own units, first pulse first. 300 samples span 92 ms of the period.",
    },
  })
}

{
  // Two lunar months of whole days, from the latest run without a gap.
  const hours = 59 * 24
  const table = (await text("tides")).trim().split(/\r?\n/)
  let end = table.length
  let start = -1
  for (let i = table.length - 1; i >= 0; i--) {
    const [year, month, day, hour, level] = table[i].split(",").map(Number)
    if (!Number.isFinite(level) || !Number.isFinite(Date.UTC(year, month - 1, day, hour)))
      throw new RangeError("Invalid tide record")
    if (level < 0) {
      end = i
      continue
    }
    // Keep a consistent start near an equinox.
    if (hour === 0 && day === 1 && (month === 3 || month === 9) && end - i >= hours) {
      start = i
      break
    }
  }
  if (start < 0) throw new RangeError("No gap-free run of tides found")
  const window = table.slice(start, start + hours).map((line) => line.split(","))
  const [year, month, day] = window[0].map(Number)
  window.forEach(([y, m, d, h], i) => {
    if (Date.UTC(+y, +m - 1, +d, +h) !== Date.UTC(year, month - 1, day, i))
      throw new RangeError("A tide record is missing or out of order")
  })
  write("tides", {
    first: {
      type: "readonly [year: number, month: number, day: number]",
      value: [year, month, day],
      note: "The day of the first value, which is its hour 0 in UTC.",
    },
    level: {
      type: "readonly number[]",
      value: window.map((row) => number(row[4], "level") / 10),
      note: "Sea level above the station's datum in centimeters, one value per hour.",
    },
  })
}

{
  const [head, ...table] = rows(await text("elements"))
  const at = (name) => {
    const index = head.indexOf(name)
    if (index < 0) throw new RangeError("No column " + name)
    return index
  }
  if (
    table.length !== 118 ||
    table.some(
      (row, i) =>
        row.length !== head.length ||
        Number(row[at("AtomicNumber")]) !== i + 1 ||
        !row[at("Symbol")] ||
        !row[at("Name")] ||
        !row[at("GroupBlock")],
    )
  )
    throw new RangeError("Expected 118 named elements in atomic number order")
  write("elements", {
    elements: {
      declaration: `export type Element = {
  number: number
  symbol: string
  name: string
  block: string
  weight: number
  density: number | null
  melts: number | null
  boils: number | null
  ionization: number | null
  electronegativity: number | null
  radius: number | null
  found: number | null
}

`,
      type: "readonly Element[]",
      value: table.map((row) => ({
        number: number(row[at("AtomicNumber")], "atomic number"),
        symbol: row[at("Symbol")],
        name: row[at("Name")],
        block: row[at("GroupBlock")],
        weight: number(row[at("AtomicWeight")], "weight"),
        density: optional(row[at("Density")]),
        melts: optional(row[at("MeltingPoint")]),
        boils: optional(row[at("BoilingPoint")]),
        ionization: optional(row[at("IonizationEnergy")]),
        electronegativity: optional(row[at("Electronegativity")]),
        radius: optional(row[at("AtomicRadius")]),
        // "Ancient" has no year.
        found:
          row[at("YearDiscovered")] === "Ancient"
            ? null
            : number(row[at("YearDiscovered")], "year"),
      })),
      note: "In order of atomic number. Density in g/cm³, melting and boiling points in K, ionization energy in eV, electronegativity on the Pauling scale, van der Waals radius in pm. Null where no value is known.",
    },
  })
}

{
  const table = await fixed("anscombe", { columns: 9, size: 11 })
  write("anscombe", {
    quartet: {
      type: "readonly (readonly (readonly [x: number, y: number])[])[]",
      value: [1, 2, 3, 4].map((set) =>
        table.map((row) => [number(row[set], "x"), number(row[set + 4], "y")]),
      ),
      note: "Four sets of eleven points.",
    },
  })
}

{
  const troops = await fixed("troops", { columns: 6, size: 51 })
  const cities = await fixed("cities", { columns: 4, size: 20 })
  const frost = await fixed("frost", { columns: 5, size: 9 })
  if (troops.some((row) => !["A", "R"].includes(row[4]) || !["1", "2", "3"].includes(row[5])))
    throw new RangeError("Unknown group or direction on the march")
  write("troops", {
    troops: {
      type: 'readonly { at: readonly [longitude: number, latitude: number]; survivors: number; direction: "advance" | "retreat"; group: number }[]',
      value: troops.map((row) => ({
        at: [number(row[1], "longitude"), number(row[2], "latitude")],
        survivors: number(row[3], "survivors"),
        direction: row[4] === "A" ? "advance" : "retreat",
        group: number(row[5], "group"),
      })),
      note: "The army along its route, in the order it marched. Three groups took separate roads.",
    },
    cities: {
      type: "readonly { at: readonly [longitude: number, latitude: number]; name: string }[]",
      value: cities.map((row) => ({
        at: [number(row[1], "longitude"), number(row[2], "latitude")],
        name: row[3],
      })),
      note: "Places named on the map, as Minard spelled them.",
    },
    frost: {
      type: "readonly { longitude: number; degrees: number; date: string | null }[]",
      value: frost.map((row) => ({
        longitude: number(row[1], "longitude"),
        degrees: number(row[2], "temperature"),
        date: row[4] || null,
      })),
      note: "Temperature on the retreat, in degrees Réaumur. One degree Réaumur is 1.25 °C. Minard left one reading undated.",
    },
  })
}

mkdirSync(out, { recursive: true })
for (const [name, code] of files) {
  writeFileSync(resolve(out, name + ".ts"), code)
  console.log(name)
}
