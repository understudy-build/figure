import { expect, test } from "@playwright/test"

const story = "/iframe.html?viewMode=story&id=animation--orbit"

test("dragging exposes the back of the cube and reset restores the original faces", async ({
  page,
}) => {
  await page.goto(story)
  const cube = page.getByRole("img", { name: "3D instrument cube" })
  const vent = cube.getByText("FIG. 015")
  const meter = cube.getByText("0 — 100")
  await expect(vent).toBeVisible()
  const bounds = await cube.boundingBox()
  if (!bounds) throw new Error("Missing instrument cube")
  const { x, y, width, height } = bounds
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.9, y + height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(meter).toBeVisible()
  await expect(vent).not.toBeVisible()
  await page.getByRole("button", { name: "Reset" }).click()
  await expect(vent).toBeVisible()
})

test("keyboard controls constrain movement, spin and reset the view", async ({ page }) => {
  await page.goto(story)
  const stage = page.getByRole("group", { name: "Cube controls" })
  await stage.press("Shift+ArrowRight")
  await expect(stage).toContainText("Δx 10 Δy 0")
  await page.getByRole("button", { name: "Y", exact: true }).click()
  await page.getByRole("button", { name: "Move" }).click()
  await stage.press("ArrowRight")
  await stage.press("ArrowUp")
  await expect(stage).toContainText("Δx 10 Δy -10")
  await stage.press("Home")
  await expect(stage).toContainText("Δx 0 Δy 0")
  await expect(page.getByRole("button", { name: "Free" })).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByRole("button", { name: "Rotate" })).toHaveAttribute("aria-pressed", "true")
  const label = stage.getByText("FIG. 015")
  const start = await label.boundingBox()
  await page.getByRole("button", { name: "Spin" }).click()
  await expect.poll(() => label.boundingBox()).not.toEqual(start)
  await page.getByRole("button", { name: "Reset" }).click()
  await expect.poll(() => label.boundingBox()).toEqual(start)
  await expect(page.getByRole("button", { name: "Spin" })).toHaveAttribute("aria-pressed", "false")
})

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 720 } })
  test("a finger can move the cube on a narrow screen without scrolling the page", async ({
    page,
  }) => {
    await page.goto(story + "&globals=material:ink")
    await page.getByRole("button", { name: "Move" }).tap()
    const cube = page.getByRole("img", { name: "3D instrument cube" })
    const bounds = await cube.boundingBox()
    if (!bounds) throw new Error("Missing instrument cube")
    const client = await page.context().newCDPSession(page)
    const x = bounds.x + bounds.width / 2
    const y = bounds.y + bounds.height / 2
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + bounds.width / 8, y: y + bounds.height / 12 }],
    })
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await expect(page.getByRole("group", { name: "Cube controls" })).toContainText("Δx 100 Δy 40")
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
  })
})
