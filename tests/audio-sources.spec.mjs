import { test, expect } from "./fixtures.mjs";
import { AudioPage } from "./pages/AudioPage.mjs";
import { PARAMS } from "../web/params.js";

const idx = key => PARAMS.findIndex(p => p.key === key);

test.describe("Audio sources", () => {
  test("defaults to Last Tango and switches between all sources", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.mockCapture();
    await viz.goto();
    await viz.openAudio();
    await expect(viz.source).toHaveValue("default");
    expect((await viz.captureState()).micCalls).toBe(0);

    await viz.selectSource("microphone");
    await expect(viz.audioStatus).toContainText("Start microphone");
    await viz.startMic();
    await expect(viz.audioStatus).toContainText("Listening to the microphone");
    await expect.poll(async () => (await viz.captureState()).level).toBeGreaterThan(0.01);

    await viz.selectSource("display");
    await expect(viz.displaySteps).toContainText("Spotify");
    await expect(viz.support).toContainText("Safari and Firefox");
    let state = await viz.captureState();
    expect(state.tracks.filter(t => t.kind === "audio").every(t => t.state === "ended")).toBeTruthy();

    await viz.startDisplay();
    await expect(viz.audioStatus).toContainText("Listening to shared");
    await expect.poll(async () => (await viz.captureState()).level).toBeGreaterThan(0.01);
    state = await viz.captureState();
    expect(state.displayAudio).toBe(true);
    expect(state.analysers).toBe(1);
    expect(state.sameAnalyser).toBeTruthy();
    expect(state.connections).toEqual(["MediaElementAudioSourceNode","MediaStreamAudioSourceNode","MediaStreamAudioSourceNode"]);

    await viz.endCapture();
    await expect(viz.audioStatus).toContainText("ended");
    await viz.selectSource("default");
    await expect(viz.trackCredit).toContainText("Last Tango");
    state = await viz.captureState();
    expect(state.mediaSrc).toContain("/audio/last-tango.mp3");
  });

  test("loads local files by choosing and dropping without uploading", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.mockCapture();
    const writes = [];
    healablePage.page.on("request", r => { if (!["GET","HEAD"].includes(r.method())) writes.push(r.url()); });
    await viz.goto();
    await viz.openAudio();
    await viz.selectSource("file");
    await viz.upload(AudioPage.wav());
    await expect(viz.audioStatus).toContainText("Playing local-song.wav locally.");
    await expect(viz.trackCredit).toContainText("local-song.wav");
    let state = await viz.captureState();
    expect(state.mediaSrc).toMatch(/^blob:/);
    await expect.poll(async () => (await viz.captureState()).level).toBeGreaterThan(0.01);

    await viz.dropFile();
    await expect(viz.audioStatus).toContainText("Playing dropped.wav locally.");
    expect(writes).toEqual([]);
  });

  test("rejects unsupported, empty, oversized and corrupt files", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.goto();
    await viz.openAudio();
    await viz.selectSource("file");

    await viz.upload({ name:"notes.txt", mimeType:"text/plain", buffer:Buffer.from("hello") });
    await expect(viz.fileError).toContainText("Unsupported file type");
    await expect(viz.file).toHaveAttribute("aria-invalid","true");

    await viz.upload({ name:"empty.mp3", mimeType:"audio/mpeg", buffer:Buffer.alloc(0) });
    await expect(viz.fileError).toContainText("empty");

    await viz.dropFile({oversize:true});
    await expect(viz.fileError).toContainText("maximum size is 50 MB");

    await viz.upload({ name:"broken.mp3", mimeType:"audio/mpeg", buffer:Buffer.from("not audio") });
    await expect(viz.fileError).toContainText("could not play");

    await viz.upload(AudioPage.wav());
    await expect(viz.fileError).toBeHidden();
    await expect(viz.file).toHaveAttribute("aria-invalid","false");
    await expect(viz.audioStatus).toContainText("Playing local-song.wav");
  });

  test("explains when shared content has no audio", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.mockCapture({noAudio:true});
    await viz.goto();
    await viz.openAudio();
    await viz.selectSource("display");
    await viz.startDisplay();
    await expect(viz.sourceError).toContainText("No audio was shared");
    expect((await viz.captureState()).tracks.every(t => t.state === "ended")).toBeTruthy();
  });

  test("reports denied microphone permission", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.mockCapture({denyMic:true});
    await viz.goto();
    await viz.openAudio();
    await viz.selectSource("microphone");
    await viz.startMic();
    await expect(viz.sourceError).toContainText("Microphone permission was denied");
  });

  test("reports unsupported display capture", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.mockCapture({unsupported:true});
    await viz.goto();
    await viz.openAudio();
    await viz.selectSource("display");
    await expect(viz.unavailable).toBeVisible();
  });

  test("disables Spotify until a client ID is configured", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    await viz.goto();
    await viz.openAudio();
    await expect(viz.spotifyConnect).toBeDisabled();
    await expect(viz.spotifyStatus).toContainText("not configured");
  });

  test("connects Spotify with PKCE and applies boosted album colors", async ({ healablePage }) => {
    const viz = new AudioPage(healablePage);
    let authorize;
    let tokenBody;
    await healablePage.page.route("**/spotify-config.js", route => route.fulfill({
      contentType:"text/javascript",
      body:'export const SPOTIFY_CLIENT_ID = "0123456789abcdef0123456789abcdef";'
    }));
    await healablePage.page.route("https://accounts.spotify.com/authorize?**", async route => {
      authorize = new URL(route.request().url());
      const callback = new URL(authorize.searchParams.get("redirect_uri"));
      callback.searchParams.set("code","test-code");
      callback.searchParams.set("state",authorize.searchParams.get("state"));
      await route.fulfill({status:302,headers:{location:callback.href}});
    });
    await healablePage.page.route("https://accounts.spotify.com/api/token", async route => {
      tokenBody = new URLSearchParams(route.request().postData());
      await route.fulfill({json:{access_token:"test-access",refresh_token:"test-refresh",expires_in:3600}});
    });
    await healablePage.page.route("https://api.spotify.com/v1/me/player/currently-playing**", route => route.fulfill({
      json:{is_playing:true,item:{id:"track1",name:"Test Track",artists:[{name:"Test Artist"}],album:{images:[{url:"https://i.scdn.co/test.svg"}]}}}
    }));
    await healablePage.page.route("https://i.scdn.co/test.svg", route => route.fulfill({
      contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*"},
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#176660"/><rect width="12" height="32" fill="#661744"/></svg>'
    }));

    await viz.goto("?scene=1&shape=2");
    await viz.openAudio();
    await viz.spotifyConnectAction.click();
    await expect(viz.spotifyTitle).toHaveText("Test Track");
    await expect(viz.spotifyArtist).toHaveText("Test Artist");
    await expect(viz.spotifyArt).toHaveAttribute("src","https://i.scdn.co/test.svg");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorize.searchParams.get("code_challenge")).toBeTruthy();
    expect(tokenBody.get("code_verifier")).toBeTruthy();
    expect(tokenBody.has("client_secret")).toBeFalsy();
    expect(new URL(viz.currentUrl()).searchParams.has("code")).toBeFalsy();

    await expect.poll(async () => (await viz.wasmValues())[idx("palette")]).toBe(5);
    const values = await viz.wasmValues();
    expect(values[idx("scene")]).toBe(1);
    for (const key of ["c1","c2","c3"]) {
      const c=values[idx(key)];
      expect(Math.max((c>>16)&255,(c>>8)&255,c&255)).toBe(255);
    }
    await viz.spotifyDisconnect.click();
    await expect(viz.spotifyStatus).toContainText("Spotify disconnected");
    await expect(viz.spotifyConnect).toBeVisible();
  });
});
