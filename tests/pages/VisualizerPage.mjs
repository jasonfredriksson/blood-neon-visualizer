import { createHealablePage } from "playwright-self-healing";

/**
 * Page Object for the Blood Neon Music Visualizer demo.
 * All locators live here (using PSH HealablePage for interactions and Playwright locators for assertions);
 * all assertions live in test specs.
 */
export class VisualizerPage {
  constructor(page, testInfo) {
    this.page = page;
    this.healable = createHealablePage(page, {
      testName: testInfo?.title,
      testFile: testInfo?.file,
    });

    // Assertion locators (Playwright Locator — never heal assertions!)
    this.canvas = page.getByTestId("visualizer-canvas");
    this.playButton = page.getByTestId("btn-play");
    this.bloodEngineButton = page.getByTestId("btn-engine-blood");
    this.rustEngineButton = page.getByTestId("btn-engine-rust");
    this.titleModeSelect = page.getByTestId("select-title-mode");
    this.hudEngine = page.getByTestId("hud-engine");
    this.hudWasmSize = page.getByTestId("hud-wasm-size");
    this.hudFps = page.getByTestId("hud-fps");
    this.hudFrameMs = page.getByTestId("hud-frame-ms");
    this.hudBeats = page.getByTestId("hud-beats");
    this.trackCredit = page.getByTestId("track-credit");

    // Healable action locators (PSH heals actions/locators, never assertions!)
    this.playAction = this.healable.getByTestId("btn-play");
    this.bloodAction = this.healable.getByTestId("btn-engine-blood");
    this.rustAction = this.healable.getByTestId("btn-engine-rust");
    this.titleSelectAction = this.healable.getByTestId("select-title-mode");
  }

  async goto(query = "") {
    await this.healable.goto("/" + query);
    await this.page.waitForFunction(() => window.__VISUALIZER_READY__ === true);
    await this.page.waitForTimeout(450);
  }

  async switchToRust() {
    await this.rustAction.click();
    await this.page.waitForFunction(() => window.__VISUALIZER_ENGINE__ === "rust");
    await this.page.waitForTimeout(450);
  }

  async switchToBlood() {
    await this.bloodAction.click();
    await this.page.waitForFunction(() => window.__VISUALIZER_ENGINE__ === "blood");
    await this.page.waitForTimeout(450);
  }

  async setTitleMode(mode) {
    await this.titleSelectAction.selectOption(String(mode));
    await this.page.waitForTimeout(300);
  }

  async clickPlay() {
    await this.playAction.click();
    await this.page.waitForTimeout(300);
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
}
