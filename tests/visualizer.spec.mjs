import { test, expect } from "./fixtures.mjs";
import { VisualizerPage } from "./pages/VisualizerPage.mjs";

test.describe("Blood Neon Music Visualizer", () => {
  test("loads Blood WASM by default and renders neon crimson + cyan pixels", async ({ healablePage }) => {
    const errors = [];
    healablePage.page.on("pageerror", (e) => errors.push(e.message));

    const viz = new VisualizerPage(healablePage);
    await viz.goto();

    await expect(viz.canvas).toBeVisible();
    await expect(viz.hudEngine).toContainText("Blood");
    await expect(viz.hudWasmSize).toContainText("KB");
    await expect(viz.trackCredit).toContainText("Last Tango");
    await expect(viz.trackCredit).toContainText("Jason Fredriksson");

    const stats = await viz.sampleCanvasStats();
    expect(stats.width).toBe(960);
    expect(stats.height).toBe(540);
    expect(stats.bright).toBeGreaterThan(200);
    expect(stats.crimson).toBeGreaterThan(20);
    expect(stats.cyan).toBeGreaterThan(20);
    expect(errors).toEqual([]);
  });

  test("switches live between Blood WASM and Rust WASM engines", async ({ healablePage }) => {
    const viz = new VisualizerPage(healablePage);
    await viz.goto();

    await expect(viz.hudEngine).toContainText("Blood");
    await viz.switchToRust();
    await expect(viz.hudEngine).toContainText("Rust");

    const rustStats = await viz.sampleCanvasStats();
    expect(rustStats.bright).toBeGreaterThan(200);

    await viz.switchToBlood();
    await expect(viz.hudEngine).toContainText("Blood");
  });

  test("enables kinetic neon title card mode inside Blood WASM", async ({ healablePage }) => {
    const viz = new VisualizerPage(healablePage);
    await viz.goto();

    await viz.setTitleMode(1);
    const stats = await viz.sampleCanvasStats();
    expect(stats.bright).toBeGreaterThan(300);
    await expect(viz.titleModeSelect).toHaveValue("1");
  });

  test("play button toggles audio playback without runtime errors", async ({ healablePage }) => {
    const errors = [];
    healablePage.page.on("pageerror", (e) => errors.push(e.message));

    const viz = new VisualizerPage(healablePage);
    await viz.goto();
    await viz.clickPlay();

    await expect(viz.playButton).toBeVisible();
    expect(errors).toEqual([]);
  });
});
