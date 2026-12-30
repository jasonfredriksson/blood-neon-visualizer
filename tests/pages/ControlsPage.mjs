import { VisualizerPage } from "./VisualizerPage.mjs";
import { PARAMS } from "../../web/params.js";
import { countToSlider, sliderToCount, SLIDER_STEPS } from "../../web/quality.js";

export class ControlsPage extends VisualizerPage {
  constructor(page, testInfo) {
    super(page, testInfo);
    this.panel = this.page.getByTestId("controls-panel");
    this.panelToggle = this.page.getByTestId("btn-controls");
    this.panelToggleAction = this.healable.getByTestId("btn-controls");
    this.controlFields = Object.fromEntries(PARAMS.map(p => [p.key, {
      main: this.page.getByTestId("controls-" + p.key),
      exact: this.page.getByTestId("controls-" + p.key + (p.color ? "-hex" : "-value")),
      error: this.page.getByTestId("controls-error-" + p.key),
      action: this.healable.getByTestId("controls-" + p.key),
      exactAction: this.healable.getByTestId("controls-" + p.key + (p.color ? "-hex" : "-value")),
    }]));
    this.resetAction = this.healable.getByTestId("controls-reset");
    this.randomizeAction = this.healable.getByTestId("controls-randomize");
    this.closeAction = this.healable.getByTestId("controls-close");
  }

  async openControls() {
    if (!(await this.panel.isVisible())) await this.panelToggleAction.click();
  }

  async toggleControlsWithKeyboard() {
    await this.panelToggle.focus();
    await this.page.keyboard.press("Enter");
  }

  async setSlider(key, value) {
    const p = PARAMS.find(x => x.key === key);
    let position = Number(value);
    if (p && p.log) {
      // Choose the closest representable logarithmic slider position.
      const center = countToSlider(position, p.max);
      let best = center;
      for (let t = Math.max(0, center - 12); t <= Math.min(SLIDER_STEPS, center + 12); t++) {
        if (Math.abs(sliderToCount(t, p.max) - Number(value)) < Math.abs(sliderToCount(best, p.max) - Number(value))) best = t;
      }
      position = best;
    }
    await this.controlFields[key].action.fill(String(position));
  }

  async pressSlider(key, keyboardKey) {
    await this.controlFields[key].main.focus();
    await this.page.keyboard.press(keyboardKey);
  }

  async choose(key, value) {
    await this.controlFields[key].action.selectOption(String(value));
  }

  async toggle(key) {
    await this.controlFields[key].action.click();
  }

  async typeValue(key, value) {
    await this.controlFields[key].exactAction.fill(String(value));
    await this.page.keyboard.press("Tab");
  }

  async setColor(key, value) {
    await this.controlFields[key].action.fill(value);
  }

  async resetControls() { await this.resetAction.click(); }
  async randomizeControls() { await this.randomizeAction.click(); }
  async escapeControls() {
    await this.controlFields.bass.main.focus();
    await this.page.keyboard.press("Escape");
  }

  currentUrl() { return this.page.url(); }

  async openUrl(url) {
    const u = new URL(url);
    await this.goto(u.search);
  }

  async wasmValues() {
    return this.page.evaluate((count) => Array.from({ length: count }, (_, i) => window.__visualizerGetParam(i)), PARAMS.length);
  }

  async frameHash() {
    await this.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    return this.page.evaluate(() => {
      const c = document.querySelector("canvas");
      const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let lime = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i + 1] > 140 && data[i] > 60 && data[i + 2] < 90) lime++;
      }
      return { lime };
    });
  }
}
