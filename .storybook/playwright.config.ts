import { fileURLToPath } from "node:url"

import { defineConfig } from "@playwright/test"

const baseURL = "http://127.0.0.1:6011"
export default defineConfig({
  testDir: "../stories",
  testMatch: "**/*.spec.ts",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    command:
      "pnpm build-storybook && pnpm exec vite preview --outDir storybook-static --host 127.0.0.1 --port 6011 --strictPort",
    url: baseURL + "/index.json",
    timeout: 120_000,
    env: { STORYBOOK_DISABLE_TELEMETRY: "1" },
  },
})
