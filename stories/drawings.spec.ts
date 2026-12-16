import { expect, test } from "@playwright/test"

const scenes = [
  ["examples--rotary-encoder", "Rotation", "63°", "Rotary encoder at 63 degrees"],
  ["primitives--dimensions", "Diameter", "258 mm", "Circular flange, diameter 258 mm"],
  ["primitives--magnifier", "Sample", "454", "Signal detail at sample 454"],
  ["primitives--scales", "Intervals", "61", "61 intervals on a circle and a line"],
  ["primitives--projection", "Azimuth", "33°", "Parallel projection rotated 33 degrees"],
] as const

for (const [id, control, value, description] of scenes) {
  test(control + " changes the drawing and its serialized SVG", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=" + id)
    const slider = page.getByRole("slider", { name: control })
    await page.getByText("SVG source", { exact: true }).click()
    await slider.press("ArrowRight")
    await expect(page.getByRole("status")).toHaveText(value)
    await expect(page.getByRole("img", { name: description })).toBeVisible()
    await expect(page.getByRole("region", { name: "SVG markup" })).toContainText(
      'aria-label="' + description + '"',
    )
  })
}

test("the ink view keeps all five textures accessible on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 })
  await page.goto("/iframe.html?viewMode=story&id=examples--mip-pyramid&globals=material:ink")
  await expect(page.getByRole("main")).toHaveAttribute("data-material", "ink")
  await page.getByRole("slider", { name: "Separation" }).press("Home")
  await expect(page.getByRole("status")).toHaveText("0")
  await expect(page.getByText("120 × 67", { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
})

test("the source is valid standalone SVG and matches the live dial", async ({ page }) => {
  await page.goto("/iframe.html?viewMode=story&id=examples--rotary-encoder")
  await page.getByText("SVG source", { exact: true }).click()
  const source = page.getByRole("region", { name: "SVG markup" })
  await expect(source).toContainText("<svg")
  const result = await source.evaluate((el) => {
    const xml = new DOMParser().parseFromString(el.textContent, "image/svg+xml")
    return {
      namespace: xml.documentElement.namespaceURI,
      matches:
        xml.querySelectorAll("path").length === document.querySelectorAll("figure path").length,
      clip: xml.querySelector("clipPath")?.id,
    }
  })
  expect(result).toEqual({
    namespace: "http://www.w3.org/2000/svg",
    matches: true,
    clip: "graduations",
  })
})
