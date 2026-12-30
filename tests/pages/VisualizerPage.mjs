import { createHealablePage, HealablePage } from "playwright-self-healing";
import { BasePage } from "./BasePage.mjs";

/**
 * Page Object for the Blood Neon Music Visualizer demo.
 * All locators live here (using PSH HealablePage for interactions and Playwright locators for assertions);
 * all assertions live in test specs.
 */
export class VisualizerPage extends BasePage {
  /**
   * Pass the healablePage fixture. A raw Playwright Page is still accepted so
   * older callers keep working; it is wrapped in a HealablePage.
   */
  constructor(pageOrHealable, testInfo) {
    const healable =
      pageOrHealable instanceof HealablePage
        ? pageOrHealable
        : createHealablePage(pageOrHealable, {
            testName: testInfo?.title ?? 'page-object',
            testFile: testInfo?.file ?? 'page-object',
          });
    super(healable);
    this.healable = this.healablePage;

    // Assertion locators (Playwright Locator — never heal assertions!)
    this.canvas = this.page.getByTestId("visualizer-canvas");
    this.playButton = this.page.getByTestId("btn-play");
    this.bloodEngineButton = this.page.getByTestId("btn-engine-blood");
    this.rustEngineButton = this.page.getByTestId("btn-engine-rust");
    this.titleModeSelect = this.page.getByTestId("select-title-mode");
    this.hudEngine = this.page.getByTestId("hud-engine");
    this.hudWasmSize = this.page.getByTestId("hud-wasm-size");
    this.hudFps = this.page.getByTestId("hud-fps");
    this.hudFrameMs = this.page.getByTestId("hud-frame-ms");
    this.hudBeats = this.page.getByTestId("hud-beats");
    this.trackCredit = this.page.getByTestId("track-credit");

    // Healable action locators (PSH heals actions/locators, never assertions!)
    this.playAction = this.healable.getByTestId("btn-play");
    this.bloodAction = this.healable.getByTestId("btn-engine-blood");
    this.rustAction = this.healable.getByTestId("btn-engine-rust");
    this.titleSelectAction = this.healable.getByTestId("select-title-mode");
  }

  async goto(query = "") {
    await this.healable.goto("/" + query);
    await this.page.waitForFunction(() => window.__VISUALIZER_READY__ === true);
    await this.waitForFrames(4);
  }

  async switchToRust() {
    await this.rustAction.click();
    await this.page.waitForFunction(() => window.__VISUALIZER_ENGINE__ === "rust");
    await this.waitForFrames(4);
  }

  async switchToBlood() {
    await this.bloodAction.click();
    await this.page.waitForFunction(() => window.__VISUALIZER_ENGINE__ === "blood");
    await this.waitForFrames(4);
  }

  async setTitleMode(mode) {
    await this.titleSelectAction.selectOption(String(mode));
    await this.waitForFrames(3);
  }

  async clickPlay() {
    await this.playAction.click();
    await this.waitForFrames(3);
  }

  async pageWidths() {
    return await this.page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
  }

  async canvasBox() {
    return await this.canvas.boundingBox();
  }

  async sampleCanvasStats() {
    return await this.page.evaluate(() => {
      const c = document.querySelector('[data-testid="visualizer-canvas"]');
      const ctx = c.getContext("2d");
      const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
      let bright = 0;
      let crimson = 0;
      let cyan = 0;
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r > 180 || g > 180 || b > 200) bright++;
        if (r > 200 && g < 100 && b > 40) crimson++;
        if (r < 120 && g > 180 && b > 210) cyan++;
      }
      return { width, height, bright, crimson, cyan };
    });
  }

  /** Wait until the browser has painted the given number of animation frames. */
  async waitForFrames(count = 3) {
    await this.page.evaluate(
      (n) =>
        new Promise((resolve) => {
          const step = () => (n-- <= 0 ? resolve() : requestAnimationFrame(step));
          requestAnimationFrame(step);
        }),
      count,
    );
  }
}
