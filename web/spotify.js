import { SPOTIFY_CLIENT_ID } from "./spotify-config.js";

const TOKEN_KEY = "blood-spotify-token";
const AUTH_KEY = "blood-spotify-auth";
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

function store(key, value) {
  try {
    if (value === undefined) return JSON.parse(sessionStorage.getItem(key) || "null");
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { return null; }
  return null;
}
function el(tag, attrs = {}, text = "") {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text) n.textContent = text;
  return n;
}

export function neonColor(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 24) return null;
  let h;
  if (max === r) h = ((g - b) / d + 6) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return hueToHex(h);
}
export function hueToHex(h) {
  h = ((h % 6) + 6) % 6;
  const x = Math.round(255 * (1 - Math.abs((h % 2) - 1)));
  const rgb = [[255,x,0],[x,255,0],[0,255,x],[0,x,255],[x,0,255],[255,0,x]][Math.min(5, Math.floor(h))];
  return "#" + rgb.map(v => v.toString(16).padStart(2, "0")).join("");
}
export function extractPalette(data) {
  const bins = Array.from({ length: 12 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min;
    if (d < 24 || max < 30) continue;
    let h;
    if (max === r) h = ((g-b)/d + 6) % 6;
    else if (max === g) h = (b-r)/d + 2;
    else h = (r-g)/d + 4;
    const bin = bins[Math.min(11, Math.floor(h * 2))];
    const w = d / 255;
    bin.weight += w; bin.r += r*w; bin.g += g*w; bin.b += b*w;
  }
  const ranked = bins.map((b,i) => ({...b,i})).filter(b => b.weight > 0).sort((a,b) => b.weight-a.weight);
  if (!ranked.length) return ["#ff003c", "#00f5ff", "#ff14b4"];
  const chosen = [];
  for (const b of ranked) {
    if (chosen.every(c => Math.min(Math.abs(c.i-b.i), 12-Math.abs(c.i-b.i)) >= 2)) chosen.push(b);
    if (chosen.length === 3) break;
  }
  const colors = chosen.map(b => neonColor(b.r/b.weight, b.g/b.weight, b.b/b.weight));
  const base = chosen[0].i / 2;
  for (const offset of [3, 2, 4, 1]) {
    if (colors.length >= 3) break;
    colors.push(hueToHex(base + offset));
  }
  return colors;
}

function redirectUri() {
  const path = location.pathname.endsWith("/index.html") ? location.pathname.slice(0, -"index.html".length) : location.pathname;
  return location.origin + path;
}

export class SpotifyPanel {
  constructor(controls, container) {
    this.controls = controls;
    this.clientId = typeof SPOTIFY_CLIENT_ID === "string" ? SPOTIFY_CLIENT_ID.trim() : "";
    this.enabled = /^[a-fA-F0-9]{32}$/.test(this.clientId);
    this.timer = null;
    this.track = null;
    this.generation = 0;

    const section = el("section", { class: "control-section audio-section spotify-section", "data-testid": "spotify-section" });
    section.append(el("h3", {}, "Spotify now playing"));
    section.append(el("p", { class: "param-help" }, "Connect Spotify to show track information and set neon colors from album art. To visualize Spotify audio, use Listen to what's playing."));
    this.connectButton = el("button", { type: "button", class: "btn", "data-testid": "spotify-connect" }, "Connect Spotify");
    this.disconnectButton = el("button", { type: "button", class: "btn", "data-testid": "spotify-disconnect" }, "Disconnect Spotify");
    this.disconnectButton.hidden = true;
    this.connectButton.disabled = !this.enabled;

    const toggle = el("label", { class: "spotify-auto", for: "spotify-auto-color" });
    this.auto = el("input", { id: "spotify-auto-color", type: "checkbox", role: "switch", "data-testid": "spotify-auto-color", "aria-describedby": "spotify-auto-help" });
    this.auto.checked = true;
    this.auto.disabled = !this.enabled;
    toggle.append(this.auto, document.createTextNode(" Use album-art colors"));

    this.now = el("div", { class: "spotify-now", "data-testid": "spotify-now-playing" });
    this.now.hidden = true;
    this.art = el("img", { alt: "Album art", "data-testid": "spotify-album-art", width: "64", height: "64" });
    this.art.hidden = true;
    const info = el("div");
    this.title = el("strong", { "data-testid": "spotify-title" });
    this.artist = el("div", { "data-testid": "spotify-artist" });
    info.append(this.title, this.artist);
    this.now.append(this.art, info);
    this.status = el("p", { class: "param-help", role: "status", "aria-live": "polite", "data-testid": "spotify-status" },
      this.enabled ? "Spotify is not connected." : "Spotify is not configured. The site owner can add a Spotify client ID; see the audio sources documentation.");
    const actions = el("div", { class: "audio-actions" });
    actions.append(this.connectButton, this.disconnectButton);
    section.append(actions, toggle, el("div", { id: "spotify-auto-help", class: "param-help" }, "When on, each new track changes the visualizer palette to saturated colors from its album art."), this.now, this.status);
    container.append(section);

    this.connectButton.addEventListener("click", () => this.connect());
    this.disconnectButton.addEventListener("click", () => this.disconnect("Spotify disconnected."));
    this.auto.addEventListener("change", () => {
      if (this.auto.checked && this.lastPalette) this.controls.setCustomColors(this.lastPalette);
    });

    if (this.enabled) this.init();
    else {
      const q = new URLSearchParams(location.search);
      if (q.has("code") || q.has("state")) this.cleanCallback();
    }
  }

  cleanCallback() {
    const url = new URL(location.href);
    for (const key of ["code","state","error"]) url.searchParams.delete(key);
    history.replaceState(null, "", url);
  }

  async init() {
    const q = new URLSearchParams(location.search);
    const code = q.get("code"), state = q.get("state"), error = q.get("error");
    if (code || state || error) {
      this.cleanCallback();
      const saved = store(AUTH_KEY);
      store(AUTH_KEY, null);
      document.getElementById("btn-audio")?.click();
      if (!saved || !state || saved.state !== state) {
        this.status.textContent = "Spotify sign-in could not be verified. Please connect again.";
        return;
      }
      if (saved.returnQuery) {
        const url = new URL(location.href);
        url.search = saved.returnQuery;
        history.replaceState(null, "", url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
      if (error) {
        this.status.textContent = error === "access_denied" ? "Spotify connection was cancelled." : "Spotify sign-in failed. Please try again.";
        return;
      }
      try {
        await this.tokenRequest({
          grant_type: "authorization_code", code, redirect_uri: saved.redirectUri, code_verifier: saved.verifier,
        });
      } catch (e) {
        this.status.textContent = e.message;
        return;
      }
    }
    if (store(TOKEN_KEY)) this.beginPolling();
  }

  async connect() {
    if (!this.enabled) return;
    try {
      const verifier = random(), state = random();
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      const challenge = base64url(digest);
      const uri = redirectUri();
      store(AUTH_KEY, { verifier, state, redirectUri: uri, returnQuery: location.search });
      if (store(AUTH_KEY)?.state !== state) throw new Error("Allow session storage in this browser to connect Spotify.");
      const params = new URLSearchParams({
        client_id: this.clientId, response_type: "code", redirect_uri: uri,
        code_challenge_method: "S256", code_challenge: challenge, state,
        scope: "user-read-currently-playing user-read-playback-state",
      });
      location.assign("https://accounts.spotify.com/authorize?" + params.toString());
    } catch (e) {
      this.status.textContent = "Could not connect Spotify. " + e.message;
    }
  }

  async tokenRequest(values) {
    const generation = this.generation;
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...values, client_id: this.clientId }),
    });
    if (!response.ok) throw new Error("Spotify authorization failed. Connect Spotify again.");
    const data = await response.json();
    if (generation !== this.generation) return null;
    const previous = store(TOKEN_KEY);
    const token = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || previous?.refreshToken || null,
      expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    };
    if (!token.accessToken) throw new Error("Spotify did not return an access token.");
    store(TOKEN_KEY, token);
    return token;
  }

  beginPolling() {
    this.connectButton.hidden = true;
    this.disconnectButton.hidden = false;
    this.poll();
  }

  async poll() {
    clearTimeout(this.timer);
    const generation = this.generation;
    let delay = 5000;
    try {
      let token = store(TOKEN_KEY);
      if (!token) return;
      if (token.expiresAt < Date.now() + 30000) {
        if (!token.refreshToken) throw Object.assign(new Error("expired"), { reauth: true });
        token = await this.tokenRequest({ grant_type: "refresh_token", refresh_token: token.refreshToken });
      }
      if (!token || generation !== this.generation) return;
      let response = await this.current(token);
      if (response.status === 401 && token.refreshToken) {
        token = await this.tokenRequest({ grant_type: "refresh_token", refresh_token: token.refreshToken });
        if (!token || generation !== this.generation) return;
        response = await this.current(token);
      }
      if (generation !== this.generation) return;
      if (response.status === 401) throw Object.assign(new Error("expired"), { reauth: true });
      if (response.status === 429) {
        delay = Math.max(5, Number(response.headers.get("Retry-After")) || 30) * 1000;
        this.status.textContent = "Spotify is limiting requests. Retrying shortly.";
      } else if (response.status === 204) {
        this.showEmpty();
      } else if (!response.ok) {
        throw new Error(response.status === 403 ? "Spotify denied access. Check that your account is allowed in the Spotify developer app." : "Could not read Spotify playback. Retrying shortly.");
      } else {
        const data = await response.json();
        if (generation !== this.generation) return;
        if (!data.item) this.showEmpty();
        else await this.showTrack(data);
      }
    } catch (e) {
      if (generation !== this.generation) return;
      if (e.reauth) { this.disconnect("Spotify session expired. Connect Spotify again."); return; }
      this.status.textContent = e.message;
      delay = 15000;
    }
    if (generation === this.generation && store(TOKEN_KEY)) this.timer = setTimeout(() => this.poll(), delay);
  }

  current(token) {
    return fetch("https://api.spotify.com/v1/me/player/currently-playing?additional_types=episode", {
      headers: { Authorization: "Bearer " + token.accessToken },
    });
  }

  showEmpty() {
    this.now.hidden = true;
    this.track = null;
    this.lastPalette = null;
    this.status.textContent = "Nothing is playing on Spotify.";
  }

  async showTrack(data) {
    const item = data.item;
    const id = item.id || item.uri || item.name;
    this.status.textContent = data.is_playing ? "Now playing on Spotify." : "Paused on Spotify.";
    if (this.track === id) return;
    this.track = id;
    this.lastPalette = null;
    this.now.hidden = false;
    this.title.textContent = item.name || "Unknown track";
    this.artist.textContent = (item.artists || []).map(a => a.name).join(", ") || item.show?.name || "";
    const images = item.album?.images || item.images || item.show?.images || [];
    let artUrl = "";
    try {
      const u = new URL(images[0]?.url || "");
      if (u.protocol === "https:") artUrl = u.href;
    } catch {}
    this.art.hidden = !artUrl;
    if (!artUrl) { this.art.removeAttribute("src"); return; }
    this.art.src = artUrl;
    const generation = this.generation;
    try {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.src = artUrl;
      await image.decode();
      if (generation !== this.generation || this.track !== id) return;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, 32, 32);
      const colors = extractPalette(ctx.getImageData(0,0,32,32).data);
      this.lastPalette = colors;
      if (this.auto.checked) this.controls.setCustomColors(colors);
    } catch {
      if (generation === this.generation && this.track === id) {
        this.status.textContent += " Album-art colors are unavailable; current colors were kept.";
      }
    }
  }

  disconnect(message) {
    this.generation++;
    clearTimeout(this.timer);
    store(TOKEN_KEY, null);
    store(AUTH_KEY, null);
    this.track = null;
    this.lastPalette = null;
    this.now.hidden = true;
    this.connectButton.hidden = false;
    this.disconnectButton.hidden = true;
    this.status.textContent = message;
  }
}
