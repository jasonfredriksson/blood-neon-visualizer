# Audio sources

Open **Audio source** in the bottom bar and choose:

1. **Last Tango** — the default track by Jason Fredriksson.
2. **Local audio file** — choose an audio file or drag it anywhere onto the page. Files must be non-empty and no larger than 50 MB. They are played through a local blob URL and are never uploaded to a server.
3. **Microphone** — select **Start microphone** and grant permission. The microphone is analyzed but is not played back through the speakers.
4. **Listen to what's playing** — select **Share tab or screen audio**. In desktop Chrome or Edge, choose a tab (for example Spotify Web Player) and enable tab audio. On Windows, you can share the entire screen with system audio. Safari and Firefox may not provide shared audio; use a local file or the microphone if audio is unavailable. If the shared stream has no audio, the app stops sharing and explains how to fix it.

All four sources connect to the same Web Audio AnalyserNode, which supplies raw samples to the FFT in Blood or Rust WASM. Capture requires a secure context: HTTPS or localhost. Switching sources stops the previous capture.

## Optional Spotify now-playing metadata

Spotify does not provide raw audio through its Web API. The Spotify connection only displays the current track, artist and album art, and can derive full-intensity neon colors from that art. To visualize the sound itself, share the Spotify tab.

The connection uses OAuth Authorization Code with PKCE entirely in the browser. It is disabled by default.

1. Open the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and create an app. Select **Web API**.
2. Add these redirect URIs in the app settings:
   - https://jasonautomates.com/apps/blood-visualizer/
   - http://127.0.0.1:4173/
3. Copy the app's **Client ID** into `SPOTIFY_CLIENT_ID` in `web/spotify-config.js`. Do not copy or commit a client secret; PKCE does not need one.
4. If the Spotify app is in development mode, add the Spotify accounts allowed to use it under **User Management**, as required by Spotify.
5. Deploy the updated static files to the portfolio. **Connect Spotify** will then be enabled.

Spotify does not accept the hostname `localhost` as a redirect URI. For local development, run `python3 -m http.server 4173 --directory web --bind 127.0.0.1` and open `http://127.0.0.1:4173/`. Use a different port only if you also register the matching redirect URI. The redirect URI must match the current page path exactly, including the trailing slash.

Access and refresh tokens are kept only in the current tab's session storage and are removed when you disconnect. The app requests read-only playback scopes. Album art is read on an offscreen canvas only to extract its palette; the visualizer itself is still rendered in WASM.
