# Rust vs Blood (WASM32) — Honest Build-Log Comparison

Both engines implement the **exact same** 1024-point radix-2 Cooley-Tukey FFT, 64-band logarithmic spectrum mapper, spectral-flux + rolling-bass beat detector, neon airbrush palette, and 960×540 pixel-buffer renderer. Both expose the **exact same freestanding WASM32 ABI** (`state_len`, `init_state`, `analyze_audio`, `render_frame`, `blood_alloc`, `blood_free`) and pass the **exact same 7 unit tests**.

The measurements below are from the initial 0.1.0 release. Both engines subsequently gained the same live parameter API; see [controls](controls.md).

## Environment
- **Host:** Linux x86-64 (Debian 13, Clang 19 + `wasm-ld` 19)
- **Blood:** `blood 0.0.28` (`blood build --target wasm32 --emit cdylib --release`, SIMD128 on by default)
- **Rust:** `rustc 1.85.1` (`--target wasm32-unknown-unknown --release`, `opt-level=3`, `lto="fat"`, `codegen-units=1`, `panic="abort"`, `strip="symbols"`, `-C target-feature=+simd128`)
- **JS Runtime:** Node.js v24.24.0 (V8), benchmarked via `node bench/compare.mjs`

## Numbers

| Metric | Blood 0.0.28 (WASM32) | Rust 1.85.1 (WASM32) | Winner / Notes |
|---|---:|---:|---|
| **FFT + Beat Throughput (1,000 × 1024-pt)** | **84.95 ms (11,771/s)** | 98.18 ms (10,186/s) | Blood ~15.6% faster |
| **960×540 Frame Render (120-frame avg)** | **12.70 ms (78.8 FPS)** | 14.09 ms (71.0 FPS) | Blood ~11.0% faster avg |
| **Frame Render p50 / p95** | **12.19 ms** / 16.21 ms | 14.04 ms / **14.49 ms** | Blood faster median; Rust tighter p95 |
| **Beat Detection Parity** | 26 / 5 beats | 26 / 5 beats | Exact 100% match |
| **WASM Size (raw)** | **45,658 B (44.6 KB)** | 49,827 B (48.7 KB) | Blood 8.4% smaller raw |
| **WASM Size (gzip -9)** | 21,581 B (21.1 KB) | **20,482 B (20.0 KB)** | Rust 5.1% smaller gzipped |
| **Release Build Time** | **46 ms** (recompile) / **7 ms** (cached) | 438 ms (clean) | Both sub-second; Blood's incremental cache is instant |
| **Total Lines of Code** | 1,046 LOC (6 files) | **965 LOC** (5 files) | Rust ~8% shorter overall |
| **WASM FFI Glue LOC** | **29 LOC** (`main.blood`) | 78 LOC (`lib.rs`) | Blood 2.7× shorter |
| **`unsafe` Blocks Required** | **0** | 6 | Blood exports `[T]` / `mut [T]` safely |
| **Unit Tests** | 7 passed | 7 passed | Same fixtures |

## Ergonomics: What Felt Great in Blood
1. **Zero-`unsafe` WASM slice ABI:** `@export("render_frame") pub fn render_frame(samples: [f32], mut pixels: [u8], ...)` compiles directly to `(ptr, len)` WASM arguments with built-in `blood_alloc` / `blood_free` exports. In Rust we had to write manual `#[no_mangle] extern "C"` shims, raw pointers, `Layout` allocation, and 6 `unsafe` blocks.
2. **Compiler diagnostics & hints:** Every single mistake (`let mut`, `.as_slice()`, `.as_bytes()`, missing `ffi: Ffi { symbols: [...] }`) came with an exact, actionable hint pointing at the replacement idiom.
3. **Explicit FFI manifest:** `package.blood` requires listing exported C/WASM symbols in `ffi: Ffi { symbols: [...] }` — great for auditing what crosses the boundary.
4. **Mutable-by-default locals (`let`):** Removing `let mut` noise while keeping `mut` explicit at call sites (`draw_glow_dot(mut pixels, ...)`) made mutation flow easy to read.
5. **Fast incremental test/build loop:** `blood test` skips unchanged tests, and `blood build` cached hits return in ~7 ms.

## Honest Pain Points (Pre-Alpha Reality)
1. **Pre-alpha churn & syntax differences:** Blood `0.0.28` is pre-1.0 with no stability guarantees. Standard AI models don't know its syntax yet — you have to read `blood guide` and `blood map`.
2. **No `for x in y..=z` inclusive signed loops / verbose casts:** Explicit `.to_f32()`, `.to_i32()`, `.to_u64()` and `loop { if y > y1 { break } ... }` made `render.blood` ~89 lines longer than `render.rs`.
3. **Disjoint slice borrows:** Like Rust without `split_at_mut`, Blood rejects borrowing two sub-slices of `state` simultaneously, so we copied tiny fixed stack arrays (`[0.0f32; 64]`) for `beat.update_beat`.
4. **`std.f32.fract` on negatives:** Just like Rust's `f32::fract`, `fract(-0.3)` returns `-0.3`, which initially blew out the left half of our perspective grid until we switched to `std.f32.rem_euclid(x, 1.0)`.
5. **Bloodshot Linux binary dependency mismatch:** Bloodshot `0.1.1` installed cleanly via its official script, but its prebuilt Linux binary dynamically links against FFmpeg 8 (`libavcodec.so.62`, `libavformat.so.62`, `libswscale.so.9`, `libavutil.so.60`), whereas Debian 13 ships FFmpeg 7 (`.so.61` / `.so.8` / `.so.59`). As a result, we rendered our kinetic neon title cards (`"JASON AUTOMATES"`, `"BUILT IN BLOOD"`) directly inside Blood WASM instead of using Bloodshot.

## Particle scenes (0.3.0)

Average frame time at 960×540, measured in Node on the same host using "Last Tango" (80 measured frames after 10 warm-up frames):

| Scene | Blood | Rust |
|---|---:|---:|
| Classic rings | 11.23 ms | 13.45 ms |
| Particles, star, 1,200 particles | 6.46 ms | 6.97 ms |
| Hybrid, star, 1,200 particles | 11.96 ms | 14.08 ms |
| Particles, tunnel, 2,000 particles | 6.88 ms | 7.48 ms |

The Rust scene module was translated from the Blood implementation to keep behavior aligned. At the time of 0.3.0, Blood had 12 unit tests and Rust had 13.

## High-density particles (0.5.0)

Both engines now store 20,000 particles (480,000 bytes of particle data). No memory is allocated during a frame. Before optimization, 20,000 star particles took 22.40 ms in Blood and 20.42 ms in Rust at 960×540.

Average frame time after switching dense clouds to additive points, measured in Node at 960×540 using a star shape (25 measured frames after 5 warm-up frames):

| Scene | Particles | Blood | Rust |
|---|---:|---:|---:|
| Particles | 1,200 | 6.96 ms | 6.93 ms |
| Particles | 2,000 | 8.04 ms | 7.68 ms |
| Particles | 5,000 | 9.01 ms | 6.85 ms |
| Particles | 10,000 | 9.00 ms | 7.71 ms |
| Particles | 20,000 | 10.10 ms | 9.52 ms |
| Hybrid | 20,000 | 14.85 ms | 15.45 ms |

Blood has 13 unit tests and Rust has 14.
