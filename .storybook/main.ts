import type { StorybookConfig } from "@storybook/html-vite"
import { mergeConfig } from "vite"

import { frameworks, source } from "../scripts/frameworks.ts"

export default {
  stories: ["../stories/**/*.stories.@(ts|tsx)"],
  framework: "@storybook/html-vite",
  viteFinal(config) {
    return mergeConfig(config, { resolve: { alias: source }, plugins: frameworks() })
  },
} satisfies StorybookConfig
