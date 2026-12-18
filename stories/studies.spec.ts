import { expect, test, type Page } from "@playwright/test"

const studies = [
  ["turbofan-cutaway", "Turbofan, cut away", "Compression"],
  ["radial-engine", "Radial engine", "Second turn"],
  ["epicyclic-gears", "Epicyclic gear train", "Lifted apart"],
  ["ball-valve", "Ball valve, sectioned", "Cut to center"],
  ["geneva-drive", "Geneva drive", "First index"],
  ["universal-joint", "Universal joint", "Bent 42°"],
  ["shadow-study", "Shadow study", "Noon"],
  ["chip-package", "Chip package", "Apart"],
  ["convolution", "Convolution", "Middle"],
  ["hopf-fibration", "Hopf fibration", "Rising"],
  ["dipole-field", "Dipole field", "Quarter turn"],
  ["camera-stage", "Camera stage", "Push in"],
  ["bezel-macro", "Bezel, macro", "Far focus"],
  ["deadbeat-escapement", "Deadbeat escapement", "Halfway"],
  ["strain-wave-gear", "Strain wave gear", "Half turn"],
  ["walking-linkage", "Walking linkage", "Lift"],
  ["transfer-orbit", "Transfer to Mars", "Coast"],
  ["fresnel-lens", "Fresnel lens", "Raise"],
  ["phased-array", "Phased array", "Right"],
  ["status-lamp", "Status lamp", "Adjust"],
  ["marine-chronometer", "Marine chronometer", "At sea"],
  ["hydraulic-manifold", "Hydraulic manifold, sectioned", "Through the axes"],
  ["four-hands", "Four hands", "Faded with depth"],
] as const
const interactive = ["two-silhouettes", "moire-dial", "ordinal-ruler", "possible-paths"]
const open = async (page: Page, id: string) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(`/iframe.html?viewMode=story&id=studies--${id}&globals=material:ink`)
}

for (const [id, title, chapter] of studies) {
  test(`${title} holds still until a chapter or the timeline moves it, and fits a phone`, async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    // Chromium reports malformed path data here and then draws nothing.
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.setViewportSize({ width: 375, height: 720 })
    await open(page, id)
    const graphic = page.getByRole("img", { name: title })
    const slider = page.getByRole("slider", { name: "Timeline" })
    await expect(slider).toHaveValue("1")
    const end = await graphic.innerHTML()
    await page.getByRole("button", { name: chapter, exact: false }).click()
    await expect(page.getByRole("button", { name: chapter })).toHaveAttribute(
      "aria-current",
      "step",
    )
    const middle = await graphic.innerHTML()
    expect(middle).not.toEqual(end)
    expect(end + middle).not.toMatch(/NaN|Infinity|undefined/)
    await slider.press("End")
    expect(await graphic.innerHTML()).toEqual(end)
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
    expect(errors).toEqual([])
  })
}

test("a solid drawing turns by key and by drag, and Escape puts it back", async ({ page }) => {
  await open(page, "ball-valve")
  const graphic = page.getByRole("img", { name: "Ball valve, sectioned" })
  const stage = page.getByRole("application", { name: "Turn the drawing with the arrow keys" })
  const start = await graphic.innerHTML()
  await stage.press("ArrowRight")
  await expect.poll(() => graphic.innerHTML()).not.toEqual(start)
  await stage.press("Escape")
  await expect.poll(() => graphic.innerHTML()).toEqual(start)
  const box = (await stage.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 30, { steps: 4 })
  await page.mouse.up()
  const turned = await graphic.innerHTML()
  expect(turned).not.toEqual(start)
  await page.mouse.move(box.x + 20, box.y + 20)
  expect(await graphic.innerHTML()).toEqual(turned)
  await stage.dblclick()
  await expect.poll(() => graphic.innerHTML()).toEqual(start)
})

test("a looping mechanism plays on past its last frame", async ({ page }) => {
  await page.goto("/iframe.html?viewMode=story&id=studies--walking-linkage")
  const slider = page.getByRole("slider", { name: "Timeline" })
  await expect(page.getByRole("checkbox", { name: "Loop" })).toBeChecked()
  await slider.fill("0.97")
  await page.getByRole("button", { name: "Play", exact: true }).click()
  await expect.poll(async () => Number(await slider.inputValue())).toBeLessThan(0.5)
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible()
})

test("the index sheet shows every study and opens each one", async ({ page }) => {
  await page.goto("/iframe.html?viewMode=story&id=studies--index-sheet")
  const links = page.getByRole("listitem").getByRole("link")
  await expect(links).toHaveCount(studies.length + interactive.length)
  const hrefs = await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")))
  expect(hrefs).toEqual(
    [...studies.map(([id]) => id), ...interactive].map((id) => `./?path=/story/studies--${id}`),
  )
  await page.getByRole("link", { name: "Strain wave gear" }).click()
  await expect(
    page
      .frameLocator("#storybook-preview-iframe")
      .getByRole("heading", { name: "Strain wave gear" }),
  ).toBeVisible()
})

test.describe("interactive studies", () => {
  test.use({ viewport: { width: 375, height: 720 }, hasTouch: true })
  test.afterEach(async ({ page }) => {
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
  })

  test("carving leaves both shadows intact at the minimum", async ({ page }) => {
    await open(page, "two-silhouettes")
    const slider = page.getByRole("slider", { name: "Carve away cubes" })
    await slider.press("End")
    await expect(page.getByRole("img", { name: /193 cubes.* 0 changed cells/ })).toBeVisible()
    await expect(page.getByRole("status")).toContainText("1134 of 1327")
    await slider.press("Home")
    await expect(page.getByRole("img", { name: /1327 cubes.* 0 changed cells/ })).toBeVisible()
  })

  test("the moiré dial amplifies motion only while both sheets are stacked", async ({ page }) => {
    await open(page, "moire-dial")
    const slider = page.getByRole("slider", { name: "Turn upper sheet" })
    const status = page.getByRole("status")
    await expect(status).toContainText("30.00°")
    await slider.press("End")
    await expect(status).toContainText("120.00°")
    await page.getByRole("button", { name: "Lift top sheet" }).click()
    await expect(slider).toBeDisabled()
    await expect(page.getByRole("img", { name: /72 spiral grooves/ })).toBeVisible()
    await page.getByRole("button", { name: "Stack both" }).click()
    await slider.press("Home")
    await expect(status).toContainText("travel 0.00°")
  })

  test("stretching the first interval reverses the means with all six ranks fixed", async ({
    page,
  }) => {
    await open(page, "ordinal-ruler")
    const slider = page.getByRole("slider", { name: "Stretch first interval" })
    const status = page.getByRole("status")
    await expect(status).toContainText("The rings lead")
    await slider.fill("3")
    await expect(status).toContainText("An exact tie")
    const graphic = page.getByRole("img", { name: /Dot ranks/ })
    const box = (await graphic.boundingBox())!
    await page.mouse.move(box.x + box.width * 0.36, box.y + box.height * 0.6)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.6, { steps: 4 })
    await page.mouse.up()
    await expect(slider).toHaveValue("6")
    await expect(status).toContainText("dots now lead")
    await expect(
      page.getByRole("img", { name: /Dot ranks 2, 3, 7. Ring ranks 1, 5, 8/ }),
    ).toBeVisible()
    await expect(page.getByText("mean 9.00")).toBeVisible()
    await expect(page.getByText("mean 8.00")).toBeVisible()
    await page.getByRole("button", { name: "Ring 1 → 2" }).click()
    await expect(status).toContainText("Rings lead for every")
    await page.getByRole("button", { name: "Undo" }).click()
    await expect(status).toContainText("dots now lead")
  })

  test("knots require, exclude and release paths, including incompatible rules", async ({
    page,
  }) => {
    await open(page, "possible-paths")
    const status = page.getByRole("status")
    await expect(status).toContainText("524 of 924")
    await page.getByRole("button", { name: "Clear" }).click()
    await expect(status).toContainText("924 of 924")
    const center = page.getByRole("button", { name: /Step 6, level 0/ })
    await center.tap()
    await expect(status).toContainText("400 of 924")
    await center.press("Enter")
    await expect(status).toContainText("524 of 924")
    await center.press("Space")
    await expect(status).toContainText("924 of 924")
    await page.getByRole("button", { name: "Conflict" }).click()
    await expect(status).toContainText("No route survives")
    await page.getByRole("button", { name: /Step 8, level -4. Must pass/ }).click()
    await expect(status).toContainText("28 of 924")
    await page.getByRole("button", { name: "Clear" }).click()
    await page.getByRole("button", { name: /Step 6, level 6/ }).click()
    await expect(status).toContainText("One of 924")
  })
})
