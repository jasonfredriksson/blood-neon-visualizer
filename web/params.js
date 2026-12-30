// Array order is the WASM parameter ID.
export const PARAMS = [
  { key: "bass", label: "Bass sensitivity", min: 0.25, max: 3, def: 1, step: 0.05, group: "Audio response", hint: "Amplifies or reduces the low-frequency response." },
  { key: "threshold", label: "Beat threshold", min: 0.5, max: 2, def: 1, step: 0.05, group: "Audio response", hint: "Lower values detect more beats; higher values require stronger hits." },
  { key: "glow", label: "Glow intensity", min: 0.2, max: 2, def: 1, step: 0.05, group: "Color", hint: "Brightness of the neon glow." },
  { key: "palette", label: "Color palette", min: 0, max: 5, def: 0, step: 1, group: "Color", options: ["Crimson & Cyan", "Toxic Lime & Magenta", "Electric Violet & Solar Yellow", "Neon Orange & Electric Blue", "Laser Green & Cobalt", "Custom colors"], hint: "Choose a saturated neon color preset." },
  { key: "motion", label: "Motion speed", min: 0, max: 3, def: 1, step: 0.05, group: "Motion & geometry", hint: "Animation speed. Set to 0 to stop motion." },
  { key: "particles", label: "Classic particle count", min: 0, max: 96, def: 96, step: 1, group: "Motion & geometry", hint: "Number of classic sparks. Set to 0 to hide them." },
  { key: "rings", label: "Ring count", min: 0, max: 8, def: 4, step: 1, group: "Motion & geometry", hint: "Number of concentric main shapes. Set to 0 to hide them." },
  { key: "bars", label: "Spectrum bar count", min: 8, max: 128, def: 64, step: 1, group: "Motion & geometry", hint: "Number of mirrored bars along the horizon." },
  { key: "grid", label: "Perspective grid", min: 0, max: 1, def: 1, step: 1, group: "Scene", toggle: true, hint: "Show or hide the perspective grid and horizon laser." },
  { key: "title", label: "Title card", min: 0, max: 2, def: 0, step: 1, group: "Scene", options: ["Off", "Jason Automates / Built in Blood or Rust", "Last Tango / WASM"], hint: "Title rendered directly into the WASM frame." },
  { key: "scene", label: "Scene", min: 0, max: 2, def: 0, step: 1, group: "Scenes & shapes", options: ["Classic", "Particles", "Hybrid"], hint: "Classic HUD, full particle system, or both together." },
  { key: "shape", label: "Shape", min: 0, max: 5, def: 0, step: 1, group: "Scenes & shapes", options: ["Rings", "Polygon", "Star", "Spiral", "Tunnel / wormhole", "Waveform ribbon"], hint: "Shape drawn by the HUD and formed by the particle system." },
  { key: "sides", label: "Polygon sides", min: 3, max: 12, def: 5, step: 1, group: "Scenes & shapes", hint: "Number of sides when Shape is Polygon." },
  { key: "c1", label: "Primary color", min: 0, max: 16777215, def: 0xff003c, step: 1, color: true, group: "Color", hint: "Six-digit hex color, for example #ff003c. Editing switches to custom colors." },
  { key: "c2", label: "Secondary color", min: 0, max: 16777215, def: 0x00f5ff, step: 1, color: true, group: "Color", hint: "Six-digit hex color, for example #00f5ff. Editing switches to custom colors." },
  { key: "c3", label: "Accent glow", min: 0, max: 16777215, def: 0xff14b4, step: 1, color: true, group: "Color", hint: "Six-digit hex color, for example #ff14b4. Editing switches to custom colors." },
  { key: "pcount", label: "Particle system count", min: 0, max: 20000, def: 1200, step: 1, log: true, group: "Particle system", hint: "Active particles in Particles and Hybrid scenes, from a fixed pool of 20000. Above 2000, particles are drawn as fine points." },
  { key: "psize", label: "Particle size", min: 0.5, max: 3, def: 1, step: 0.1, group: "Particle system", hint: "Size of each glowing particle." },
  { key: "ptrail", label: "Trail length", min: 0, max: 1, def: 0.6, step: 0.05, group: "Particle system", hint: "Length of motion trails. Set to 0 to hide trails." },
  { key: "pspeed", label: "Particle speed", min: 0.1, max: 3, def: 1, step: 0.05, group: "Particle system", hint: "Simulation speed of the particle system." },
  { key: "pattract", label: "Attraction / gravity", min: -1, max: 3, def: 1, step: 0.05, group: "Particle system", hint: "Positive values pull particles into the shape; negative values repel them and apply gravity." },
];

export const PALETTES = [
  ["#ff003c", "#00f5ff", "#ff14b4"],
  ["#a6ff00", "#ff00e6", "#00ffe6"],
  ["#9d00ff", "#ffe600", "#ff00aa"],
  ["#ff5000", "#0066ff", "#ff00cc"],
  ["#00ff66", "#2864ff", "#00f5ff"],
];

export const toHex = (v) => "#" + Math.round(v).toString(16).padStart(6, "0");
export const defaults = () => Object.fromEntries(PARAMS.map(p => [p.key, p.def]));
export const display = (p, v) => p.color ? toHex(v) : String(Number(v.toFixed(2)));

export function parseValue(p, raw) {
  if (p.color) {
    const text = String(raw).trim();
    if (!/^#?[0-9a-fA-F]{6}$/.test(text)) {
      return { ok: false, error: "Enter a six-digit hex color, for example #ff003c." };
    }
    return { ok: true, value: parseInt(text.replace("#", ""), 16) };
  }
  let n;
  const range = "from " + p.min + " to " + p.max;
  if (p.toggle && typeof raw === "boolean") n = raw ? 1 : 0;
  else if (typeof raw === "number") n = raw;
  else {
    const text = String(raw).trim();
    if (p.toggle && (text === "true" || text === "false")) n = text === "true" ? 1 : 0;
    else if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) n = Number(text);
    else return { ok: false, error: p.options ? "Choose one of the listed options." : "Enter a number " + range + ", for example " + p.def + "." };
  }
  if (!Number.isFinite(n)) return { ok: false, error: "Enter a finite number " + range + "." };
  if ((p.options || p.toggle) && (!Number.isInteger(n) || n < p.min || n > p.max)) {
    return { ok: false, error: p.toggle ? "Choose on (1) or off (0)." : "Choose one of the listed options (" + p.min + "–" + p.max + ")." };
  }
  let value = Math.min(p.max, Math.max(p.min, n));
  value = p.step === 1 ? Math.round(value) : Math.round(value * 100) / 100;
  const warning = n < p.min || n > p.max ? "Limited to " + p.min + "–" + p.max + ". Using " + value + "." : "";
  return { ok: true, value, warning };
}

export function readPreset(search) {
  const query = new URLSearchParams(search);
  const values = defaults();
  const errors = {};
  for (const p of PARAMS) {
    if (!query.has(p.key)) continue;
    const result = parseValue(p, query.get(p.key));
    if (result.ok) {
      values[p.key] = result.value;
      if (result.warning) errors[p.key] = result.warning;
    } else errors[p.key] = "Invalid URL value. Using the default. " + result.error;
  }
  return { values, errors };
}
