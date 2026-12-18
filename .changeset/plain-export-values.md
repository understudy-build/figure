---
"@understudy-build/figure": minor
---

Export files that draw the same outside a browser. resvg, librsvg (`sharp`, `rsvg-convert`) and similar readers ignore CSS custom properties, `calc()` and a CSS background, so an exported figure lost its paper, its label halos, its tones and its 3D line weights there.

`toSvg` now writes every theme value it knows in place of its `var(--fig-*)`, works out the 3D line weights, and paints the paper as a `<rect>` behind the drawing. Pass a full preset and the file holds no custom property reference. A value no theme sets stays `var(--fig-*, fallback)`, so markup rendered without a theme still follows the page's CSS. `toSvg` also repeats `stroke="currentColor"` on a toned line, which resvg needs to color it.

The presets name system monospace fonts (`SFMono-Regular`, `Menlo`, `Consolas`, `DejaVu Sans Mono`) between `ui-monospace` and `monospace`, since resvg resolves neither generic name on most machines. Rendering in a page through `toElement` or an adapter is unchanged apart from that font list.
