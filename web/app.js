import { AudioSources } from "./audio-sources.js";
import { SpotifyPanel } from "./spotify.js";
import { ControlsPanel } from "./controls.js";
import { AdaptiveQuality } from "./quality.js";

// Thin BLOOM-style host: copies raw 1024-sample PCM into WASM linear memory,
// calls render_frame (all FFT, beat detection, particles, rings, and neon rendering happen in Blood/Rust WASM),
// and blits the resulting RGBA pixel buffer directly to <canvas>.

const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const audioEl = document.getElementById("audio");

const btnPlay = document.getElementById("btn-play");
const btnBlood = document.getElementById("btn-blood");
const btnRust = document.getElementById("btn-rust");
const titleSelect = document.getElementById("title-mode");

const hudEngine = document.querySelector('[data-testid="hud-engine"]');
const hudWasmSize = document.querySelector('[data-testid="hud-wasm-size"]');
const hudFrameMs = document.querySelector('[data-testid="hud-frame-ms"]');
const hudFps = document.querySelector('[data-testid="hud-fps"]');
const hudBeats = document.querySelector('[data-testid="hud-beats"]');

const params = new URLSearchParams(window.location.search);
if (params.get("hud") === "0") document.body.classList.add("hud-hidden");

const W = Number(params.get("w")) || 960;
const H = Number(params.get("h")) || 540;
canvas.width = W;
canvas.height = H;

const FFT_SIZE = 1024;
const OFF_BEAT_COUNT = 2735;

let audioCtx = null;
let analyser = null;
let mediaSource = null;
let isPlaying = false;
let pcmScratch = new Float32Array(FFT_SIZE);

let activeEngineName = params.get("engine") === "rust" ? "rust" : "blood";
let engine = null;
let imageData = ctx.createImageData(W, H);
const controls = new ControlsPanel(() => {
  titleSelect.value = String(controls.values.title);
  if (engine) controls.applyTo(engine.exports, engine.statePtr, engine.stateLen);
});
titleSelect.value = String(controls.values.title);
const quality = new AdaptiveQuality(controls);

const ENGINES = {
  blood: { label: "Blood 0.0.28", url: "./blood_visualizer.wasm" },
  rust: { label: "Rust 1.85.1", url: "./rust_visualizer.wasm" },
};

async function loadEngine(kind) {
  const meta = ENGINES[kind] || ENGINES.blood;
  const resp = await fetch(meta.url);
  if (!resp.ok) throw new Error("Failed to fetch " + meta.url);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = instance.exports;
  if (e.__wasm_call_ctors) e.__wasm_call_ctors();

  const stateLen = e.state_len() >>> 0;
  const samplesPtr = e.blood_alloc(FFT_SIZE * 4, 16) >>> 0;
  const pixelsPtr = e.blood_alloc(W * H * 4, 16) >>> 0;
  const statePtr = e.blood_alloc(stateLen * 4, 16) >>> 0;
  e.init_state(statePtr, stateLen);

  controls.applyTo(e, statePtr, stateLen);
  activeEngineName = kind;
  engine = { kind, label: meta.label, exports: e, stateLen, samplesPtr, pixelsPtr, statePtr, byteLength: bytes.byteLength };
  hudEngine.textContent = meta.label;
  hudWasmSize.textContent = (bytes.byteLength / 1024).toFixed(1) + " KB";
  btnBlood.classList.toggle("active", kind === "blood");
  btnRust.classList.toggle("active", kind === "rust");
  window.__VISUALIZER_READY__ = true;
  window.__VISUALIZER_ENGINE__ = kind;
}

function ensureAudioGraph() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    mediaSource = audioCtx.createMediaElementSource(audioEl);
    mediaSource.connect(analyser);
    analyser.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function fillSyntheticPulse(out, t) {
  // Energetic 124 BPM preview pulse when audio is paused so the neon canvas is immediately alive
  const period = 60 / 124;
  const phase = t % period;
  const kickEnv = Math.exp(-phase * 15);
  const arpFreq = [220, 277.18, 329.63, 440][Math.floor(t * 4) % 4];
  for (let i = 0; i < FFT_SIZE; i++) {
    const st = t + i / 44100;
    const kick = Math.sin(2 * Math.PI * (52 + 85 * kickEnv) * st) * kickEnv * 0.85;
    const synth = Math.sin(2 * Math.PI * arpFreq * st) * 0.22 + Math.sin(2 * Math.PI * (arpFreq * 3) * st) * 0.12;
    out[i] = Math.max(-1, Math.min(1, kick + synth));
  }
}

function setPlaying(playing) {
  isPlaying = playing;
  if (audioSources) {
    audioSources.updatePlaybackButton(btnPlay);
    if (audioCtx) audioSources.routeOutput({ audioCtx, analyser });
  }
}

let audioSources = null;
audioSources = new AudioSources({
  audio: audioEl,
  ensureGraph: () => { ensureAudioGraph(); return { audioCtx, analyser }; },
  onState: setPlaying,
});
new SpotifyPanel(controls, audioSources.body);

audioEl.addEventListener("play", () => setPlaying(true));
audioEl.addEventListener("pause", () => setPlaying(audioSources.isPlaying()));

btnPlay.addEventListener("click", () => audioSources.togglePlay());
btnBlood.addEventListener("click", () => loadEngine("blood"));
btnRust.addEventListener("click", () => loadEngine("rust"));
titleSelect.addEventListener("change", () => controls.set("title", titleSelect.value));
let lastTs = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;
let msAccum = 0;

function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  const elapsed = now - lastTs;
  lastTs = now;
  const timeSec = isPlaying ? audioEl.currentTime : now / 1000;

  if (engine) {
    if (isPlaying && analyser) {
      analyser.getFloatTimeDomainData(pcmScratch);
    } else {
      fillSyntheticPulse(pcmScratch, timeSec);
    }

    const e = engine.exports;
    new Float32Array(e.memory.buffer, engine.samplesPtr, FFT_SIZE).set(pcmScratch);

    const r0 = performance.now();
    e.render_frame(
      engine.samplesPtr,
      FFT_SIZE,
      engine.pixelsPtr,
      W * H * 4,
      engine.statePtr,
      engine.stateLen,
      W,
      H,
      timeSec,
      dt,
    );
    const renderMs = performance.now() - r0;

    // Pure blit: copy WASM RGBA buffer straight to canvas
    const wasmPixels = new Uint8ClampedArray(e.memory.buffer, engine.pixelsPtr, W * H * 4);
    imageData.data.set(wasmPixels);
    ctx.putImageData(imageData, 0, 0);

    quality.frame(elapsed);
    fpsFrames += 1;
    fpsAccum += dt;
    msAccum += renderMs;
    if (fpsAccum >= 0.35) {
      hudFps.textContent = Math.round(fpsFrames / fpsAccum) + " FPS";
      hudFrameMs.textContent = (msAccum / fpsFrames).toFixed(1) + " ms";
      const updatedState = new Float32Array(e.memory.buffer, engine.statePtr, engine.stateLen);
      hudBeats.textContent = String(Math.round(updatedState[OFF_BEAT_COUNT]));
      fpsFrames = 0;
      fpsAccum = 0;
      msAccum = 0;
    }
  }

  requestAnimationFrame(tick);
}

window.__visualizerGetParam = (id) => {
  if (!engine) return null;
  return engine.exports.get_param(engine.statePtr, engine.stateLen, id);
};

window.__visualizerGetEffectiveParticles = () => engine ? engine.exports.get_param(engine.statePtr, engine.stateLen, 16) : null;

await loadEngine(activeEngineName);
requestAnimationFrame(tick);
