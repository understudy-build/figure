import type { Film } from "../animation/player"
import { Bezel } from "./Bezel"
import { Chronometer } from "./Chronometer"
import { Convolution } from "./Convolution"
import { Escapement } from "./Escapement"
import type { Experiment } from "./experiment"
import { Field } from "./Field"
import { Fresnel } from "./Fresnel"
import { Geneva } from "./Geneva"
import { Hands } from "./Hands"
import { Hopf } from "./Hopf"
import { Joint } from "./Joint"
import { Linkage } from "./Linkage"
import { Manifold } from "./Manifold"
import { Matrix } from "./Matrix"
import { Moire } from "./Moire"
import { Package } from "./Package"
import { Paths } from "./Paths"
import { Phased } from "./Phased"
import { Planetary } from "./Planetary"
import { Radial } from "./Radial"
import { Ruler } from "./Ruler"
import { Section } from "./Section"
import { Shadow } from "./Shadow"
import { Silhouettes } from "./Silhouettes"
import { Stage } from "./Stage"
import { Strain } from "./Strain"
import { Transfer } from "./Transfer"
import { Turbofan } from "./Turbofan"

/** A film, and the moment that stands for it on the index sheet. */
type Study = Film & { poster: number }
const solid = { size: [960, 540], orbit: true } as const
const flat = { size: [960, 540] } as const

export const studies = {
  TurbofanCutaway: {
    ...solid,
    cycle: true,
    number: "15",
    title: "Turbofan, cut away",
    seconds: 14,
    poster: 0.3,
    chapters: [
      ["Intake", 0],
      ["Compression", 0.3],
      ["Exhaust", 0.7],
    ],
    caption:
      "A quarter of every casing is cut off while both spools keep turning. Dashes mark the air: most of it goes around the core.",
    Scene: Turbofan,
  },
  RadialEngine: {
    ...solid,
    cycle: true,
    number: "16",
    title: "Radial engine",
    seconds: 12,
    poster: 0.3,
    chapters: [
      ["First turn", 0],
      ["Second turn", 0.5],
    ],
    caption:
      "Five pistons share one crankpin. Two turns of the crank complete a four-stroke cycle, and every other cylinder fires: 1 3 5 2 4.",
    Scene: Radial,
  },
  EpicyclicGears: {
    ...solid,
    cycle: true,
    number: "17",
    title: "Epicyclic gear train",
    seconds: 16,
    poster: 0.15,
    chapters: [
      ["Meshed", 0],
      ["Lifted apart", 0.2],
      ["Back together", 0.65],
    ],
    caption:
      "The sun drives three planets inside a fixed ring, and their carrier turns once for every 3.667 turns of the sun. The involute teeth stay in mesh as the parts lift apart.",
    Scene: Planetary,
  },
  BallValve: {
    ...solid,
    cycle: true,
    number: "18",
    title: "Ball valve, sectioned",
    seconds: 12,
    poster: 0.3,
    chapters: [
      ["Whole", 0],
      ["Cut to center", 0.36],
      ["Shut", 0.5],
    ],
    caption:
      "The dashed plane moves through the valve and the solid is cut again at every frame. The section on the right comes from the same cut.",
    Scene: Section,
  },
  GenevaDrive: {
    ...solid,
    cycle: true,
    number: "19",
    title: "Geneva drive",
    seconds: 10,
    poster: 0.2,
    chapters: [
      ["Dwell", 0],
      ["First index", 0.17],
      ["Second index", 0.67],
    ],
    caption:
      "A steady crank moves the wheel 60° at a time. The pin enters along the slot, so the wheel starts and stops without a knock.",
    Scene: Geneva,
  },
  UniversalJoint: {
    ...solid,
    cycle: true,
    number: "20",
    title: "Universal joint",
    seconds: 10,
    poster: 0.3,
    chapters: [
      ["Nearly straight", 0],
      ["Bent 42°", 0.5],
    ],
    caption:
      "Turn one shaft at a constant speed and the other surges twice per turn. The steeper the bend, the deeper the curve.",
    Scene: Joint,
  },
  ShadowStudy: {
    ...solid,
    number: "21",
    title: "Shadow study",
    seconds: 12,
    poster: 0.25,
    chapters: [
      ["Morning", 0],
      ["Noon", 0.5],
      ["Evening", 0.8],
    ],
    caption:
      "One day of sun over Paris. Hatching marks what the sun cannot see, found by looking at the same solids from the sun's side.",
    Scene: Shadow,
  },
  ChipPackage: {
    ...solid,
    number: "22",
    title: "Chip package",
    seconds: 10,
    poster: 0.6,
    chapters: [
      ["Closed", 0],
      ["Apart", 0.42],
      ["Closed again", 0.96],
    ],
    caption:
      "Memory and compute sit side by side on an interposer. Lift the lid to see six layers between the copper and the board.",
    Scene: Package,
  },
  Convolution: {
    ...solid,
    number: "23",
    title: "Convolution",
    seconds: 16,
    poster: 0.45,
    chapters: [
      ["First row", 0],
      ["Middle", 0.45],
      ["Result", 0.945],
    ],
    caption:
      "Nine input cells become one output cell. Flat areas cancel to zero, so only the edges of the disc remain.",
    Scene: Convolution,
  },
  HopfFibration: {
    ...solid,
    number: "24",
    title: "Hopf fibration",
    seconds: 16,
    poster: 0.2,
    chapters: [
      ["Near the equator", 0],
      ["Rising", 0.3],
      ["Returning", 0.6],
    ],
    caption:
      "Each point of the small sphere is a whole circle in space. Any two circles pass through each other exactly once.",
    Scene: Hopf,
  },
  DipoleField: {
    ...solid,
    cycle: true,
    number: "25",
    title: "Dipole field",
    seconds: 16,
    poster: 0.6,
    chapters: [
      ["Dawn", 0],
      ["Quarter turn", 0.25],
      ["Half turn", 0.5],
    ],
    caption:
      "Magnetic field lines around a tilted Earth, dashed where they pass behind it. The notes report when each city goes out of view.",
    Scene: Field,
  },
  CameraStage: {
    ...solid,
    cycle: true,
    number: "26",
    title: "Camera stage",
    seconds: 12,
    poster: 0.4,
    chapters: [
      ["Establish", 0],
      ["Push in", 0.35],
      ["Pull out", 0.65],
    ],
    caption:
      "A film camera moves along its dashed path. The viewfinder draws the same window again through the lens you see on the stage.",
    Scene: Stage,
  },
  BezelMacro: {
    ...solid,
    cycle: true,
    number: "27",
    title: "Bezel, macro",
    seconds: 14,
    poster: 0.5,
    chapters: [
      ["Near focus", 0],
      ["Far focus", 0.5],
    ],
    caption:
      "The closest view of a dial, with shallow focus. Each mark is blurred by its own distance from the focal plane.",
    Scene: Bezel,
  },
  DeadbeatEscapement: {
    ...flat,
    cycle: true,
    number: "28",
    title: "Deadbeat escapement",
    seconds: 12,
    poster: 0.385,
    chapters: [
      ["First tick", 0],
      ["Halfway", 0.5],
    ],
    caption:
      "A seconds pendulum at its true rate. The locking faces are arcs about the pivot, so the wheel rests while the anchor swings on, then pushes as a tooth slides off.",
    Scene: Escapement,
  },
  StrainWaveGear: {
    ...flat,
    number: "29",
    title: "Strain wave gear",
    seconds: 12,
    poster: 0.3,
    chapters: [
      ["Zero", 0],
      ["Quarter turn", 0.25],
      ["Half turn", 0.5],
      ["Full turn", 0.999],
    ],
    caption:
      "An oval cam bends a thin toothed band into a ring with two more teeth. One turn of the cam moves the band back by those two teeth. The bend is drawn larger than life.",
    Scene: Strain,
  },
  WalkingLinkage: {
    ...flat,
    cycle: true,
    number: "30",
    title: "Walking linkage",
    seconds: 5,
    poster: 0.2,
    chapters: [
      ["Plant", 0],
      ["Lift", 0.5],
    ],
    caption:
      "Theo Jansen's leg turns a crank into a step. On the trace, even dots along the ground mean an even walking speed. Fainter legs run a third of a turn apart.",
    Scene: Linkage,
  },
  TransferOrbit: {
    ...flat,
    number: "31",
    title: "Transfer to Mars",
    seconds: 14,
    poster: 0.5,
    chapters: [
      ["Window", 0],
      ["Coast", 0.12],
      ["Arrival", 0.86],
    ],
    caption:
      "Leave when Mars is 44° ahead and it meets you 259 days later. The craft slows as it climbs, and each hatched slice takes the same time and has the same area.",
    Scene: Transfer,
  },
  FresnelLens: {
    ...flat,
    cycle: true,
    number: "32",
    title: "Fresnel lens",
    seconds: 14,
    poster: 0.62,
    chapters: [
      ["In focus", 0],
      ["Slide", 0.1],
      ["Raise", 0.58],
    ],
    caption:
      "Each ring keeps the slope of a thick lens and drops the glass behind it. Move the lamp off the focus and the beam spreads. Raise it and the beam tips down.",
    Scene: Fresnel,
  },
  PhasedArray: {
    ...flat,
    cycle: true,
    number: "33",
    title: "Phased array",
    seconds: 14,
    poster: 0.8,
    chapters: [
      ["Straight up", 0],
      ["Right", 0.25],
      ["Left", 0.75],
    ],
    caption:
      "Twelve still antennas steer one beam. Delay each a little more than the last and the waves agree in a new direction.",
    Scene: Phased,
  },
  StatusLamp: {
    ...flat,
    number: "34",
    title: "Status lamp",
    seconds: 12,
    poster: 0.27,
    chapters: [
      ["Construct", 0],
      ["Dimension", 0.27],
      ["Adjust", 0.44],
      ["Light", 0.66],
    ],
    caption:
      "Draw it, dimension it, change the numbers and then switch it on. The dimensions read the geometry, so they can never disagree with it.",
    Scene: Matrix,
  },
  MarineChronometer: {
    ...solid,
    number: "39",
    title: "Marine chronometer",
    seconds: 16,
    poster: 0.55,
    chapters: [
      ["Closed", 0],
      ["Lid up", 0.06],
      ["At sea", 0.36],
      ["Stowed", 0.84],
    ],
    caption:
      "The dial, its numerals and the hands are flat drawings engraved on the bowl. Gimbals keep the dial near level while the box rolls, and the bezel hides the far rim from a low eye.",
    Scene: Chronometer,
  },
  HydraulicManifold: {
    ...solid,
    cycle: true,
    number: "40",
    title: "Hydraulic manifold, sectioned",
    seconds: 12,
    poster: 0.42,
    chapters: [
      ["Drilled block", 0],
      ["Cutting", 0.18],
      ["Through the axes", 0.42],
    ],
    caption:
      "Six drillings carved from one rounded block, then cut through their axes. Hidden lines trace the passages until the plane opens them and shows where they break into each other.",
    Scene: Manifold,
  },
  FourHands: {
    ...solid,
    cycle: true,
    number: "41",
    title: "Four hands",
    seconds: 14,
    poster: 0.36,
    chapters: [
      ["Even lines", 0],
      ["Faded with depth", 0.25],
      ["Side light", 0.6],
    ],
    caption:
      "One pawn under one light, shaded four ways: slanted lines, lines crossed in the darkest tone, dots, and lines that ring the form. Lines thin and lighten with distance once the fade comes on.",
    Scene: Hands,
  },
} satisfies Record<string, Study>

export const experiments = {
  TwoSilhouettes: {
    number: "35",
    title: "Two silhouettes",
    caption:
      "How few cubes can cast both shadows? Each cube projects onto two walls at right angles. Cubes can float, so gravity places no limit on the answer.",
    View: Silhouettes,
  },
  MoireDial: {
    number: "36",
    title: "Moiré dial",
    caption:
      "The sheets differ by three lines per turn. Rotate the 75-line sheet by one degree and the three bands advance 75 ÷ 3 = 25 degrees.",
    View: Moire,
  },
  OrdinalRuler: {
    number: "37",
    title: "Ordinal ruler",
    caption:
      "The numbers on the ruler are ranks. The scores above it use the distances between ranks. When those distances are yours to choose, which group has the higher mean?",
    View: Ruler,
  },
  PossiblePaths: {
    number: "38",
    title: "Possible paths",
    caption:
      "Every route takes twelve steps, six up and six down. The curves separate overlapping paths. Only the knots count when a rule filters the routes.",
    View: Paths,
  },
} satisfies Record<string, Experiment>
