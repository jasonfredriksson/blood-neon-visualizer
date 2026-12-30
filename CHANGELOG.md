# Changelog

## [0.1.0] - 2026-12-30
### Added
- Pure-Blood (`0.0.28`) 1024-point radix-2 FFT, 64-band log spectrum mapper, spectral-flux beat detector, and bold crimson/cyan neon airbrush pixel-buffer renderer compiled to `wasm32-unknown-unknown` (44.6 KB raw, 0 `unsafe`).
- 1:1 Rust (`1.85.1`) WASM parity engine sharing the exact same ABI and 7 unit tests.
- Head-to-head benchmark harness (`bench/compare.mjs`) and honest comparison write-up (`docs/rust-vs-blood.md`).
- Thin BLOOM-style static web demo (`web/`) with live Blood/Rust WASM engine toggle, FPS/frame-time HUD, kinetic neon title cards, and Jason Fredriksson's track **"Last Tango"**.
- Playwright E2E test suite using Page Object Model and `HealablePage` from `playwright-self-healing` (PSH).
