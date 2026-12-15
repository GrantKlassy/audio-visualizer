# audio-visualizer · [GitHub Pages](https://grantklassy.github.io/audio-visualizer/)

1. Start music in another app.
2. Choose **Share system audio** or press **Space**. In the browser's picker, select **Entire Screen**, turn on **system audio** and confirm.
3. Use **Stop** to end sharing. It remains available when you hide the controls.

System audio is the only input. The page opens with the sharing prompt because the [browser requires a user gesture for each request](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia#security). The browser and operating system decide whether system audio is available. If the picker has no audio switch for an entire screen, try another supported browser or device.

The browser requires a video track for display capture. The app stops it immediately without reading any frames. It rejects tab and window selections when the browser reports the surface type. Audio stays on the device. The visualizer never records, uploads or plays it back.

## Reading the spectrum

The front view is a 48-band LED spectrum analyzer. Bass is on the left, treble on the right. Levels climb from green through amber to red. A separate segment holds each peak for 120 ms before falling. The scale below the bars shows frequencies in Hz.

**Scroll, pinch or drag** to see the spectrum in 3D. The row nearest you shows the current levels. Each row behind it represents another 50 ms of history. Older levels fade from green to cyan and violet. The number of visible rows adapts to the device. Press **0** or the center button between − and + to return to the front view.

Before sharing, a fixed pattern lets you explore the display in silence. Starting capture clears the pattern. Stopping clears the live history and restores the pattern.

| Meter | Range | What to watch |
| --- | --- | --- |
| Bass | 20–240 Hz | Kicks jump immediately, while sustained 808s keep the low bars raised. |
| Mids | 240 Hz–4 kHz | Vocals and melody move through the middle columns. |
| Highs | 4–18 kHz | Hi-hats and cymbals light the rightmost columns. |

| Shortcut | Action |
| --- | --- |
| Space | Request sharing, cancel a pending request or stop sharing when no control has focus |
| Arrow keys | Pan and tilt the view |
| + and − | Zoom in and out |
| 0 | Return to the flat spectrum |
| H | Hide or restore controls. Tap the canvas to restore them |
| F or double-click | Toggle fullscreen where supported |
| Escape | Dismiss settings or restore controls |
| D | Toggle diagnostics in development |

**Settings** controls sensitivity, attack and release. Graphics quality adapts automatically. The front row uses the latest available measurements on the audio clock with no added delay.

## Development

Use Node 26 and npm. Local development and GitHub Actions share the exact Node version in `.nvmrc`. With nvm installed, run these commands from the repository root on first setup.

```sh
nvm install
npm ci
npx playwright install --with-deps chromium
npm run dev
```

In a new shell or after switching projects, run `nvm use` in the repository before `npm run dev`. If the pin changes, run `nvm install` again.

AudioWorklet and capture need a secure context. Use localhost on the development machine or HTTPS for remote devices.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check application, worklet, scripts and tests in strict TypeScript |
| `npm test` | Run deterministic Vitest checks for DSP, timing and quality adaptation |
| `npm run build` | Type-check and produce the static `dist/` directory |
| `npm run preview` | Serve the last build locally |
| `npm run test:e2e` | Test the last build under the Pages subpath in Playwright Chromium |
| `npm run profile` | Profile the last build in visible Chromium using the available graphics device |
| `npm run profile -- --software` | Profile the front view with headless Chromium and SwiftShader |
| `npm run profile -- --software --3d` | Repeat with the 3D history visible. Omit `--software` for visible Chromium |

Build before running browser tests or profiles. Playwright supplies synthetic streams and controlled permission responses. No test needs a real screen share or speaker output. The browser suite checks the emitted worklet, both rendering paths, frequency separation in actual rendered frames, permission and failure states, late grants, teardown, visibility changes, context recovery and touch controls.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/audio/engine.ts`, `capture.ts` | Request system audio, own one interactive AudioContext per share and release resources on cancellation, late grants, failure or stop |
| `src/audio/analysis.worklet.ts` | Run the DSP on incoming blocks and send timestamped features through a worklet with no outputs |
| `src/audio/analysis.ts`, `fft.ts` | Measure peak and RMS, detect full-band and bass attacks, transform overlapping windows and normalize band energy |
| `src/audio/timeline.ts` | Select features at or before the requested audio time and preserve short impulses between frames |
| `src/graphics/renderer.ts`, `visualizer.ts` | Initialize Three.js WebGPURenderer, handle fallback and recovery, run a single animation loop and pass features to the preset and meters |
| `src/graphics/spectrum.ts` | Render the LED columns and perspective grid with instanced geometry and portable TSL |
| `src/graphics/history.ts` | Track live heights, falling peak markers and a bounded history of display levels |
| `src/graphics/view.ts` | Handle pan, zoom, touch gestures and keyboard navigation |
| `src/graphics/performance.ts`, `diagnostics.ts` | Manage frame pacing, adaptive resolution, density and development instrumentation |
| `src/ui/` | Render accessible React controls and handle sharing, fullscreen, touch and keyboard interaction |

The worklet measures attacks every block. Two low-pass stages at 165 Hz track fast bass changes independently of the FFT. A rise above the recent bass level and a fraction of the input peak triggers an immediate pulse with a 70 ms decay. This separates a kick from a held note. Band normalization also accounts for the full mix so a faint overtone stays faint.

At 48 kHz, a 128-sample block spans 2.67 ms. A 512-sample Hann window measures midrange and treble with a 256-sample hop. A 2,048-sample window resolves sustained bass with a 1,024-sample hop. Both sizes double above 64 kHz. The display samples overlapping bands at five columns per octave. The first 20 columns use the longer transform. The worklet uses the actual block size, precomputed FFT tables and reused buffers. It posts 62 floats at the short hop and on urgent attacks.

A small texture holds up to 64 rows of bar heights and peak markers. A single instanced draw renders all the bars. Moving the camera reveals earlier rows and adds a floor grid in a second draw. The live row updates independently of the 50 ms history interval. Reduced motion removes camera easing. The idle view skips GPU submissions once the camera settles.

The renderer starts with smaller pixel and history budgets on coarse-pointer devices. Two sustained high-pressure windows trigger a reduction. Recovery takes twelve stable windows. Hidden pages stop drawing and disconnect analysis while keeping the share active. Page exit releases capture. Device loss offers a fresh WebGL2 canvas without rebuilding the audio engine.

## Measurement

Open `/?stats` during development. Use `/?backend=webgl&stats` for the forced fallback. The overlay reports FPS, frame interval and standard deviation, CPU submission time, draw calls, backend, resolution, sample rate, FFT sizes and counts, block sizes and counts, levels, bass attack strength and onset age. Production omits the overlay.

Signal tests check the timing of a known impulse, fast bass attacks, sustained notes and the position of tones in the spectrum. Browser tests measure lit pixels on both sides while switching from 48 Hz to 8 kHz. They also verify that drag and zoom change the rendered view, that reset restores the front image, and that touch gestures work across rotation.

For physical timing, feed repeated known bass impulses into the system output and use a synchronized audio and light measurement to compare the impulse with the rise of the left bars. Report the source, device, refresh rate, browser, backend, median and tail latency. Separate OS capture, DSP windows, message delivery, frame scheduling, GPU submission, compositor and display scanout. Audio output buffering and Bluetooth can shift perceived sync. The overlay measures only the time from the detected block's end to CPU submission.

The targets are 120+ FPS on capable desktops, 60–120 FPS on capable phones and under 30 ms reaction where the source and hardware permit. A production smoke profile used Linux Chromium 160.0.8195.19 on a Ryzen 7 9800X3D host with SwiftShader, 1080 × 720, automatic quality and a synthetic stream of 48 Hz bass pulses, midrange and treble. Each path warmed up for six seconds and sampled animation-frame intervals for eight seconds. The 3D runs used a centered 1.49× zoom.

| Software backend | View | FPS | Mean | Standard deviation | P95 |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGPU | Front | 60.0 | 16.7 ms | 0.06 ms | 16.7 ms |
| WebGL2 | Front | 60.0 | 16.7 ms | 0.06 ms | 16.7 ms |
| WebGPU | 3D | 44.7 | 22.4 ms | 8.5 ms | 33.4 ms |
| WebGL2 | 3D | 52.5 | 19.0 ms | 8.2 ms | 33.4 ms |

These software-rendered callback intervals cannot establish hardware GPU throughput or end-to-end latency. Physical desktop and mobile checks remain for the real permission flow, system audio availability, output routing, display refresh rate, battery and thermal behavior, touch targets, orientation, safe areas, interruptions and context recovery.

## Publishing

[The workflow](.github/workflows/pages.yml) builds and tests pull requests and main. Successful main runs upload only `dist/` and deploy through the GitHub Pages environment. Pages uses GitHub Actions as its source with HTTPS enforced. Vite emits relative asset URLs and a separate hashed worklet via `?worker&url`. Three generates the shaders locally. No production backend, database, secrets, custom headers or external asset hosts are needed.

The current site uses the standard project URL. For a future root custom domain, set the domain in Pages, follow [GitHub's DNS instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) in Cloudflare, verify the domain and enable HTTPS when its certificate is ready. The same build works at either path.
