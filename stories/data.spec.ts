import { expect, test } from "@playwright/test"

const ids = [
  "temperature-turned",
  "pulsar",
  "tidal-drum",
  "relief",
  "periodic-table",
  "discovery",
  "keeling-curve",
  "quartet",
  "march",
]

test("the data index opens the temperature film and links every sheet", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/iframe.html?viewMode=story&id=data--index-sheet")
  const links = page.getByRole("listitem").getByRole("link")
  await expect(links).toHaveCount(ids.length + 1)
  expect(await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")))).toEqual(
    [...ids, "find-the-tidal-day"].map((id) => `./?path=/story/data--${id}`),
  )
  await page.getByRole("link", { name: /Global temperature/ }).click()
  const film = page.frameLocator("#storybook-preview-iframe")
  await expect(film.getByRole("heading", { name: "Global temperature, turned" })).toBeVisible()
  await film.getByRole("button", { name: /Cut the stock/ }).click()
  await expect(film.getByRole("img", { name: "Global temperature, turned" })).toContainText(
    "Year at the tool",
  )
})

for (const id of ids) {
  test(`${id} opens on a still and lets readers inspect each chapter on a phone`, async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.setViewportSize({ width: 375, height: 720 })
    await page.goto(`/iframe.html?viewMode=story&id=data--${id}&globals=material:ink`)
    const slider = page.getByRole("slider", { name: "Timeline" })
    await expect(slider).toHaveValue("1")
    const graphic = page.getByRole("article").getByRole("img")
    const end = await graphic.innerHTML()
    const chapters = page.getByRole("group", { name: "Chapters" }).getByRole("button")
    await chapters.nth(1).click()
    await expect.poll(() => graphic.innerHTML()).not.toEqual(end)
    /* oxlint-disable no-await-in-loop -- Each click changes the same drawing. */
    for (const chapter of await chapters.all()) {
      await chapter.click()
      await expect(chapter).toHaveAttribute("aria-current", "step")
      expect(await graphic.innerHTML()).not.toMatch(/NaN|Infinity|undefined/)
    }
    /* oxlint-enable no-await-in-loop */
    await slider.press("End")
    await expect.poll(() => graphic.innerHTML()).toEqual(end)
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
    expect(errors).toEqual([])
  })
}

test("the tidal drum reverses its drift on opposite sides of the best fit", async ({ page }) => {
  await page.goto("/iframe.html?viewMode=story&id=data--find-the-tidal-day")
  const adjust = page.getByRole("slider", { name: "Hours per turn" })
  const drift = page.getByRole("status")
  await adjust.press("Home")
  await expect(drift).toContainText("later")
  await adjust.fill("1490")
  await expect(drift).toContainText("straightest")
  await adjust.press("ArrowRight")
  await expect(drift).toContainText("earlier")
})
