# Live controls and shareable presets

Live demo: https://jasonautomates.com/apps/blood-visualizer/

Select **Show controls** to change the visualizer while it runs. **Reset** restores defaults, **Randomize** creates a new neon preset, and **Copy link** copies the current URL. Changes are also saved automatically to the URL. Press **Escape** inside the panel to close it.

Both WASM engines export the same parameter API:

- `set_param(state_ptr, state_len, id, value)` sets one value and returns the clamped result.
- `set_params(state_ptr, state_len, values_ptr, values_len)` applies a complete Float32 parameter buffer.
- `get_param(state_ptr, state_len, id)` reads a value.

The UI, URL parser and both WASM engines validate values. Numeric values outside their range are clamped; invalid text is reported next to the field. All rendering remains inside WASM.

| ID | URL key | Control | Range | Default |
|---|---|---|---|---|
| 0 | `bass` | Bass sensitivity | 0.25–3 | 1 |
| 1 | `threshold` | Beat threshold | 0.5–2 | 1 |
| 2 | `glow` | Glow intensity | 0.2–2 | 1 |
| 3 | `palette` | Color palette | 0 = Crimson & Cyan<br>1 = Toxic Lime & Magenta<br>2 = Electric Violet & Solar Yellow<br>3 = Neon Orange & Electric Blue<br>4 = Laser Green & Cobalt | 0 |
| 4 | `motion` | Motion speed | 0–3 | 1 |
| 5 | `particles` | Particle count | 0–96 | 96 |
| 6 | `rings` | Ring count | 0–8 | 4 |
| 7 | `bars` | Spectrum bar count | 8–128 | 64 |
| 8 | `grid` | Perspective grid | 0 or 1 | 1 |
| 9 | `title` | Title card | 0 = Off<br>1 = Jason Automates / Built in Blood or Rust<br>2 = Last Tango / WASM | 0 |

Example: https://jasonautomates.com/apps/blood-visualizer/?bass=1.6&glow=1.3&palette=1&rings=6&bars=48
