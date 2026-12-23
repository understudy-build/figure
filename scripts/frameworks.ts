import { resolve } from "node:path"

import solid from "@solidjs/vite-plugin"
import { svelte } from "@sveltejs/vite-plugin-svelte"
import vue from "@vitejs/plugin-vue"

export function frameworks({ ssr = false } = {}) {
  return [solid({ ssr, include: /\.solid\.tsx$/ }), svelte({ configFile: false }), vue()]
}

// Single-file components also import Figure before dist exists.
export const source = [
  {
    find: /^@understudy-build\/figure\/(dom|space|themes)$/,
    replacement: resolve("src/$1.ts"),
  },
  { find: /^@understudy-build\/figure$/, replacement: resolve("src/index.ts") },
  {
    find: /^@understudy-build\/figure\/(react|solid|svelte|vue)$/,
    replacement: resolve("src/adapters/$1.ts"),
  },
]
