---
"@understudy-build/figure": patch
---

`space.view` draws a frame in a little over half the time. Measured in Node on an Apple M1 Max, the turbofan study drops from about 22 ms to about 12 ms and the Hopf fibration from about 23 ms to about 11 ms. `hatch: "dot"` now shades every face in view; it used to leave faces seen at a steep angle blank. A `Camera` also carries its `origin`, `target` and `zoom`, and `space.view` reads those instead of calling `project`. The minified and gzipped `space` entry grows by about 4 kB.
