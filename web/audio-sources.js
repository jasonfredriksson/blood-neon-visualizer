export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const EXTENSIONS = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|webm)$/i;
const SOURCES = {
  default: "Last Tango",
  file: "Local audio file",
  microphone: "Microphone",
  display: "Listen to what's playing",
};

const node = (tag, attrs = {}, text = "") => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else el.setAttribute(k, v);
  }
  if (text) el.textContent = text;
  return el;
};

export function validateAudioFile(file) {
  if (!file) return "Choose an audio file, for example song.mp3.";
  const mime = (file.type || "").toLowerCase();
  const ext = EXTENSIONS.test(file.name || "");
  const validMime = mime.startsWith("audio/") || mime === "video/webm";
  if (!validMime && !(ext && (!mime || mime === "application/octet-stream"))) {
    return "Unsupported file type. Choose an audio file such as MP3, WAV, OGG, M4A, FLAC or WebM.";
  }
  if (!ext && !validMime) return "Unsupported file type. Choose an audio file.";
  if (file.size === 0) return "This audio file is empty. Choose another file.";
  if (file.size > MAX_AUDIO_BYTES) {
    return "This file is " + (file.size / 1024 / 1024).toFixed(1) + " MB. The maximum size is 50 MB.";
  }
  return "";
}

export class AudioSources {
  constructor({ audio, ensureGraph, onState }) {
    this.audio = audio;
    this.ensureGraph = ensureGraph;
    this.onState = onState;
    this.mode = "default";
    this.stream = null;
    this.streamNode = null;
    this.objectUrl = null;
    this.fileName = "";
    this.request = 0;
    this.live = false;

    const footer = document.querySelector(".hud-bottom .control-group");
    this.footer = footer;
    const oldLabel = footer.querySelector(".file-btn");
    const existingInput = document.getElementById("audio-upload");

    this.toggle = node("button", { id: "btn-audio", type: "button", class: "btn btn-chip", "data-testid": "btn-audio", "aria-expanded": "false", "aria-controls": "audio-panel" }, "Audio source");
    footer.append(this.toggle);

    this.panel = node("aside", { id: "audio-panel", class: "controls-panel audio-panel", "aria-labelledby": "audio-heading", "data-testid": "audio-panel", hidden: "" });
    this.panel.append(node("div", { class: "controls-header" }));
    const header = this.panel.firstChild;
    header.append(node("h2", { id: "audio-heading" }, "AUDIO SOURCE"));
    const close = node("button", { type: "button", class: "btn btn-small", "aria-label": "Close audio source panel", "data-testid": "audio-close" }, "✕");
    header.append(close);
    const body = node("div", { class: "controls-body" });
    this.body = body;
    this.panel.append(body);
    document.querySelector(".stage").append(this.panel);

    const selectRow = node("div", { class: "param-row" });
    this.select = node("select", { id: "audio-source", "data-testid": "audio-source", "aria-describedby": "audio-source-help audio-source-error" });
    for (const [value, label] of Object.entries(SOURCES)) this.select.append(node("option", { value }, label));
    this.select.className = "audio-select";
    this.selectError = node("div", { id: "audio-source-error", class: "field-error", role: "alert", "data-testid": "audio-source-error" });
    selectRow.append(node("label", { for: "audio-source" }, "Audio source"), this.select,
      node("div", { id: "audio-source-help", class: "param-help" }, "Choose what drives the visualizer. Audio is processed only in your browser."),
      this.selectError);
    body.append(selectRow);

    this.sections = {};
    for (const mode of Object.keys(SOURCES)) {
      this.sections[mode] = node("section", { class: "audio-section", "data-testid": "audio-section-" + mode });
      this.sections[mode].hidden = mode !== "default";
      body.append(this.sections[mode]);
    }
    this.sections.default.append(node("p", {}, "Jason Fredriksson — Last Tango. Use the play button below to start or pause the track."));

    // Keep the original footer shortcut, with a separate visible file input in the panel.
    this.file = existingInput;
    const file = existingInput;
    file.setAttribute("accept", "audio/*,.mp3,.wav,.ogg,.m4a,.flac,.opus");
    file.setAttribute("aria-describedby", "audio-file-help audio-file-error");
    file.className = "audio-file-input";
    this.drop = node("div", { class: "audio-drop", "data-testid": "audio-drop" });
    this.fileError = node("div", { id: "audio-file-error", class: "field-error", role: "alert", "data-testid": "audio-file-error" });
    this.drop.append(
      node("label", { for: "audio-upload", class: "audio-label" }, "Local audio file"),
      node("p", {}, "Drag and drop an audio file here, or choose one below."),
      file,
      node("div", { id: "audio-file-help", class: "param-help" }, "For example song.mp3. Audio files up to 50 MB. The file stays on your device and is never uploaded.")
    );
    this.sections.file.append(this.drop, this.fileError);
    oldLabel?.remove();

    this.micButton = node("button", { type: "button", class: "btn btn-primary", "data-testid": "audio-mic-start" }, "Start microphone");
    this.sections.microphone.append(
      node("p", {}, "Start the microphone and allow access when your browser asks. Microphone audio only drives the visuals and is not played back through your speakers."),
      this.micButton
    );

    this.displayButton = node("button", { type: "button", class: "btn btn-primary", "data-testid": "audio-display-start" }, "Share tab or screen audio");
    const steps = node("ol", { "data-testid": "audio-display-steps" });
    for (const text of [
      "Select Share tab or screen audio.",
      "In Chrome or Edge, choose a tab such as Spotify Web Player and turn on Share tab audio / Also share tab audio.",
      "On Windows, you can instead choose Entire screen and turn on Share system audio.",
      "Select Share. Only the audio is analyzed; the shared video is disabled."
    ]) steps.append(node("li", {}, text));
    this.support = node("p", { class: "param-help", "data-testid": "audio-display-support" },
      "Browser support: Chrome and Edge on desktop work best. Safari and Firefox may not share audio; if no audio is available, use a local file or the microphone. Mobile browsers generally cannot capture tab or system audio.");
    this.sections.display.append(steps, this.displayButton, this.support);

    this.stopButton = node("button", { type: "button", class: "btn", "data-testid": "audio-stop", hidden: "" }, "Stop capturing");
    this.status = node("p", { class: "audio-status", role: "status", "aria-live": "polite", "data-testid": "audio-status" }, "Ready to play Last Tango.");
    body.append(this.stopButton, this.status);

    this.toggle.addEventListener("click", () => this.setOpen(this.panel.hidden));
    close.addEventListener("click", () => { this.setOpen(false); this.toggle.focus(); });
    this.panel.addEventListener("keydown", e => {
      if (e.key === "Escape") { this.setOpen(false); this.toggle.focus(); }
    });
    this.select.addEventListener("change", () => this.choose(this.select.value));
    this.file.addEventListener("change", () => {
      const chosen = this.file.files?.[0];
      if (chosen) this.loadFile(chosen);
      this.file.value = "";
    });
    this.micButton.addEventListener("click", () => this.startCapture("microphone"));
    this.displayButton.addEventListener("click", () => this.startCapture("display"));
    this.stopButton.addEventListener("click", () => this.stopCapture("Capture stopped."));

    let dragDepth = 0;
    const hasFiles = e => Array.from(e.dataTransfer?.types || []).includes("Files");
    window.addEventListener("dragenter", e => {
      if (!hasFiles(e)) return;
      e.preventDefault(); dragDepth++;
      document.body.classList.add("audio-dragging");
    });
    window.addEventListener("dragover", e => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
    window.addEventListener("dragleave", e => {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) document.body.classList.remove("audio-dragging");
    });
    window.addEventListener("drop", e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove("audio-dragging");
      this.setOpen(true);
      if (this.mode !== "file") this.choose("file");
      const files = e.dataTransfer.files;
      if (files.length !== 1) { this.fileProblem("Drop one audio file at a time."); return; }
      this.loadFile(files[0]);
    });
    window.addEventListener("pagehide", () => this.releaseStream());

    this.audio.addEventListener("error", () => {
      if (this.mode === "file" && this.objectUrl) {
        this.fileProblem("This browser could not play that audio file. Try another file, such as an MP3 or WAV.");
        this.onState(false);
      } else if (this.mode === "default") {
        this.status.textContent = "Last Tango could not be loaded. Try reloading the page.";
      }
    });

    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) {
      this.micButton.disabled = true;
      this.sections.microphone.append(node("p", { class: "param-help" }, "Microphone capture is unavailable. Use a supported browser over HTTPS or localhost."));
    }
    if (!md?.getDisplayMedia) {
      this.displayButton.disabled = true;
      this.sections.display.append(node("p", { class: "field-error", "data-testid": "audio-display-unavailable" }, "Tab and screen capture is unavailable in this browser. Use desktop Chrome or Edge over HTTPS, or choose a local file or microphone."));
    }
  }

  setOpen(open) {
    this.panel.hidden = !open;
    this.toggle.setAttribute("aria-expanded", String(open));
    if (open && !document.getElementById("controls-panel").hidden && window.innerWidth < 1100) {
      document.getElementById("controls-close").click();
    }
  }

  choose(mode) {
    if (!Object.hasOwn(SOURCES, mode)) {
      this.selectError.textContent = "Choose one of the listed audio sources.";
      this.select.setAttribute("aria-invalid", "true");
      this.select.value = this.mode;
      return;
    }
    this.selectError.textContent = "";
    this.select.setAttribute("aria-invalid", "false");
    this.request++;
    this.releaseStream();
    this.audio.pause();
    this.onState(false);
    this.revokeFile();
    this.mode = mode;
    this.select.value = mode;
    for (const [key, section] of Object.entries(this.sections)) section.hidden = key !== mode;
    this.fileProblem("");
    this.audio.removeAttribute("src");
    if (mode === "default") {
      this.audio.src = "./audio/last-tango.mp3";
      this.audio.load();
      this.status.textContent = "Ready to play Last Tango.";
    } else {
      this.audio.load();
      this.status.textContent = mode === "file" ? "Choose or drop a local audio file." :
        mode === "microphone" ? "Select Start microphone to begin." : "Share a tab or screen with audio to begin.";
    }
    this.credit();
  }

  credit() {
    const credit = document.querySelector('[data-testid="track-credit"]');
    credit.replaceChildren();
    if (this.mode === "default") {
      credit.append("Audio: ", node("strong", {}, '"Last Tango"'), " — Original Track by Jason Fredriksson");
    } else {
      const text = this.mode === "file" ? (this.fileName || "Local audio file") : SOURCES[this.mode];
      credit.append("Audio: ", node("strong", {}, text));
    }
    this.onState(this.isPlaying());
  }

  revokeFile() {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    this.fileName = "";
  }

  fileProblem(message) {
    this.fileError.textContent = message;
    this.file.setAttribute("aria-invalid", String(Boolean(message)));
  }

  async loadFile(file) {
    const error = validateAudioFile(file);
    if (error) {
      this.fileProblem(error);
      this.status.textContent = "The selected file was not loaded.";
      return;
    }
    this.fileProblem("");
    const request = ++this.request;
    const graph = this.ensureGraph();
    this.status.textContent = "Reading " + file.name + " on your device…";
    try {
      // Read locally to verify the file is accessible; playback streams from a blob URL.
      const header = await file.slice(0, 16).arrayBuffer();
      if (request !== this.request) return;
      if (!header.byteLength) throw new Error("empty");
      this.audio.pause();
      this.revokeFile();
      this.objectUrl = URL.createObjectURL(file);
      this.fileName = file.name;
      this.audio.src = this.objectUrl;
      this.audio.load();
      this.credit();
      await graph?.audioCtx?.resume();
      if (request !== this.request) return;
      await this.audio.play();
      if (request !== this.request) return;
      this.status.textContent = "Playing " + file.name + " locally.";
      this.onState(true);
    } catch (err) {
      if (request !== this.request) return;
      if (err?.name === "NotAllowedError" && this.objectUrl) {
        this.status.textContent = "File loaded. Press Play to start it.";
      } else if (err?.name !== "AbortError") {
        this.fileProblem("This browser could not play that audio file. Try another file, such as an MP3 or WAV.");
        this.status.textContent = "The selected file was not loaded.";
      }
      this.onState(this.isPlaying());
    }
  }

  releaseStream() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
    }
    this.streamNode?.disconnect();
    this.stream = null;
    this.streamNode = null;
    this.live = false;
    if (this.stopButton) this.stopButton.hidden = true;
  }

  stopCapture(message = "Capture stopped.") {
    this.request++;
    this.releaseStream();
    this.status.textContent = message;
    this.onState(false);
  }

  async startCapture(mode) {
    if (this.mode !== mode) return;
    const request = ++this.request;
    this.releaseStream();
    this.onState(false);
    this.selectError.textContent = "";
    const graph = this.ensureGraph();
    let stream;
    try {
      this.status.textContent = mode === "microphone" ? "Waiting for microphone permission…" : "Choose what to share…";
      if (mode === "microphone") {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false }, video: false });
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, systemAudio: "include", selfBrowserSurface: "exclude" });
      }
      if (request !== this.request || this.mode !== mode) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        stream.getTracks().forEach(t => t.stop());
        throw Object.assign(new Error("No audio was shared. Try again and enable Share tab audio or Share system audio in the sharing dialog."), { name: "NoSharedAudio" });
      }
      for (const video of stream.getVideoTracks()) video.enabled = false;
      this.stream = new MediaStream(audioTracks);
      const ctx = graph.audioCtx;
      if (ctx.state === "suspended") await ctx.resume();
      if (request !== this.request) { stream.getTracks().forEach(t => t.stop()); return; }
      this.streamNode = ctx.createMediaStreamSource(this.stream);
      this.streamNode.connect(graph.analyser);
      this.live = true;
      this.stopButton.hidden = false;
      audioTracks[0].onended = () => {
        if (this.mode === mode) this.stopCapture("Sharing or microphone capture ended.");
      };
      this.status.textContent = mode === "microphone" ? "Listening to the microphone." : "Listening to shared tab or system audio.";
      this.onState(true);
    } catch (err) {
      stream?.getTracks().forEach(t => t.stop());
      if (request !== this.request) return;
      this.releaseStream();
      let message;
      if (err?.name === "NoSharedAudio") message = err.message;
      else if (err?.name === "NotAllowedError") message = mode === "microphone" ?
        "Microphone permission was denied. Allow microphone access in your browser settings and try again." :
        "Screen or tab sharing was cancelled or blocked. Try again and allow sharing with audio.";
      else if (err?.name === "NotFoundError") message = mode === "microphone" ? "No microphone was found. Connect a microphone and try again." : "No screen or tab was available to share.";
      else message = "Could not start audio capture. Check your browser permissions and try again.";
      this.selectError.textContent = message;
      this.status.textContent = "Audio capture is not active.";
      this.onState(false);
    }
  }

  isPlaying() {
    if (this.mode === "microphone" || this.mode === "display") return this.live;
    return !this.audio.paused && !this.audio.ended;
  }

  routeOutput(graph) {
    graph.analyser.disconnect();
    // Live captures must not be echoed back to the speakers.
    if (this.mode === "default" || this.mode === "file") graph.analyser.connect(graph.audioCtx.destination);
  }

  async togglePlay() {
    if (this.mode === "microphone" || this.mode === "display") {
      if (this.live) this.stopCapture();
      else await this.startCapture(this.mode);
      return;
    }
    const graph = this.ensureGraph();
    if (this.mode === "file" && !this.objectUrl) {
      this.setOpen(true);
      this.fileProblem("Choose or drop an audio file before pressing Play.");
      return;
    }
    if (this.audio.paused) {
      try {
        await graph.audioCtx.resume();
        await this.audio.play();
        this.onState(true);
        this.status.textContent = "Playing " + (this.mode === "default" ? "Last Tango." : this.fileName + " locally.");
      } catch (err) {
        this.status.textContent = "Could not start playback: " + (err?.message || "try again.");
        this.onState(false);
      }
    } else {
      this.audio.pause();
      this.onState(false);
      this.status.textContent = "Paused.";
    }
  }

  updatePlaybackButton(button) {
    const playing = this.isPlaying();
    if (this.mode === "microphone") button.textContent = playing ? "■ Stop microphone" : "▶ Start microphone";
    else if (this.mode === "display") button.textContent = playing ? "■ Stop listening" : "▶ Listen to what's playing";
    else {
      const name = this.mode === "default" ? '"Last Tango"' : "local file";
      button.textContent = (playing ? "⏸ Pause " : "▶ Play ") + name;
    }
  }
}
