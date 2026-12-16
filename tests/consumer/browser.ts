import * as fig from "@understudy-build/figure"
import { toElement } from "@understudy-build/figure/dom"

const svg: SVGElement = toElement(
  fig.drawing({ label: "Center", viewBox: [0, 0, 200, 100] }, [fig.point([100, 50])]),
)
document.body.append(svg)
