import type { Meta } from "@storybook/html-vite"

import { film, scene } from "./animation/player"
import { experiments, plates } from "./data/catalog"
import { experiment } from "./studies/experiment"
import { Index } from "./studies/Index"

export default { title: "Data" } satisfies Meta

export const IndexSheet = scene(() => (
  <Index title="Data" catalog={{ ...plates, ...experiments }} />
))
export const TemperatureTurned = film(plates.TemperatureTurned)
export const Pulsar = film(plates.Pulsar)
export const TidalDrum = film(plates.TidalDrum)
export const Relief = film(plates.Relief)
export const PeriodicTable = film(plates.PeriodicTable)
export const Discovery = film(plates.Discovery)
export const KeelingCurve = film(plates.KeelingCurve)
export const Quartet = film(plates.Quartet)
export const March = film(plates.March)
export const FindTheTidalDay = experiment(experiments.FindTheTidalDay)
