import type { Meta } from "@storybook/html-vite"

import { film, scene } from "./animation/player"
import { studies, experiments } from "./studies/catalog"
import { experiment } from "./studies/experiment"
import { Index } from "./studies/Index"

export default { title: "Studies" } satisfies Meta

export const IndexSheet = scene(() => (
  <Index title="Studies" catalog={{ ...studies, ...experiments }} />
))
export const TurbofanCutaway = film(studies.TurbofanCutaway)
export const RadialEngine = film(studies.RadialEngine)
export const EpicyclicGears = film(studies.EpicyclicGears)
export const BallValve = film(studies.BallValve)
export const GenevaDrive = film(studies.GenevaDrive)
export const UniversalJoint = film(studies.UniversalJoint)
export const ShadowStudy = film(studies.ShadowStudy)
export const ChipPackage = film(studies.ChipPackage)
export const Convolution = film(studies.Convolution)
export const HopfFibration = film(studies.HopfFibration)
export const DipoleField = film(studies.DipoleField)
export const CameraStage = film(studies.CameraStage)
export const BezelMacro = film(studies.BezelMacro)
export const DeadbeatEscapement = film(studies.DeadbeatEscapement)
export const StrainWaveGear = film(studies.StrainWaveGear)
export const WalkingLinkage = film(studies.WalkingLinkage)
export const TransferOrbit = film(studies.TransferOrbit)
export const FresnelLens = film(studies.FresnelLens)
export const PhasedArray = film(studies.PhasedArray)
export const StatusLamp = film(studies.StatusLamp)
export const MarineChronometer = film(studies.MarineChronometer)
export const HydraulicManifold = film(studies.HydraulicManifold)
export const FourHands = film(studies.FourHands)

export const TwoSilhouettes = experiment(experiments.TwoSilhouettes)
export const MoireDial = experiment(experiments.MoireDial)
export const OrdinalRuler = experiment(experiments.OrdinalRuler)
export const PossiblePaths = experiment(experiments.PossiblePaths)
