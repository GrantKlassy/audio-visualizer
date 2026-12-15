# audio-visualizer · [GitHub Pages](https://grantklassy.github.io/audio-visualizer/)

Open **Aether** and press **Play** to hear *Afterglow*, an original synthesized loop. Move a pointer or drag across the image to change the viewing angle. The sculpture keeps moving in silence.

**Audio source** opens a local file, browser tab, system audio, microphone, demo track or a controlled sync signal. Files play from a local object URL and support seeking. The demo and sync signal loop. Capture requires permission and has a persistent stop button. Aether never records, uploads or relays audio.

| Shortcut | Action |
| --- | --- |
| Space | Play, pause or stop capture when a control does not have focus |
| H | Hide or restore controls. Tap the canvas to restore them |
| F or double-click | Toggle fullscreen where supported |
| Escape | Dismiss panels or restore controls |
| D | Toggle diagnostics in development |

Use **Settings** to adjust sensitivity, graphics quality, visual offset, attack and release. On small screens the volume slider also moves here. The speaker button toggles mute without changing the analysis level.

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
| `npm run profile -- --software` | Repeat the profile with headless Chromium and SwiftShader |

Build before running the browser tests or profiles. The tests use isolated synthetic streams, a generated PCM WAV, controlled permission responses and software rendering. They require no access to a real microphone or screen.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/audio/engine.ts`, `capture.ts` | Own one interactive AudioContext, input selection, browser permissions, playback, disposal and cancellation of late results |
| `src/audio/analysis.worklet.ts` | Feed actual render quanta into the DSP, post a compact timestamped feature vector and leave outputs silent |
| `src/audio/analysis.ts`, `fft.ts` | Measure amplitude, peak and RMS, detect onsets, transform overlapping windows and normalize band energy |
| `src/audio/timeline.ts` | Select the most recent features at or before the requested audio time and preserve short impulses between frames |
| `src/audio/signals.ts` | Generate the demo and one-second calibration buffer locally |
| `src/graphics/renderer.ts`, `visualizer.ts` | Initialize Three.js WebGPURenderer, handle fallback and recovery, run a single animation loop and pass features directly to the preset |
| `src/graphics/veil.ts` | Build the Veil preset with indexed quads, flowing filaments and GPU-projected 3D displacement in TSL |
| `src/graphics/performance.ts`, `diagnostics.ts` | Manage frame pacing, adaptive resolution, density and development instrumentation |
| `src/ui/` | Render accessible HTML controls, respond to discrete source events and manage fullscreen, touch and keyboard interaction |

Only local playback sources connect to the listening gain. External capture connects exclusively to the silent analysis branch, preventing a second playback path. Display capture requires the browser's screen chooser. Aether stops returned video tracks immediately. Pick the correct tab or screen and enable audio sharing. A platform may expose the chooser yet return no audio track. Use a local file, demo or microphone if this happens.

The worklet measures attacks in the time domain every block and immediately posts detected impulses. Regular reports follow the short FFT hop. At 48 kHz, a 128-sample block spans 2.67 ms. The 512-sample Hann window measures midrange and treble with a 256-sample hop. The 2,048-sample window resolves bass with a 1,024-sample hop. Both sizes double above 64 kHz. Precomputed FFT tables, reused buffers, a decaying level reference and independently adjustable envelopes keep the per-block path small. Only a 13-float vector crosses the message port. There is no shared memory requirement.

The preset consumes bass for large folds and expansion, midrange for flow and ripples, treble for fine scatter and glints, transients for impulses, and amplitude for brightness and velocity. Three draw calls cover the sculpture, strands and surrounding dust. Indexed geometry trades a larger one-time static buffer for lower overhead than many tiny instances on software renderers. Packed attributes and draw ranges keep quality changes cheap. Direct additive shading avoids a full-resolution bloom pipeline. To add a preset, implement `Preset` in `src/graphics/preset.ts` and pass its factory to `visualize`. Keep audio ownership outside presets.

Auto starts with a smaller pixel and particle budget on coarse-pointer devices. Two sustained high-pressure windows trigger a reduction. Recovery needs twelve stable windows. Eco, High and Ultra pin a budget. The canvas resizes with its viewport. Hidden tabs stop drawing and disconnect analysis while allowing intentional playback to continue. Page exit releases sources. Device loss offers a fresh WebGL2 canvas without rebuilding the audio engine.

## Measurement and synchronization

Open `/?stats` during development. Use `/?backend=webgl&stats` for the forced fallback. The overlay reports FPS, mean frame interval, standard deviation, CPU submission time, draw calls, backend, resolution, sample rate, FFT sizes and counts, block size/count, signal levels and the age of the latest detected onset at submission. Production omits the overlay.

1. Select **Sync test** and start with the visual offset at zero. A short 1 kHz click repeats once per second. The white flash follows the detected transient through the same analysis and frame path as the sculpture.
2. Compare the click at the output with the flash on the screen using an external high-speed camera with synchronized audio, or a photodiode and an audio loopback on a common measurement clock. Sample multiple pulses. For capture testing, feed the known click into the chosen input and measure the sculpture impulse against the source.
3. A positive offset delays the visuals by selecting older features. A negative offset adds an explicit delay to local playback so the visuals can lead. Live input supports delay only. Report the offset, source, device, refresh rate, browser, backend, median and tail latency.

Separate input capture and OS buffering, analysis windows and message delivery, frame scheduling and GPU submission, then compositor and panel scanout. Local audio output and Bluetooth can also shift perceived sync. The overlay's onset age uses the audio clock from the end of a detected block to CPU submission. It cannot measure physical capture, GPU completion or display latency. Only external measurement establishes end-to-end timing.

Targets are 120+ FPS on capable desktops, 60–120 FPS on capable phones and under 30 ms reaction where the source and hardware permit. A production smoke profile in Linux Chromium 160 on a Ryzen 7 9800X3D host used SwiftShader, 1080 × 720, Auto and the playing demo. Each path warmed up for six seconds and sampled animation-frame intervals for eight seconds.

| Software backend | FPS | Mean | Standard deviation | P95 |
| --- | ---: | ---: | ---: | ---: |
| WebGPU | 43.5 | 23.0 ms | 8.4 ms | 33.4 ms |
| WebGL2 | 47.3 | 21.1 ms | 9.0 ms | 33.4 ms |

These are software-rendered callback intervals. They do not establish hardware GPU throughput or end-to-end latency. Reprofile on the target display with the tab in front. Check 60, 120 and 144+ Hz, sustained battery and thermal behavior, real permission flows, output routing, file codecs, touch targets, orientation, safe areas, interruptions and context recovery on physical iOS Safari and Android Chrome. Linux WebKit and Chromium emulation only cover part of those behaviors.

## Publishing

[The workflow](.github/workflows/pages.yml) builds and tests pull requests and main. Successful main runs upload only `dist/` and deploy through the GitHub Pages environment. Pages uses GitHub Actions as its source with HTTPS enforced. Vite emits relative asset URLs and a separate hashed worklet via `?worker&url`. Three generates the shaders locally. No production backend, database, secrets, custom headers or external asset hosts are needed.

The current site uses the standard project URL. For a future root custom domain, set the domain in Pages, follow [GitHub's DNS instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) in Cloudflare, verify the domain and enable HTTPS when its certificate is ready. The same build works at either path.
