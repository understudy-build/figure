---
"@understudy-build/figure": minor
---

Shade 3D parts in four hands, and let lines fade with depth, in `@understudy-build/figure/space`. A shaded solid takes `hatch: "line" | "cross" | "dot" | "contour"`: slanted lines as before, lines crossed in the darkest tone, dots that thicken away from the light, or rings and lines that follow a turned part's form. Solids and wires take `weight` to bring one part forward or set it back, and `view(camera, parts, { fade })` thins and lightens lines from the nearest part of the scene to the farthest. Drawings that use none of these render exactly as before.
