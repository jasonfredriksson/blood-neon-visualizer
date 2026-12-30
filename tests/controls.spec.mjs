import { test, expect } from "./fixtures.mjs";
import { ControlsPage } from "./pages/ControlsPage.mjs";
import { PARAMS, defaults, display } from "../web/params.js";

const index = (key) => PARAMS.findIndex(p => p.key === key);
const numericDefaults = () => PARAMS.map(p => Math.fround(p.def));

function urlValues(url) {
  const q = new URL(url).searchParams;
  return Object.fromEntries(PARAMS.map(p => [p.key, q.get(p.key)]));
}

test.describe("Live visualizer controls", () => {
  test("opens and closes with the keyboard", async ({ healablePage }) => {
    const viz = new ControlsPage(healablePage);
    await viz.goto();
    await expect(viz.panel).toBeHidden();
    await viz.toggleControlsWithKeyboard();
    await expect(viz.panel).toBeVisible();
    await expect(viz.panelToggle).toHaveAttribute("aria-expanded", "true");
    for (const p of PARAMS) await expect(viz.controlFields[p.key].main).toBeVisible();
    await viz.escapeControls();
    await expect(viz.panel).toBeHidden();
    await expect(viz.panelToggle).toBeFocused();
  });

  test("slider changes reach both WASM engines and change the image", async ({ healablePage }) => {
    const viz = new ControlsPage(healablePage);
    await viz.goto();
    await viz.openControls();
    await viz.setSlider("bass", 2);
    await viz.setSlider("glow", 1.5);
    await viz.setSlider("rings", 6);
    await viz.setSlider("particles", 20);
    await viz.setSlider("bars", 32);
    await viz.setSlider("threshold", 0.8);
    await viz.setSlider("motion", 0.5);
    await viz.pressSlider("bass", "ArrowRight");
    await viz.toggle("grid");
    await viz.choose("title", 2);
    await viz.choose("palette", 1);

    let values = await viz.wasmValues();
    expect(values[index("bass")]).toBeCloseTo(2.05);
    expect(values[index("glow")]).toBeCloseTo(1.5);
    expect(values[index("rings")]).toBe(6);
    expect(values[index("particles")]).toBe(20);
    expect(values[index("bars")]).toBe(32);
    expect(values[index("threshold")]).toBeCloseTo(0.8);
    expect(values[index("motion")]).toBeCloseTo(0.5);
    expect(values[index("grid")]).toBe(0);
    expect(values[index("title")]).toBe(2);
    await expect(viz.titleModeSelect).toHaveValue("2");
    expect((await viz.frameHash()).lime).toBeGreaterThan(100);

    await viz.switchToRust();
    expect(await viz.wasmValues()).toEqual(values);
    expect((await viz.frameHash()).lime).toBeGreaterThan(100);
    await viz.setSlider("rings", 3);
    await viz.switchToBlood();
    values = await viz.wasmValues();
    expect(values[index("rings")]).toBe(3);
  });

  test("a shared URL restores the same preset", async ({ healablePage, browser }) => {
    const viz = new ControlsPage(healablePage);
    await viz.goto("?engine=rust");
    await viz.openControls();
    await viz.setSlider("glow", 1.25);
    await viz.setSlider("bars", 96);
    await viz.choose("palette", 2);
    const before = await viz.wasmValues();
    const shared = viz.currentUrl();
    expect(new URL(shared).searchParams.get("engine")).toBe("rust");

    const context = await browser.newContext({ baseURL: new URL(shared).origin });
    const otherPage = await context.newPage();
    const other = new ControlsPage(otherPage);
    await other.openUrl(shared);
    await other.openControls();
    expect(await other.wasmValues()).toEqual(before);
    await expect(other.controlFields.bars.main).toHaveValue("96");
    await expect(other.controlFields.palette.main).toHaveValue("2");
    await expect(other.hudEngine).toContainText("Rust");
    await context.close();
  });

  test("invalid and out-of-range inputs and URL values are corrected or explained", async ({ healablePage }) => {
    const viz = new ControlsPage(healablePage);
    await viz.goto("?bass=99&rings=-4&glow=hello&palette=42&grid=7");
    await expect(viz.panel).toBeVisible();
    let values = await viz.wasmValues();
    expect(values[index("bass")]).toBe(3);
    expect(values[index("rings")]).toBe(0);
    expect(values[index("glow")]).toBe(1);
    expect(values[index("palette")]).toBe(0);
    expect(values[index("grid")]).toBe(1);
    await expect(viz.controlFields.glow.error).toContainText("Invalid URL value");

    await viz.typeValue("bars", 500);
    await expect(viz.controlFields.bars.exact).toHaveValue("128");
    await expect(viz.controlFields.bars.error).toContainText("Limited to 8–128");
    await viz.typeValue("motion", "fast");
    await expect(viz.controlFields.motion.error).toContainText("Enter a number from 0 to 3");
    await expect(viz.controlFields.motion.exact).toHaveAttribute("aria-invalid", "true");
    values = await viz.wasmValues();
    expect(values[index("bars")]).toBe(128);
    expect(values[index("motion")]).toBe(1);
    await viz.typeValue("motion", "1.5");
    await expect(viz.controlFields.motion.error).toBeHidden();
  });

  test("randomize creates a valid preset and reset restores defaults", async ({ healablePage }) => {
    const viz = new ControlsPage(healablePage);
    await viz.goto();
    await viz.openControls();
    await viz.randomizeControls();
    const values = await viz.wasmValues();
    expect(values).not.toEqual(numericDefaults());
    PARAMS.forEach((p, i) => {
      expect(Number.isFinite(values[i])).toBeTruthy();
      expect(values[i]).toBeGreaterThanOrEqual(p.min - 1e-5);
      expect(values[i]).toBeLessThanOrEqual(p.max + 1e-5);
    });
    for (const p of PARAMS) {
      const saved = urlValues(viz.currentUrl())[p.key];
      expect(saved).not.toBeNull();
      const decoded = p.color ? parseInt(saved.slice(1), 16) : Number(saved);
      expect(Math.fround(decoded)).toBe(values[index(p.key)]);
    }

    await viz.resetControls();
    expect(await viz.wasmValues()).toEqual(numericDefaults());
    const d = defaults();
    expect(urlValues(viz.currentUrl())).toEqual(Object.fromEntries(PARAMS.map(p => [p.key, display(p, d[p.key])])));
    await expect(viz.controlFields.grid.main).toBeChecked();
  });
});
