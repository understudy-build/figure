import { expect, test } from "@playwright/test"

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
