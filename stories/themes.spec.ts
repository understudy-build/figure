import { readFile } from "node:fs/promises"

import { expect, test } from "@playwright/test"

test("the downloaded SVG retains the selected bearing and palette", async ({ page }) => {
  await page.goto("/iframe.html?viewMode=story&id=themes--comparison-sheet")
  await page.getByRole("slider", { name: "Bearing" }).press("ArrowRight")
  await page.getByRole("button", { name: /blueprint/i }).click()
  const graphic = page.getByRole("img", { name: "Bearing 055°" })
  await expect(graphic).toHaveCSS("background-color", "rgb(18, 52, 104)")
  const pending = page.waitForEvent("download")
  await page.getByRole("link", { name: /Save SVG/ }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe("bearing-blueprint.svg")
  const svg = await readFile(await download.path(), "utf8")
  const saved = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "image/svg+xml")
    const root = doc.querySelector("svg")
    return {
      label: root?.getAttribute("aria-label"),
      accent: root?.style.getPropertyValue("--fig-accent"),
      paper: root?.style.getPropertyValue("--fig-paper"),
    }
  }, svg)
  expect(saved).toEqual({ label: "Bearing 055°", accent: "#ffda79", paper: "#123468" })
})
