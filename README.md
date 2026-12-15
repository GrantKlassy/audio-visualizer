# audio-visualizer · [GitHub Pages](https://grantklassy.github.io/audio-visualizer/)

1. Start music in another app.
2. Choose **Share system audio** or press **Space**. In the browser's picker, select **Entire Screen**, turn on **system audio** and confirm.
3. Use **Stop** to end sharing. It remains available when you hide the controls.

System audio is the only input. [The browser requires a gesture and fresh permission each time you start sharing](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia#security). A full refresh ends the share. Keep the page open to switch apps, hide controls, change settings or go fullscreen without a new prompt. The browser and operating system decide whether system audio is available. If the picker has no audio switch for an entire screen, try another supported browser or device.

The browser requires a video track for display capture. The app stops it immediately without reading any frames. It rejects tab and window selections when the browser reports the surface type. Audio stays on the device. The visualizer never records, uploads or plays it back.

## Reading the spectrum

The front view starts with 96 LED bars. Bass is on the left, treble on the right. Levels climb from green through amber to red. Each bar follows the current signal with no peak marker. The logarithmic scale starts at 10 Hz so you can see both sides of a deep bass note. Try **10–250 Hz** to fill the screen with the low end.

**Scroll, pinch or drag** to see the spectrum in 3D. **Right-drag**, **Shift-drag** or move two fingers together to pan without changing the angle, even in the front view. The nearest row shows the current levels. Each older row represents another 50 ms at the default speed. Earlier levels fade to cyan and violet. The number of visible rows adapts to the device. Press **0** or the center button between − and + to return to the front view.

Before sharing, a fixed pattern lets you explore the display in silence. Starting capture clears the pattern. Stopping clears the live history and restores the pattern.

| Meter | Range | What to watch |
| --- | --- | --- |
| Bass | 20–240 Hz | Kicks jump immediately, while sustained 808s keep the low bars raised. |
| Mids | 240 Hz–4 kHz | Vocals and melody move through the middle columns. |
| Highs | 4–18 kHz | Hi-hats and cymbals light the rightmost columns. |

| Shortcut | Action |
| --- | --- |
| Space | Request sharing, cancel a pending request or stop sharing when no control has focus |
| Arrow keys | Rotate and tilt |
| Shift + arrow keys | Pan |
| + and − | Zoom in and out |
| 0 | Return to the flat spectrum |
| H | Hide or restore controls. Tap the canvas to restore them |
| F or double-click | Toggle fullscreen where supported |
| Escape | Dismiss settings or restore controls |
| D | Toggle diagnostics in development |

## Settings

Drag a slider or type a number. **Reset defaults** restores the values below. Graphics quality adapts automatically. The front row uses the latest available measurements on the audio clock with no added delay.

| Control | Default | Effect |
| --- | ---: | --- |
| Sensitivity | 125% | Scales the displayed heights from 0–200% |
| Attack | 1 ms | Sets how quickly levels rise, from 1–50 ms |
| Release | 20 ms | Sets how quickly levels fall, from 1–400 ms |
| Bass punch | 100% | Scales the immediate kick response from 0–200%. Set to zero for spectral levels alone |
| Bars | 96 | Choose 2–200 spectrum bars or 1 for a whole-mix stereo RMS volume meter |
| Min and max frequency | 10–20,000 Hz | Choose any ordered endpoints between 5 and 96,000 Hz. The scale follows the selection |
| Bar gap | 14% | Adjust spacing from 0–50% of each bar slot |
| 3D history speed | 100% | Adjust the rate of new rows from 25–200% |

Try **32,000 Hz** for the maximum if treble runs into the right edge. The analyzer can measure frequencies up to half the audio sample rate. With a 48 kHz input, bars above 24 kHz stay empty and leave room to see the high end fall away.

Frequency and bar count changes clear the old 3D rows so each column keeps a consistent meaning. In single-bar mode the meter uses the absolute RMS envelope and sensitivity. The small Bass, Mids and Highs meters always cover their original ranges.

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
| `npm run profile -- --software --3d --bars=200` | Measure the maximum bar count in 3D |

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
| `src/graphics/history.ts` | Group frequencies, map kicks to the bass range and keep a bounded history of heights |
| `src/graphics/view.ts` | Handle pan, zoom, touch gestures and keyboard navigation |
| `src/graphics/performance.ts`, `diagnostics.ts` | Manage frame pacing, adaptive resolution, density and development instrumentation |
| `src/ui/` | Render accessible React controls and handle sharing, fullscreen, touch and keyboard interaction |

The worklet measures attacks every block. Two low-pass stages at 165 Hz track fast bass changes independently of the FFT. A rise above the recent bass level and a fraction of the input peak triggers a pulse centered at 55 Hz. It follows the release control up to 70 ms. Band normalization also accounts for the full mix so a faint overtone stays faint.

At 48 kHz, a 128-sample block spans 2.67 ms. A 512-sample Hann window measures midrange and treble with a 256-sample hop. A 2,048-sample window covers the lower mids and the broad bass meter with a 1,024-sample hop. Both sizes double above 64 kHz.

Below 120 Hz a third transform measures 512 samples of the low-pass signal at one twelfth of the input rate, or one twenty-fourth above 64 kHz. At 48 kHz this gives 7.81 Hz bin spacing over 128 ms. A rolloff below 22 Hz reduces infrasonic leakage. This longer window takes time to resolve the note. The kick detector responds independently, and digital silence starts the release on the first quiet block.

The worklet uses the actual block size, precomputed FFT tables and reused buffers. It posts 217 floats at the short hop and on urgent attacks. These include 200 logarithmic samples across the selected frequencies. Adjacent bars can share FFT bins, especially when zooming into a narrow range. Each displayed group retains the strongest reading.

A single-channel texture holds up to 64 rows of bar heights. A single instanced draw renders all the bars. Rotating or zooming reveals earlier rows and adds a floor grid in a second draw. The live row updates independently of the history interval. Reduced motion removes camera easing. The idle view skips GPU submissions once the camera settles.

The renderer starts with smaller pixel and geometry budgets on coarse-pointer devices. It keeps every live bar and fits whole history rows into the remaining budget. Two high-pressure windows trigger a reduction, with faster backoff after six consecutive frames below 30 FPS. Recovery takes twelve stable windows. Hidden pages stop drawing and disconnect analysis while keeping the share active. Page exit releases capture. Device loss offers a fresh WebGL2 canvas without rebuilding the audio engine.

## Measurement

Open `/?stats` during development. Use `/?backend=webgl&stats` for the forced fallback. The overlay reports FPS, frame interval and standard deviation, CPU submission time, draw calls, backend, resolution, sample rate, FFT sizes and counts, block sizes and counts, levels, bass attack strength and onset age. Production omits the overlay.

Signal tests check the timing of a known impulse, fast bass attacks, sustained notes, stereo volume and the shape of the low end at 200 bars. Browser tests count rendered bar slots, measure lit pixels around 48 Hz and 8 kHz and retune the range during one share. They also verify right-drag panning, rotation, zoom, reset and touch gestures across orientation changes.

For physical timing, feed repeated known bass impulses into the system output and use a synchronized audio and light measurement to compare the impulse with the rise of the left bars. Report the source, device, refresh rate, browser, backend, median and tail latency. Separate OS capture, DSP windows, message delivery, frame scheduling, GPU submission, compositor and display scanout. Audio output buffering and Bluetooth can shift perceived sync. The overlay measures only the time from the detected block's end to CPU submission.

The targets are 120+ FPS on capable desktops, 60–120 FPS on capable phones and under 30 ms reaction where the source and hardware permit. A production smoke profile used Linux Chromium 160.0.8195.19 on a Ryzen 7 9800X3D host with SwiftShader, 1080 × 720, automatic quality and a synthetic stream of 48 Hz bass pulses, midrange and treble. Each path warmed up for six seconds and sampled animation-frame intervals for eight seconds. The 3D runs used a centered 1.49× zoom.

| Software backend | View | FPS | Mean | Standard deviation | P95 |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGPU | Front, 96 bars | 60.0 | 16.7 ms | 0.06 ms | 16.7 ms |
| WebGL2 | Front, 96 bars | 60.0 | 16.7 ms | 0.05 ms | 16.7 ms |
| WebGPU | 3D, 96 bars | 54.1 | 18.5 ms | 5.4 ms | 33.3 ms |
| WebGL2 | 3D, 96 bars | 41.8 | 23.9 ms | 20.7 ms | 83.3 ms |
| WebGPU | 3D, 200 bars | 55.6 | 18.0 ms | 4.9 ms | 33.3 ms |
| WebGL2 | 3D, 200 bars | 56.6 | 17.7 ms | 5.8 ms | 16.8 ms |

Automatic quality can drop history rows sooner at higher bar counts, so the 3D runs can cover different depths. These software-rendered callback intervals cannot establish hardware GPU throughput or end-to-end latency. Physical desktop and mobile checks remain for the real permission flow, system audio availability, output routing, display refresh rate, battery and thermal behavior, touch targets, orientation, safe areas, interruptions and context recovery.

## Publishing

[The workflow](.github/workflows/pages.yml) builds and tests pull requests and main. Successful main runs upload only `dist/` and deploy through the GitHub Pages environment. Pages uses GitHub Actions as its source with HTTPS enforced. Vite emits relative asset URLs and a separate hashed worklet via `?worker&url`. Three generates the shaders locally. No production backend, database, secrets, custom headers or external asset hosts are needed.

The current site uses the standard project URL. For a future root custom domain, set the domain in Pages, follow [GitHub's DNS instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) in Cloudflare, verify the domain and enable HTTPS when its certificate is ready. The same build works at either path.
