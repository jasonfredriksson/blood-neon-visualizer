import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = path.resolve(import.meta.dirname, "..");
const bloodWasm = fs.readFileSync(path.join(root, "web/blood_visualizer.wasm"));
const rustWasm = fs.readFileSync(path.join(root, "web/rust_visualizer.wasm"));

// Generate deterministic 2-second synthetic + bass-pulse test PCM (44.1 kHz)
const totalSamples = 44100 * 3;
const pcm = new Float32Array(totalSamples);
for (let i = 0; i < totalSamples; i++) {
  const t = i / 44100;
  const beatEnv = Math.exp(-((t % 0.5) * 14));
  const kick = Math.sin(2 * Math.PI * (55 + 90 * beatEnv) * t) * beatEnv * 0.85;
  const lead = Math.sin(2 * Math.PI * 440 * t) * 0.22 + Math.sin(2 * Math.PI * 1760 * t) * 0.14;
  pcm[i] = Math.max(-1, Math.min(1, kick + lead));
}

async function benchEngine(name, bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  if (e.__wasm_call_ctors) e.__wasm_call_ctors();

  const W = 960, H = 540;
  const stateLen = e.state_len() >>> 0;
  const samplesPtr = e.blood_alloc(1024 * 4, 16) >>> 0;
  const pixelsPtr = e.blood_alloc(W * H * 4, 16) >>> 0;
  const statePtr = e.blood_alloc(stateLen * 4, 16) >>> 0;
  e.init_state(statePtr, stateLen);

  // Warmup
  for (let i = 0; i < 15; i++) {
    new Float32Array(e.memory.buffer, samplesPtr, 1024).set(pcm.subarray(i * 735, i * 735 + 1024));
    e.render_frame(samplesPtr, 1024, pixelsPtr, W * H * 4, statePtr, stateLen, W, H, i / 60, 1 / 60);
  }

  // 1. FFT + beat throughput (1000 iterations)
  e.init_state(statePtr, stateLen);
  const tFft0 = performance.now();
  let fftBeats = 0;
  for (let i = 0; i < 1000; i++) {
    const off = (i * 512) % (totalSamples - 1024);
    new Float32Array(e.memory.buffer, samplesPtr, 1024).set(pcm.subarray(off, off + 1024));
    fftBeats += e.analyze_audio(samplesPtr, 1024, statePtr, stateLen, 1 / 60);
  }
  const fftMs = performance.now() - tFft0;

  // 2. Full frame render @ 960x540 (120 frames = 2s @ 60fps)
  e.init_state(statePtr, stateLen);
  const frameTimes = [];
  let renderBeats = 0;
  for (let f = 0; f < 120; f++) {
    const off = f * 735;
    new Float32Array(e.memory.buffer, samplesPtr, 1024).set(pcm.subarray(off, off + 1024));
    const tf0 = performance.now();
    renderBeats += e.render_frame(samplesPtr, 1024, pixelsPtr, W * H * 4, statePtr, stateLen, W, H, f / 60, 1 / 60);
    frameTimes.push(performance.now() - tf0);
  }
  frameTimes.sort((a, b) => a - b);
  const avgFrame = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
  const p50Frame = frameTimes[Math.floor(frameTimes.length * 0.5)];
  const p95Frame = frameTimes[Math.floor(frameTimes.length * 0.95)];

  return {
    name,
    rawBytes: bytes.length,
    gzipBytes: zlib.gzipSync(bytes, { level: 9 }).length,
    fft1000Ms: +fftMs.toFixed(2),
    fftPerSec: Math.round(1000 / (fftMs / 1000)),
    fftBeats,
    avgFrameMs: +avgFrame.toFixed(2),
    p50FrameMs: +p50Frame.toFixed(2),
    p95FrameMs: +p95Frame.toFixed(2),
    fps: +(1000 / avgFrame).toFixed(1),
    renderBeats,
  };
}

const blood = await benchEngine("Blood 0.0.28 (WASM32)", bloodWasm);
const rust = await benchEngine("Rust 1.85.1 (WASM32)", rustWasm);

console.log(JSON.stringify({ blood, rust }, null, 2));
