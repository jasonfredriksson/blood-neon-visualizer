import { countToSlider, sliderToCount, SLIDER_STEPS } from "./quality.js";
import { PARAMS, PALETTES, toHex, defaults, display, parseValue, readPreset } from "./params.js";

function el(tag, attrs = {}, text = "") {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

export class ControlsPanel {
  constructor(onChange) {
    this.onChange = onChange;
    const initial = readPreset(location.search);
    this.values = initial.values;
    this.fields = {};
    this.groups = new Map();
    this.panel = document.getElementById("controls-panel");
    this.toggle = document.getElementById("btn-controls");
    this.body = document.getElementById("controls-body");
    this.status = document.getElementById("controls-status");
    for (const p of PARAMS) this.addField(p);

    this.toggle.addEventListener("click", () => this.setOpen(this.panel.hidden));
    document.getElementById("controls-close").addEventListener("click", () => this.setOpen(false, true));
    this.panel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        this.setOpen(false, true);
      }
    });
    document.getElementById("controls-reset").addEventListener("click", () => this.reset());
    document.getElementById("controls-randomize").addEventListener("click", () => this.randomize());
    document.getElementById("controls-copy").addEventListener("click", () => this.copyLink());

    this.sync();
    const messages = Object.entries(initial.errors);
    for (const [key, message] of messages) this.showMessage(key, message, true);
    if (messages.length) {
      this.status.textContent = "Some values in this link were invalid or out of range and have been corrected.";
      this.setOpen(true);
      this.writeUrl();
    }
    window.addEventListener("popstate", () => {
      const next = readPreset(location.search);
      this.values = next.values;
      this.clearMessages();
      for (const [key, message] of Object.entries(next.errors)) this.showMessage(key, message, true);
      this.changed();
    });
  }

  group(name) {
    if (!this.groups.has(name)) {
      const fieldset = el("fieldset", { class: "control-section", "data-testid": "controls-group-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-") });
      fieldset.append(el("legend", {}, name));
      this.body.append(fieldset);
      this.groups.set(name, fieldset); if (name === "Scenes & shapes") this.body.prepend(fieldset);
    }
    return this.groups.get(name);
  }

  addField(p) {
    const id = "param-" + p.key;
    const described = id + "-help " + id + "-error";
    const row = el("div", { class: "param-row" + (p.toggle ? " param-toggle" : ""), title: p.hint, "data-testid": "controls-row-" + p.key });
    const label = el("label", { for: id, "data-testid": "controls-label-" + p.key }, p.label);
    const helpText = p.options || p.toggle || p.color ? p.hint : p.hint + " Range " + p.min + "–" + p.max + ".";
    const help = el("div", { id: id + "-help", class: "param-help", "data-testid": "controls-help-" + p.key }, helpText);
    const error = el("div", { id: id + "-error", class: "param-error", role: "alert", "data-testid": "controls-error-" + p.key });
    const common = { id, title: p.hint, "aria-describedby": described, "data-testid": "controls-" + p.key };
    let main, exact;
    if (p.options) {
      main = el("select", common);
      p.options.forEach((option, i) => main.append(el("option", { value: String(i) }, option)));
      row.append(label, main);
      main.addEventListener("change", () => this.input(p, main.value, true));
    } else if (p.toggle) {
      main = el("input", { ...common, type: "checkbox", role: "switch" });
      row.append(label, main);
      main.addEventListener("change", () => this.input(p, main.checked, true));
    } else {
      const suffix = p.color ? "-hex" : "-value";
      main = p.color
        ? el("input", { ...common, type: "color" })
        : el("input", { ...common, type: "range", min: String(p.log ? 0 : p.min), max: String(p.log ? SLIDER_STEPS : p.max), step: String(p.step) });
      exact = el("input", {
        id: id + suffix, type: "text", class: p.color ? "param-hex" : "param-value",
        placeholder: "e.g. " + display(p, p.def), autocomplete: "off", spellcheck: "false",
        "aria-label": p.label + (p.color ? " hex" : " value"), "aria-describedby": described,
        "data-testid": "controls-" + p.key + suffix, title: p.hint,
      });
      if (p.color) {
        exact.setAttribute("maxlength", "7");
        exact.setAttribute("pattern", "#?[0-9a-fA-F]{6}");
      } else exact.setAttribute("inputmode", "decimal");
      const pair = el("div", { class: "param-pair" });
      pair.append(main, exact);
      row.append(label, pair);
      main.addEventListener("input", () => this.input(p, p.log ? sliderToCount(main.value, p.max) : main.value, true));
      exact.addEventListener("blur", () => this.input(p, exact.value, true));
      exact.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          this.input(p, exact.value, true);
        }
      });
      exact.addEventListener("input", () => {
        if (exact.getAttribute("aria-invalid") === "true" && parseValue(p, exact.value).ok) {
          this.input(p, exact.value, false);
        }
      });
    }
    row.append(help, error);
    this.group(p.group).append(row);
    this.fields[p.key] = { main, exact, error };
  }

  showMessage(key, message, invalid = false) {
    const f = this.fields[key];
    f.error.textContent = message;
    for (const node of [f.main, f.exact].filter(Boolean)) node.setAttribute("aria-invalid", String(invalid));
  }

  clearMessages() {
    for (const p of PARAMS) this.showMessage(p.key, "");
  }

  input(p, raw, syncField) {
    const result = parseValue(p, raw);
    if (!result.ok) {
      this.showMessage(p.key, result.error, true);
      return;
    }
    if (p.color || (p.key === "palette" && result.value === 5 && this.values.palette !== 5)) {
      // Start custom editing from the currently displayed preset.
      if (this.values.palette < 5) {
        const colors = PALETTES[this.values.palette];
        ["c1", "c2", "c3"].forEach((key, i) => {
          if (key in this.values) this.values[key] = parseInt(colors[i].slice(1), 16);
        });
      }
      this.values.palette = 5;
    }
    this.values[p.key] = result.value;
    this.showMessage(p.key, result.warning || "", false);
    this.changed(syncField ? null : p.key);
  }

  set(key, raw) {
    const p = PARAMS.find(x => x.key === key);
    if (p) this.input(p, raw, true);
  }

  setCustomColors(colors) {
    const parsed = colors.map((c, i) => parseValue(PARAMS.find(p => p.key === ["c1", "c2", "c3"][i]), c));
    if (parsed.length !== 3 || parsed.some(r => !r.ok)) return false;
    this.values.palette = 5;
    ["c1", "c2", "c3"].forEach((key, i) => {
      this.values[key] = parsed[i].value;
      this.showMessage(key, "");
    });
    this.changed();
    return true;
  }

  sync(skipKey = null) {
    for (const p of PARAMS) {
      const f = this.fields[p.key];
      let v = this.values[p.key];
      if (p.options) f.main.value = String(v);
      else if (p.toggle) f.main.checked = v === 1;
      else {
        if (p.color && this.values.palette < 5) {
          v = parseInt(PALETTES[this.values.palette][["c1", "c2", "c3"].indexOf(p.key)].slice(1), 16);
        }
        f.main.value = p.log ? String(countToSlider(v, p.max)) : display(p, v);
        if (!p.color) f.main.setAttribute("aria-valuetext", display(p, v));
        if (skipKey !== p.key && f.exact.getAttribute("aria-invalid") !== "true") f.exact.value = display(p, v);
      }
    }
  }

  writeUrl() {
    const url = new URL(location.href);
    for (const p of PARAMS) url.searchParams.set(p.key, display(p, this.values[p.key]));
    if (this.persistExtra) this.persistExtra(url);
    history.replaceState(null, "", url);
  }

  changed(skipKey = null) {
    this.sync(skipKey);
    this.writeUrl();
    this.onChange(this.values);
  }

  reset() {
    this.values = defaults();
    this.clearMessages();
    this.status.textContent = "Default settings restored.";
    this.changed();
  }

  randomize() {
    const next = defaults();
    for (const p of PARAMS) {
      if (p.color) {
        const hue = Math.random() * 6;
        const x = Math.round(255 * (1 - Math.abs((hue % 2) - 1)));
        const rgb = [[255,x,0],[x,255,0],[0,255,x],[0,x,255],[x,0,255],[255,0,x]][Math.min(5, Math.floor(hue))];
        next[p.key] = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
      } else if (p.key === "title") {
        next[p.key] = this.values.title;
      } else {
        const steps = Math.floor((p.max - p.min) / p.step + 1e-8);
        next[p.key] = Number((p.min + Math.floor(Math.random() * (steps + 1)) * p.step).toFixed(2));
      }
    }
    next.motion = Math.max(0.5, next.motion);
    if ("pattract" in next) {
      next.pattract = Math.max(0.5, next.pattract);
      next.psize = Math.min(2, next.psize);
    }
    next.glow = Math.min(1.5, Math.max(0.7, next.glow));
    if ("scene" in next && next.scene !== 0) next.pcount = Math.max(600, next.pcount);
    if (next.palette === this.values.palette) {
      next.palette = (this.values.palette + 1) % (PARAMS.find(p => p.key === "palette").max + 1);
    }
    this.values = next;
    this.clearMessages();
    this.status.textContent = "Randomized preset saved to the link.";
    this.changed();
  }

  async copyLink() {
    this.writeUrl();
    try {
      await navigator.clipboard.writeText(location.href);
      this.status.textContent = "Preset link copied.";
    } catch {
      this.status.textContent = "Copy the preset link from your browser's address bar.";
    }
  }

  setOpen(open, restoreFocus = false) {
    this.panel.hidden = !open;
    this.toggle.setAttribute("aria-expanded", String(open));
    this.toggle.textContent = open ? "Hide controls" : "Show controls";
    if (restoreFocus) this.toggle.focus();
  }

  applyTo(e, statePtr, stateLen) {
    const bytes = PARAMS.length * 4;
    const ptr = e.blood_alloc(bytes, 16) >>> 0;
    if (!ptr) throw new Error("Unable to allocate parameter buffer");
    try {
      const buf = new Float32Array(e.memory.buffer, ptr, PARAMS.length);
      PARAMS.forEach((p, i) => { buf[i] = this.values[p.key]; });
      if (e.set_params(statePtr, stateLen, ptr, PARAMS.length) !== 1) {
        throw new Error("The WASM engine rejected the parameter buffer");
      }
      if (this.afterApply) this.afterApply(e, statePtr, stateLen);
    } finally {
      e.blood_free(ptr, bytes);
    }
  }
}
