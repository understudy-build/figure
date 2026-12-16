import { expect, test } from "@playwright/test"

for (const name of ["react", "solid", "svelte", "vue"]) {
  test(name + " updates a single SVG when its component state changes", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=frameworks--" + name)
    const graphic = page.getByRole("img")
    await expect(graphic).toHaveAccessibleName("Signal delayed by 48 ms")
    const slider = page.getByRole("slider", { name: "Delay" })
    await slider.press("End")
    await expect(graphic).toHaveAccessibleName("Signal delayed by 96 ms")
    await expect(graphic.getByText("96 ms", { exact: true })).toBeVisible()
    const checkbox = page.getByRole("checkbox", { name: "Blueprint" })
    const peak = graphic.locator("[clip-path] circle")
    await checkbox.check()
    await expect(graphic).toHaveCSS("background-color", "rgb(18, 52, 104)")
    await expect(graphic.locator("line").first()).toHaveCSS("opacity", "0.22")
    await expect(peak).toHaveCSS("fill", "rgb(255, 218, 121)")
    await expect(peak).toHaveAttribute("cx", "556")
    await checkbox.uncheck()
    await expect(graphic).toHaveCSS("background-color", "rgb(235, 234, 229)")
    await slider.press("Home")
    await expect(peak).toHaveAttribute("cx", "236")
    await expect(graphic).toHaveAccessibleName("Signal delayed by 16 ms")
    await expect(graphic.getByText("16 ms", { exact: true })).toBeVisible()
    await expect(slider).toBeFocused()
  })
}
