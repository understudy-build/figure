import * as fig from "@understudy-build/figure"
import { draw, toElement, toPoint } from "@understudy-build/figure/dom"

const svg: SVGElement = toElement(
  fig.drawing({ label: "Center", viewBox: [0, 0, 200, 100] }, [fig.point([100, 50])]),
)
document.body.append(svg)

const root = document.querySelector("svg")
if (root) {
  draw(fig.drawing({ label: "Center", viewBox: [0, 0, 200, 100] }, [fig.point([100, 50])]), root)
  root.addEventListener("pointermove", (event) => {
    const at: fig.Point = toPoint(event, root)
    console.log(at)
  })
}
