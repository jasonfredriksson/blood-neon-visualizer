import { ControlsPage } from "./ControlsPage.mjs";

export class AudioPage extends ControlsPage {
  constructor(page, info) {
    super(page, info);
    this.audioPanel = this.page.getByTestId("audio-panel");
    this.audioToggle = this.healable.getByTestId("btn-audio");
    this.source = this.page.getByTestId("audio-source");
    this.sourceAction = this.healable.getByTestId("audio-source");
    this.file = this.page.getByTestId("audio-upload");
    this.fileError = this.page.getByTestId("audio-file-error");
    this.audioStatus = this.page.getByTestId("audio-status");
    this.sourceError = this.page.getByTestId("audio-source-error");
    this.mic = this.healable.getByTestId("audio-mic-start");
    this.display = this.healable.getByTestId("audio-display-start");
    this.stop = this.healable.getByTestId("audio-stop");
    this.displaySteps = this.page.getByTestId("audio-display-steps");
    this.support = this.page.getByTestId("audio-display-support");
    this.unavailable = this.page.getByTestId("audio-display-unavailable");
    this.spotifyConnect = this.page.getByTestId("spotify-connect");
    this.spotifyConnectAction = this.healable.getByTestId("spotify-connect");
    this.spotifyDisconnect = this.healable.getByTestId("spotify-disconnect");
    this.spotifyStatus = this.page.getByTestId("spotify-status");
    this.spotifyTitle = this.page.getByTestId("spotify-title");
    this.spotifyArtist = this.page.getByTestId("spotify-artist");
    this.spotifyArt = this.page.getByTestId("spotify-album-art");
  }

  async openAudio() {
    if (!(await this.audioPanel.isVisible())) await this.audioToggle.click();
  }
  async selectSource(value) { await this.sourceAction.selectOption(value); }
  async upload(file) { await this.file.setInputFiles(file); }
  async startMic() { await this.mic.click(); }
  async startDisplay() { await this.display.click(); }
  async stopCapture() { await this.stop.click(); }

  async mockCapture(options = {}) {
    await this.page.addInitScript((opts) => {
      const state = { micCalls: 0, displayCalls: 0, displayOptions: null, streams: [], analysers: 0 };
      window.__captureMock = state;
      const make = () => {
        const ctx = new AudioContext();
        const oscillator = ctx.createOscillator();
        const dest = ctx.createMediaStreamDestination();
        oscillator.frequency.value = 110;
        oscillator.connect(dest);
        oscillator.start();
        ctx.resume();
        return { ctx, dest };
      };
      const md = navigator.mediaDevices;
      Object.defineProperty(md, "getUserMedia", { configurable: true, value: async () => {
        state.micCalls++;
        if (opts.denyMic) throw new DOMException("Denied", "NotAllowedError");
        const { dest } = make();
        state.streams.push(dest.stream);
        return dest.stream;
      } });
      Object.defineProperty(md, "getDisplayMedia", { configurable: true, value: opts.unsupported ? undefined : async (constraints) => {
        state.displayCalls++;
        state.displayOptions = constraints;
        if (opts.denyDisplay) throw new DOMException("Cancelled", "NotAllowedError");
        const canvas = document.createElement("canvas");
        const video = canvas.captureStream(5);
        const tracks = [...video.getVideoTracks()];
        if (!opts.noAudio) tracks.push(...make().dest.stream.getAudioTracks());
        const stream = new MediaStream(tracks);
        state.streams.push(stream);
        return stream;
      } });

      // Observe which audio nodes are connected to the analyser.
      const original = AudioNode.prototype.connect;
      state.connections = [];
      AudioNode.prototype.connect = function (destination, ...rest) {
        if (destination instanceof AnalyserNode) {
          state.connections.push({ type: this.constructor.name, analyser: destination });
        }
        return original.call(this, destination, ...rest);
      };
      const originalCreate = AudioContext.prototype.createAnalyser;
      AudioContext.prototype.createAnalyser = function (...args) {
        state.analysers++;
        return originalCreate.apply(this, args);
      };
    }, options);
  }

  async captureState() {
    return this.page.evaluate(() => {
      const s = window.__captureMock;
      const last = s.connections.at(-1);
      const samples = new Float32Array(1024);
      if (last) last.analyser.getFloatTimeDomainData(samples);
      return {
        micCalls: s.micCalls,
        displayCalls: s.displayCalls,
        displayAudio: s.displayOptions?.audio ?? null,
        analysers: s.analysers,
        connections: s.connections.map(c => c.type),
        sameAnalyser: s.connections.every(c => c.analyser === s.connections[0].analyser),
        tracks: s.streams.flatMap(st => st.getTracks().map(t => ({ kind: t.kind, state: t.readyState }))),
        level: Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length),
        mediaSrc: document.querySelector("#audio").src,
        mediaPaused: document.querySelector("#audio").paused,
      };
    });
  }

  async endCapture() {
    await this.page.evaluate(() => {
      const stream = window.__captureMock.streams.at(-1);
      const track = stream.getAudioTracks()[0];
      track.stop();
      track.onended?.(new Event("ended"));
    });
  }

  static wav(seconds = 1) {
    const rate = 8000, count = rate * seconds;
    const b = Buffer.alloc(44 + count * 2);
    b.write("RIFF",0); b.writeUInt32LE(36+count*2,4); b.write("WAVE",8);
    b.write("fmt ",12); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20);
    b.writeUInt16LE(1,22); b.writeUInt32LE(rate,24); b.writeUInt32LE(rate*2,28);
    b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write("data",36);
    b.writeUInt32LE(count*2,40);
    for(let i=0;i<count;i++) b.writeInt16LE(Math.round(Math.sin(i/rate*2*Math.PI*220)*12000),44+i*2);
    return { name: "local-song.wav", mimeType: "audio/wav", buffer: b };
  }

  async dropFile({ oversize = false, invalid = false } = {}) {
    await this.page.evaluate(({ oversize, invalid }) => {
      const rate=8000, count=rate;
      const buffer=new ArrayBuffer(44+count*2);
      const v=new DataView(buffer);
      const text=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
      text(0,"RIFF");v.setUint32(4,36+count*2,true);text(8,"WAVE");text(12,"fmt ");
      v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
      v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);
      v.setUint16(34,16,true);text(36,"data");v.setUint32(40,count*2,true);
      const file=invalid ? new File(["hello"],"notes.txt",{type:"text/plain"}) : new File([buffer],"dropped.wav",{type:"audio/wav"});
      if(oversize) Object.defineProperty(file,"size",{value:51*1024*1024});
      const dt=new DataTransfer();
      dt.items.add(file);
      window.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:dt}));
    },{oversize,invalid});
  }
}
