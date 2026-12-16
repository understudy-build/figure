import { defineConfig } from "vitest/config"

import { frameworks, source } from "./scripts/frameworks.ts"

export default defineConfig({
  test: { environment: "node" },
  plugins: frameworks({ ssr: true }),
  resolve: { alias: source },
})
