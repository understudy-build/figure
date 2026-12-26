---
"@understudy-build/figure": patch
---

`dimension` and `angle` now leave room for the font size set directly on the mark through `attrs["font-size"]`. Previously, the line or arc could cross a larger label even when the span had enough room.
