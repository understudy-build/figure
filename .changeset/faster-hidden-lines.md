---
"@understudy-build/figure": patch
---

`space.view` finds covered lines faster and draws the same SVG, byte for byte. Measured in Node on an Apple M1 Max, a frame of the turbofan study drops from about 44 ms to about 28 ms and the chip package from about 21 ms to about 12 ms. Across the 16 studies that draw solids, frames take between 6% and 46% less time.
