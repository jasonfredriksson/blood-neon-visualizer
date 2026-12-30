# Blood Neon Music Visualizer

A bold, full-intensity 90s/2000s neon airbrush audio-reactive music visualizer written in the **[Blood](https://github.com/anomalyco/blood)** programming language (`v0.0.28`), compiled to freestanding **WebAssembly (`wasm32-unknown-unknown`)**, and benchmarked head-to-head against an identical **Rust (`1.85.1`)** WASM core.

Built for the **Jason Automates** YouTube channel and driven by Jason Fredriksson's original track **"Last Tango"**.

## Architecture (BLOOM Pixel-Buffer Pattern)
- **Zero Web Audio FFT, zero Canvas 2D drawing calls.**
- `web/index.html` + `web/app.js` only feed raw 1024-sample time-domain PCM into WASM linear memory and blit the returned RGBA pixel buffer via `ctx.putImageData()`.
- **All DSP and pixel rendering live in Blood (`blood/`)** with a 1:1 parity implementation in Rust (`rust/`):
  - **1024-point radix-2 Cooley-Tukey FFT** with Hann window + 64 log-spaced perceptual bands
  - **Adaptive beat detector** using half-wave spectral flux + 43-frame rolling bass average
  - **Neon airbrush renderer**: perspective cyber-horizon grid, 4 concentric glowing crimson/cyan HUD rings, radial circular spectrum + mirrored horizon bars with floor reflections, white-hot oscilloscope laser ribbon, expanding beat shockwaves, 96 reactive particles, and kinetic neon title cards rendered directly in Blood.

## Audio sources
Use **Audio source** to switch between **Last Tango**, a local audio file (upload or drag and drop, never sent to a server), the microphone, or shared tab/system audio. All sources feed the same analyser and WASM FFT. Optional **Connect Spotify** shows now-playing metadata and extracts neon colors from album art; it remains disabled until a public Spotify client ID is configured. See [audio sources and Spotify setup](docs/audio-sources.md).

## Live controls
Use **Show controls** to adjust audio response, neon palettes, custom hexadecimal colors, glow, motion, spectrum bars, grid and title cards. Choose **Classic**, **Particles**, or **Hybrid**, and select rings, polygon, star, spiral, tunnel/wormhole, or waveform ribbon. The particle system uses a fixed pool of up to 20,000 particles, with adjustable size, trails, speed and attraction. The count slider is logarithmic; the **Galaxy** density button selects 20,000 particles. Adaptive particle quality lowers the rendered count when the frame rate falls below 50 FPS and can be turned off. Settings are saved in the URL so presets can be shared. **Reset** and **Randomize** are also available. See [live controls](docs/controls.md).

[Live demo](https://jasonautomates.com/apps/blood-visualizer/)

## Rust vs Blood — initial benchmark (WASM32) Highlights
See full methodology and honest pain points in [`docs/rust-vs-blood.md`](docs/rust-vs-blood.md).

| Metric | Blood 0.0.28 | Rust 1.85.1 |
|---|---:|---:|
| FFT + Beat (1,000 × 1024-pt) | **84.95 ms (11,771/s)** | 98.18 ms (10,186/s) |
| 960×540 Frame Render (avg) | **12.70 ms (78.8 FPS)** | 14.09 ms (71.0 FPS) |
| WASM Binary (raw / gzip) | **44.6 KB** / 21.1 KB | 48.7 KB / **20.0 KB** |
| WASM FFI Glue / `unsafe` | **29 LOC / 0 `unsafe`** | 78 LOC / 6 `unsafe` |
| Unit Tests | 7 passed | 7 passed |

## Build & Run
```bash
# Blood unit tests + WASM build
cd blood
blood test
blood build --target wasm32 --emit cdylib --release -o ../web/blood_visualizer.wasm

# Rust unit tests + WASM build
cd ../rust
cargo test
RUSTFLAGS="-C target-feature=+simd128" cargo build --target wasm32-unknown-unknown --release
cp target/wasm32-unknown-unknown/release/rust_visualizer.wasm ../web/rust_visualizer.wasm

# Head-to-head benchmark
npm run bench

# Playwright E2E tests (POM + HealablePage from PSH)
npm install
npm run test:e2e
```

## Audio Credit
- **"Last Tango"** — Original music produced by **Jason Fredriksson**.

## License
MIT

The Playwright suite serves `web/` with `node scripts/serve-web.mjs` and uses Playwright's bundled Chromium unless `CHROME_PATH` is set or `/usr/bin/google-chrome` exists, so it runs on Windows, macOS and Linux. Specs import `test` and `expect` from `tests/fixtures.mjs`, and page objects extend `tests/pages/BasePage.mjs`, which extends the PSH `BasePage` and receives the `healablePage` fixture.
