import { expect, test } from "@playwright/test"

const scenes = [
  ["construction", "Compass construction", "Six circles"],
  ["calibration", "Dial calibration", "Response"],
  ["signal-delay", "Signal delay", "Separation"],
  ["exploded-view", "Optical assembly", "Separate"],
  ["inspection", "Curve inspection", "Inflection"],
  ["projection", "Trefoil projection", "Tilt"],
  ["sequence", "Fourier synthesis", "Third"],
] as const

for (const [id, title, chapter] of scenes) {
  test(
    title + " opens still with reduced motion and can be scrubbed in both directions",
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.setViewportSize({ width: 375, height: 720 })
      await page.goto("/iframe.html?viewMode=story&id=animation--" + id + "&globals=material:ink")
      const graphic = page.getByRole("img", { name: title })
      const slider = page.getByRole("slider", { name: "Timeline" })
      await expect(page.getByRole("button", { name: "Replay" })).toBeVisible()
      await expect(slider).toHaveValue("1")
      const end = await graphic.innerHTML()
      const button = page.getByRole("button", { name: chapter })
      await button.click()
      await expect(button).toHaveAttribute("aria-current", "step")
      expect(await graphic.innerHTML()).not.toEqual(end)
      await slider.press("Home")
      await expect(slider).toHaveValue("0")
      await slider.press("End")
      await expect(slider).toHaveValue("1")
      expect(await graphic.innerHTML()).toEqual(end)
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
    },
  )
}

test("the dial plays, pauses, loops from a scrubbed time and replays", async ({ page }) => {
  await page.goto("/iframe.html?viewMode=story&id=animation--calibration")
  const slider = page.getByRole("slider", { name: "Timeline" })
  const pause = page.getByRole("button", { name: "Pause" })
  const play = page.getByRole("button", { name: "Play", exact: true })
  const time = async () => Number(await slider.inputValue())
  await expect.poll(time).toBeGreaterThan(0)
  await pause.click()
  await expect(play).toBeVisible()
  await slider.fill("0.97")
  await page.getByRole("checkbox", { name: "Loop" }).check()
  await play.click()
  await expect.poll(time).toBeLessThan(0.5)
  await page.getByRole("checkbox", { name: "Loop" }).uncheck()
  await slider.fill("0.98")
  await expect(play).toBeVisible()
  await expect(slider).toHaveValue("0.98")
  await play.click()
  await page.getByRole("button", { name: "Replay" }).click()
  await expect(pause).toBeVisible()
  await expect.poll(time).toBeLessThan(0.5)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(play).toBeVisible()
})
