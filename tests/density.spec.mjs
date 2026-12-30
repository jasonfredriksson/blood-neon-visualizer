import { test, expect } from "./fixtures.mjs";
import { DensityPage } from "./pages/DensityPage.mjs";
import { PARAMS } from "../web/params.js";

const idx = key => PARAMS.findIndex(p => p.key === key);

test.describe("High particle density", () => {
  test("logarithmic slider reaches 20000 and preserves existing presets", async ({ healablePage }) => {
    const viz = new DensityPage(healablePage);
    await viz.goto("?scene=1&shape=2&pcount=1600");
    await viz.openControls();
    expect((await viz.wasmValues())[idx("pcount")]).toBe(1600);
    await expect(viz.controlFields.pcount.exact).toHaveValue("1600");

    const slider = await viz.sliderShape();
    expect(Number(slider.value)).toBeGreaterThan(0);
    expect(Number(slider.value)).toBeLessThan(Number(slider.max));

    await viz.pressSlider("pcount", "End");
    expect((await viz.wasmValues())[idx("pcount")]).toBe(20000);
    await viz.pressSlider("pcount", "Home");
    expect((await viz.wasmValues())[idx("pcount")]).toBe(0);

    await viz.typeValue("pcount", 12345);
    expect((await viz.wasmValues())[idx("pcount")]).toBe(12345);
    await viz.typeValue("pcount", 30000);
    expect((await viz.wasmValues())[idx("pcount")]).toBe(20000);
    await expect(viz.controlFields.pcount.error).toContainText("Limited to 0–20000");

    await viz.switchToRust();
    expect((await viz.wasmValues())[idx("pcount")]).toBe(20000);
    await expect(viz.particleHud).toContainText("20,000");
    expect((await viz.sampleCanvasStats()).bright).toBeGreaterThan(20);
  });

  test("density presets set counts and enable a particle scene", async ({ healablePage }) => {
    const viz = new DensityPage(healablePage);
    await viz.goto();
    await viz.openControls();
    await viz.setDensity("galaxy");
    let values = await viz.wasmValues();
    expect(values[idx("pcount")]).toBe(20000);
    expect(values[idx("scene")]).toBe(1);
    expect(new URL(viz.currentUrl()).searchParams.get("pcount")).toBe("20000");
    await viz.setDensity("dense");
    expect(await viz.effective()).toBe(8000);
    await viz.setDensity("subtle");
    expect(await viz.effective()).toBe(1200);
    await viz.openUrl(viz.currentUrl());
    expect(await viz.effective()).toBe(1200);
  });

  test("adaptive quality reduces rendered particles on slow frames and can be disabled", async ({ healablePage }) => {
    test.setTimeout(45000);
    const viz = new DensityPage(healablePage);
    await viz.simulateSlowFrames();
    await viz.goto("?scene=1&pcount=20000");
    await viz.openControls();
    await expect(viz.adaptive).toBeChecked();
    expect(await viz.effective()).toBe(20000);

    await viz.setSlow(true);
    await expect.poll(() => viz.effective(), { timeout: 15000 }).toBeLessThan(20000);
    await expect(viz.particleHud).toHaveAttribute("data-reduced", "true");
    await expect(viz.particleHud).toContainText("/ 20,000 auto");
    expect(new URL(viz.currentUrl()).searchParams.get("pcount")).toBe("20000");

    await viz.toggleAdaptive();
    await expect(viz.adaptive).not.toBeChecked();
    expect(await viz.effective()).toBe(20000);
    await expect(viz.particleHud).toHaveText("20,000 fixed");
    expect(new URL(viz.currentUrl()).searchParams.get("adaptive")).toBe("0");

    await viz.switchToRust();
    expect(await viz.effective()).toBe(20000);
    await viz.openUrl(viz.currentUrl());
    await expect(viz.adaptive).not.toBeChecked();
    expect(await viz.effective()).toBe(20000);
  });
});
