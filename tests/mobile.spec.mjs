import { test, expect } from "./fixtures.mjs";
import { VisualizerPage } from "./pages/VisualizerPage.mjs";

test.describe("Blood Neon Music Visualizer on a phone viewport", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("fits a 390px screen without horizontal overflow and keeps the main controls usable", async ({ healablePage }) => {
    const errors = [];
    healablePage.page.on("pageerror", (e) => errors.push(e.message));
    const viz = new VisualizerPage(healablePage);

    await test.step("Open the visualizer at 390px", async () => {
      await viz.goto();
      await expect(viz.canvas).toBeVisible();
    });

    await test.step("The page does not scroll sideways and the canvas stays inside the viewport", async () => {
      const widths = await viz.pageWidths();
      expect(widths.document).toBeLessThanOrEqual(390);
      expect(widths.body).toBeLessThanOrEqual(390);
      const box = await viz.canvasBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390.5);
    });

    await test.step("Play and engine controls are visible and switch the engine", async () => {
      await expect(viz.playButton).toBeVisible();
      await expect(viz.rustEngineButton).toBeVisible();
      await viz.switchToRust();
      await expect(viz.hudEngine).toContainText("Rust");
      const stats = await viz.sampleCanvasStats();
      expect(stats.bright).toBeGreaterThan(200);
    });

    expect(errors).toEqual([]);
  });
});
