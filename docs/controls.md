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
| 3 | `palette` | Color palette | 0 = Crimson & Cyan<br>1 = Toxic Lime & Magenta<br>2 = Electric Violet & Solar Yellow<br>3 = Neon Orange & Electric Blue<br>4 = Laser Green & Cobalt<br>5 = Custom colors | 0 |
| 4 | `motion` | Motion speed | 0–3 | 1 |
| 5 | `particles` | Classic particle count | 0–96 | 96 |
| 6 | `rings` | Ring count | 0–8 | 4 |
| 7 | `bars` | Spectrum bar count | 8–128 | 64 |
| 8 | `grid` | Perspective grid | 0–1 | 1 |
| 9 | `title` | Title card | 0 = Off<br>1 = Jason Automates / Built in Blood or Rust<br>2 = Last Tango / WASM | 0 |
| 10 | `scene` | Scene | 0 = Classic<br>1 = Particles<br>2 = Hybrid | 0 |
| 11 | `shape` | Shape | 0 = Rings<br>1 = Polygon<br>2 = Star<br>3 = Spiral<br>4 = Tunnel / wormhole<br>5 = Waveform ribbon | 0 |
| 12 | `sides` | Polygon sides | 3–12 | 5 |
| 13 | `c1` | Primary color | Six-digit hex | #ff003c |
| 14 | `c2` | Secondary color | Six-digit hex | #00f5ff |
| 15 | `c3` | Accent glow | Six-digit hex | #ff14b4 |
| 16 | `pcount` | Particle system count | 0–20000 | 1200 |
| 17 | `psize` | Particle size | 0.5–3 | 1 |
| 18 | `ptrail` | Trail length | 0–1 | 0.6 |
| 19 | `pspeed` | Particle speed | 0.1–3 | 1 |
| 20 | `pattract` | Attraction / gravity | -1–3 | 1 |

## Scenes, shapes and colors

- **Classic** (scene=0): the original neon HUD.
- **Particles** (scene=1): a dedicated particle scene.
- **Hybrid** (scene=2): the particle system layered over the HUD.
- Shapes: rings, polygon (3–12 sides), star, spiral, tunnel/wormhole, and waveform ribbon.
- Color pickers accept six-digit hexadecimal colors and switch the palette to **Custom colors**.

Both engines store a fixed pool of 20,000 particles in the WASM state. Particles spring toward the selected shape, burst on beats, swirl through a bass-driven curl-noise field, and scatter when a sudden increase in bass marks a drop. Trails follow each particle's velocity. The particle sliders apply to Particles and Hybrid; the classic particle count applies to the original sparks.

Example: https://jasonautomates.com/apps/blood-visualizer/?scene=1&shape=2&palette=1&pcount=1600&ptrail=0.8

## Particle density and adaptive quality

The particle count slider uses a logarithmic scale from 0 to 20,000, with larger steps at higher counts. Type an exact count into the adjacent field. The URL still stores the actual number in `pcount`, so older shared links such as `?scene=1&pcount=1600` retain their values.

Above 2,000 particles, both engines draw fine additive points with small highlights and short trails. Counts of 2,000 or fewer keep the larger glowing particles.

**Particle density** offers **Subtle** (1,200), **Dense** (8,000) and **Galaxy** (20,000). These buttons switch the Classic scene to Particles. Galaxy also selects the spiral shape in the Particles scene.

**Adaptive particle quality** is enabled by default. After two consecutive one-second windows below 50 FPS, it reduces the rendered particle count by 25%, down to a floor of 15% of the requested count or 1,000 particles, whichever is higher (never above the requested count). After four consecutive windows at 55 FPS or more, it restores 10% of the requested count. Changing the count, scene or engine restores the full requested count.

The **PARTICLES** HUD shows the rendered count and adds `auto` when adaptive quality has reduced it. Turning the toggle off restores the full count and saves `adaptive=0` in the URL. Adaptive changes never alter the requested count or the saved `pcount`.

Galaxy example: https://jasonautomates.com/apps/blood-visualizer/?scene=1&shape=3&palette=0&pcount=20000
