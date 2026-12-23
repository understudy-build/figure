import { expect, test, type Locator } from "@playwright/test"

async function middle(target: Locator): Promise<[x: number, y: number]> {
  const box = await target.boundingBox()
  if (!box) throw new Error("Missing part")
  return [box.x + box.width / 2, box.y + box.height / 2]
}

test("a dragged part follows the pointer in a letterboxed drawing and brings its pipe", async ({
  page,
}) => {
  await page.goto("/iframe.html?viewMode=story&id=interaction--drag")
  const plant = page.getByRole("img", { name: "Pump, filter and tank on one pipe" })
  const filter = plant.getByText("filter")
  const pipe = plant.locator("path")
  const [x, y] = await middle(filter)
  // Take hold off the middle, and leave the drawing's edge and come back on the way.
  await page.mouse.move(x + 20, y + 5)
  await page.mouse.down()
  await page.mouse.move(x + 20, 2, { steps: 4 })
  await page.mouse.move(x - 60, y - 95, { steps: 4 })
  await expect.poll(async () => (await middle(filter))[0]).toBeCloseTo(x - 80, 0)
  await expect.poll(async () => (await middle(filter))[1]).toBeCloseTo(y - 100, 0)
  await expect(pipe).not.toHaveAttribute("d", "M90 60L260 130L430 60")
  await page.mouse.up()
  const dropped = await middle(filter)
  await page.mouse.move(x + 100, y)
  expect(await middle(filter)).toEqual(dropped)
})

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 400 } })
  test("a finger drags a part without scrolling the page", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=interaction--drag")
    const filter = page.getByRole("img").getByText("filter")
    const [x, y] = await middle(filter)
    const client = await page.context().newCDPSession(page)
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    const move = (step: number) =>
      client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - step }],
      })
    // Chromium decides on a scroll after the first moves, and cancels the pointer if it does.
    await move(20)
    await move(40)
    await move(60)
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await expect.poll(async () => (await middle(filter))[1]).toBeCloseTo(y - 60, 0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})

test("a focusable part is reachable, answers the keyboard and keeps its focus", async ({
  page,
}) => {
  await page.goto("/iframe.html?viewMode=story&id=interaction--press")
  const valve = page
    .getByRole("group", { name: "Supply line" })
    .getByRole("button", { name: "Supply valve open" })
  await expect(valve).toHaveAttribute("aria-pressed", "false")
  await page.keyboard.press("Tab")
  await expect(valve).toBeFocused()
  await page.keyboard.press("Space")
  await expect(valve).toHaveAttribute("aria-pressed", "true")
  await expect(valve).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(valve).toHaveAttribute("aria-pressed", "false")
  await valve.click()
  await expect(valve).toHaveAttribute("aria-pressed", "true")
})
