import { ControlsPage } from "./ControlsPage.mjs";

export class DensityPage extends ControlsPage {
  constructor(page, info) {
    super(page, info);
    this.adaptive = this.page.getByTestId("controls-adaptive");
    this.adaptiveAction = this.healable.getByTestId("controls-adaptive");
    this.particleHud = this.page.getByTestId("hud-particles");
    this.density = Object.fromEntries(["subtle", "dense", "galaxy"].map(k => [k, this.healable.getByTestId("density-" + k)]));
  }

  async setDensity(key) { await this.density[key].click(); }
  async toggleAdaptive() { await this.adaptiveAction.click(); }

  async effective() {
    return this.page.evaluate(() => window.__visualizerGetEffectiveParticles());
  }

  async simulateSlowFrames() {
    await this.page.addInitScript(() => {
      const original = window.requestAnimationFrame.bind(window);
      let offset = 0;
      window.__slowFrames = false;
      window.requestAnimationFrame = callback => original(timestamp => {
        if (window.__slowFrames) offset += 30;
        callback(timestamp + offset);
      });
    });
  }

  async setSlow(slow) {
    await this.page.evaluate(value => { window.__slowFrames = value; }, slow);
  }

  async sliderShape() {
    const slider = this.controlFields.pcount.main;
    return {
      min: await slider.getAttribute("min"),
      max: await slider.getAttribute("max"),
      step: await slider.getAttribute("step"),
      value: await slider.inputValue(),
    };
  }
}
