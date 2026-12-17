import { defineConfig } from "tsdown"

export default defineConfig({
  entry: ["src/index.ts", "src/dom.ts", "src/space.ts", "src/themes.ts", "src/adapters/*.ts"],
  // The host Svelte compiler chooses the browser or server implementation.
  deps: { neverBundle: [/\.svelte$/] },
  copy: { from: "src/adapters/*.svelte", to: "dist/adapters" },
  format: "esm",
  platform: "neutral",
  dts: { generator: "oxc" },
  fixedExtension: false,
})
