# Changelog

## [0.5.0] - 2026-12-30

### Changed
- Playwright specs import test and expect from tests/fixtures.mjs and use the healablePage fixture. Page objects extend a shared BasePage built on the PSH BasePage, and fixed waits are replaced by waits for painted animation frames. The page-object constructor still accepts a raw Playwright Page.

### Fixed
- Clippy: the Rust WebAssembly exports that dereference raw pointers are now declared unsafe extern with Safety docs. Exported names and behavior are unchanged.
- On phones up to 480px the bottom controls no longer run past the right edge and clip the title-card select.
- Added a Playwright test for the 390px phone viewport: no horizontal overflow, canvas inside the screen, and the engine switch works (tests/mobile.spec.mjs).
- Playwright now starts its own Node static server and falls back to bundled Chromium when `/usr/bin/google-chrome` is missing, so `npm run test:e2e` runs on Windows and macOS. Tests run with one worker by default for stable canvas timing.

### Added
- 20,000-particle pools in Blood and Rust, with fast additive point rendering above 2,000 particles.
- Logarithmic particle count slider and Subtle, Dense and Galaxy density buttons.
- Adaptive particle quality with a toggle and a particle-count HUD.

### Fixed
- Restored the Scenes & shapes control group to the top of the controls panel.

## [0.4.0] - 2026-12-30
### Added
- Audio-source selector for Last Tango, validated local files, microphone, and tab or system audio.
- Optional Spotify PKCE connection for now-playing metadata and album-art colors, disabled until configured.

## [0.3.0] - 2026-12-30
### Added
- Custom color pickers with hex validation, six shape modes, and Classic, Particles and Hybrid scenes.
- Fixed-pool particle system in Blood and Rust with beat bursts, drop explosions, curl-noise flow and trails.

## [0.2.0] - 2026-12-30
### Added
- Collapsible, keyboard-accessible live control panel with validated inputs, five neon palettes, shareable URL presets, reset and randomize.
- Matching Blood and Rust WASM parameter setters.

## [0.1.0] - 2026-12-30
### Added
- Pure-Blood (`0.0.28`) 1024-point radix-2 FFT, 64-band log spectrum mapper, spectral-flux beat detector, and bold crimson/cyan neon airbrush pixel-buffer renderer compiled to `wasm32-unknown-unknown` (44.6 KB raw, 0 `unsafe`).
- 1:1 Rust (`1.85.1`) WASM parity engine sharing the exact same ABI and 7 unit tests.
- Head-to-head benchmark harness (`bench/compare.mjs`) and honest comparison write-up (`docs/rust-vs-blood.md`).
- Thin BLOOM-style static web demo (`web/`) with live Blood/Rust WASM engine toggle, FPS/frame-time HUD, kinetic neon title cards, and Jason Fredriksson's track **"Last Tango"**.
- Playwright E2E test suite using Page Object Model and `HealablePage` from `playwright-self-healing` (PSH).
