import { expect, test } from "@playwright/test";

test("display and mono font variables resolve to the intended families", async ({ page }) => {
  await page.goto("/");

  const fonts = await page.evaluate(() => {
    const display = document.querySelector(".font-display");
    const mono = document.querySelector(".font-mono");
    if (!display || !mono) throw new Error("Font sample elements are missing");
    return {
      display: getComputedStyle(display).fontFamily,
      mono: getComputedStyle(mono).fontFamily,
    };
  });

  expect(fonts.display).toContain("Plus Jakarta Sans");
  expect(fonts.mono).toContain("JetBrains Mono");
});
