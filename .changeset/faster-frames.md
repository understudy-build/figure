---
"@understudy-build/figure": patch
---

`space.view` draws a frame in a little over half the time. Measured in Node on an Apple M1 Max, the turbofan study drops from about 23 ms to about 14 ms and the ball valve from about 19 ms to about 11 ms. `hatch: "dot"` now shades every face in view; it used to leave faces seen at a steep angle blank.
