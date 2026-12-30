// Adaptive particle quality. The requested count in the controls and URL never changes.
export const PARTICLE_COUNT_ID = 16;
export const SLIDER_STEPS = 1000;

export function countToSlider(count, max) {
  if (count <= 0) return 0;
  if (count >= max) return SLIDER_STEPS;
  return Math.round(SLIDER_STEPS * Math.log((count + 50) / 50) / Math.log((max + 50) / 50));
}

export function sliderToCount(position, max) {
  const p = Number(position);
  if (p <= 0) return 0;
  if (p >= SLIDER_STEPS) return max;
  const n = 50 * Math.pow((max + 50) / 50, p / SLIDER_STEPS) - 50;
  const step = n < 1000 ? 10 : n < 5000 ? 50 : 100;
  return Math.min(max, Math.max(0, Math.round(n / step) * step));
}

export class AdaptiveQuality {
  constructor(controls) {
    this.controls = controls;
    this.scale = 1;
    this.engine = null;
    this.requested = controls.values.pcount;
    this.scene = controls.values.scene;
    const adaptiveParam = new URLSearchParams(location.search).get("adaptive");
    this.enabled = adaptiveParam !== "0";
    this.urlError = adaptiveParam !== null && adaptiveParam !== "0" && adaptiveParam !== "1";
    this.clearWindow();

    this.hud = document.querySelector('[data-testid="hud-particles"]');
    const group = controls.group("Particle system");
    const make = (tag, attrs, text = "") => {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") n.className = v;
        else n.setAttribute(k, v);
      }
      if (text) n.textContent = text;
      return n;
    };
    const row = make("div", { class: "param-row param-toggle", "data-testid": "controls-row-adaptive", title: "Reduce the number of rendered particles when the frame rate drops below 50 FPS." });
    this.toggle = make("input", { id: "param-adaptive", type: "checkbox", role: "switch", "data-testid": "controls-adaptive", "aria-describedby": "param-adaptive-help param-adaptive-error", "title": "On: lower particle count below 50 FPS. Off: always render the requested count." });
    this.toggle.checked = this.enabled;
    row.append(
      make("label", { for: "param-adaptive" }, "Adaptive particle quality"),
      this.toggle,
      make("div", { id: "param-adaptive-error", class: "param-error", role: "alert", "data-testid": "controls-error-adaptive" }),
      make("div", { id: "param-adaptive-help", class: "param-help" }, "Temporarily lowers the rendered particle count below 50 FPS and restores it when frames are smooth. Does not change your saved count.")
    );

    const density = make("div", { class: "param-row", "data-testid": "controls-row-density" });
    density.append(make("div", { class: "density-label" }, "Particle density"));
    const actions = make("div", { class: "density-actions" });
    for (const [key, label, count] of [["subtle", "Subtle", 1200], ["dense", "Dense", 8000], ["galaxy", "Galaxy", 20000]]) {
      const b = make("button", { type: "button", class: "btn btn-chip", "data-testid": "density-" + key, title: "Show " + count.toLocaleString("en-US") + " particles" }, label);
      b.addEventListener("click", () => {
        const v = controls.values;
        v.pcount = count;
        if (v.scene === 0) v.scene = 1;
        if (key === "galaxy" && v.scene === 1) v.shape = 3;
        controls.showMessage("pcount", "");
        controls.status.textContent = label + " density: " + count.toLocaleString("en-US") + " particles.";
        controls.changed();
      });
      actions.append(b);
    }
    density.append(actions);
    group.prepend(density);
    group.append(row);

    this.error = row.querySelector('[data-testid="controls-error-adaptive"]');
    if (this.urlError) this.error.textContent = "Invalid URL value for adaptive quality. Using on. Choose on (1) or off (0).";
    this.toggle.addEventListener("change", () => this.setEnabled(this.toggle.checked));
    window.addEventListener("popstate", () => {
      this.setEnabled(new URLSearchParams(location.search).get("adaptive") !== "0", false);
    });
    controls.persistExtra = (url) => {
      if (this.enabled) url.searchParams.delete("adaptive");
      else url.searchParams.set("adaptive", "0");
    };
    controls.afterApply = (e, ptr, len) => this.afterApply(e, ptr, len);
    this.updateHud();
  }

  clearWindow() {
    this.elapsed = 0;
    this.frames = 0;
    this.slowWindows = 0;
    this.goodWindows = 0;
    this.warmup = 1000;
  }

  effective() {
    const requested = this.controls.values.pcount;
    if (!this.enabled) return requested;
    return Math.min(requested, Math.round(requested * this.scale));
  }

  writeEngine() {
    if (!this.engine) return;
    const { e, ptr, len } = this.engine;
    e.set_param(ptr, len, PARTICLE_COUNT_ID, this.effective());
    this.updateHud();
  }

  afterApply(e, ptr, len) {
    const engineChanged = !this.engine || this.engine.e !== e;
    this.engine = { e, ptr, len };
    const v = this.controls.values;
    if (engineChanged || v.pcount !== this.requested || v.scene !== this.scene) {
      this.requested = v.pcount;
      this.scene = v.scene;
      this.scale = 1;
      this.clearWindow();
    }
    this.writeEngine();
  }

  setEnabled(enabled, persist = true) {
    this.enabled = enabled;
    this.error.textContent = "";
    this.toggle.checked = enabled;
    this.scale = 1;
    this.clearWindow();
    this.writeEngine();
    this.updateHud();
    if (persist) this.controls.writeUrl();
  }

  frame(elapsed) {
    if (!this.enabled || document.hidden) { return; }
    if (this.controls.values.scene === 0 || this.controls.values.pcount <= 0) return;
    if (elapsed <= 0 || elapsed > 1000) { this.clearWindow(); return; }
    if (this.warmup > 0) { this.warmup -= elapsed; return; }
    this.elapsed += elapsed;
    this.frames++;
    if (this.elapsed < 1000) return;
    const fps = this.frames * 1000 / this.elapsed;
    this.elapsed = 0;
    this.frames = 0;
    const requested = this.controls.values.pcount;
    if (fps < 50) {
      this.goodWindows = 0;
      this.slowWindows++;
      if (this.slowWindows >= 2) {
        const minimum = Math.min(1, Math.max(1000, requested * 0.15) / requested);
        this.scale = Math.max(minimum, this.scale * 0.75);
        this.slowWindows = 0;
        this.writeEngine();
      }
    } else {
      this.slowWindows = 0;
      if (fps >= 55 && this.scale < 1) {
        this.goodWindows++;
        if (this.goodWindows >= 4) {
          this.scale = Math.min(1, this.scale + 0.1);
          this.goodWindows = 0;
          this.writeEngine();
        }
      } else {
        this.goodWindows = 0;
      }
    }
  }

  updateHud() {
    const requested = this.controls.values.pcount;
    const effective = this.effective();
    const fmt = n => n.toLocaleString("en-US");
    if (this.controls.values.scene === 0) {
      this.hud.textContent = "—";
      this.hud.dataset.reduced = "false";
      this.hud.title = "Particle system is active in Particles and Hybrid scenes.";
    } else if (effective < requested) {
      this.hud.textContent = fmt(effective) + " / " + fmt(requested) + " auto";
      this.hud.dataset.reduced = "true";
      this.hud.title = "Adaptive quality reduced the particle count to keep frames smooth.";
    } else {
      this.hud.textContent = fmt(effective) + (this.enabled ? "" : " fixed");
      this.hud.dataset.reduced = "false";
      this.hud.title = this.enabled ? "Adaptive particle quality is on." : "Adaptive particle quality is off.";
    }
  }
}
