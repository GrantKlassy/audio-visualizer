# audio-visualizer · [audio.grantklassy.com](https://audio.grantklassy.com/)

## Choose an input

**Desktop** — Start music in another app. Choose **Share system audio** or press **Space**. In the browser's picker, select **Entire Screen**, turn on **system audio** and confirm. [The browser requires a gesture and fresh permission for each share](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia#security). The browser and operating system decide whether the audio option is available.

**iPhone and iPad** — Tap **Use microphone** and allow access to visualize sound in the room. For music, try a nearby speaker. [Safari on iOS can show a screen picker without providing system audio](https://github.com/mdn/browser-compat-data/blob/main/api/MediaDevices.json#L138-L236). This site skips that picker on iOS. The microphone cannot access the internal stream from other apps.

**Stop** remains available when the controls are hidden. Changing the visualization, hiding the controls and going fullscreen keep the same capture session. Refreshing the page ends it.

Audio stays on the device. The visualizer never records, uploads or plays it back. Display capture requires a video track. The app stops it immediately without reading any frames and rejects tab and window selections when the browser reports the surface type. Microphone capture requests audio only.

## Switch visualizations

**Spectrum opens by default.** Choose a scene in the top-right picker or press `[` and `]`. For a direct link, append `?visualization=` and the scene ID from the table. Each scene remembers its settings on this device. Switching resets the view and keeps the current audio connection.

| Scene | ID | What to try |
| --- | --- | --- |
| Spectrum | `spectrum` | Drag the LED display to see a history of earlier rows. |
| Afterglow | `afterglow` | Look down the center of the flower and watch a kick ripple along the folds. |
| Undertow | `undertow` | Turn the whirlpool on its side to separate the live filaments from their echoes. |
| Depth Charge | `depth-charge` | Look across the waves and press **K** twice to launch two plumes of spray. |
| Parallax | `parallax` | Zoom through a shutter, then turn around to see the other side of its mirrored blades. |
| Supercoil | `supercoil` | Follow a pulse through the over-and-under crossings of a braided knot. |

Press **K** in any scene except Spectrum to preview a kick without requesting audio. See the [visualization guide](docs/visualizations.md) for each scene’s controls and the remaining design ideas.

## Explore in 3D

Drag with the left button to orbit. Keep dragging vertically to go over either pole. Right-drag, middle-drag or Shift-drag to move the pivot in the current viewing plane. Scroll toward a point to zoom in. On touchscreens use one finger to rotate, two fingers to pan and pinch to zoom. Double-click, double-tap or press **0** to restore the view.

Afterglow pauses its camera path and shake during manual exploration. To rejoin the path automatically, enable **Settings → Global settings → Camera → Resume automatic travel**. The camera eases back after five idle seconds. The other scenes have fixed starting views.

## Retro scenes

![Depth Charge after a kick. Orange spray rises above a rolling sea of blue and turquoise contours.](docs/depth-charge.jpg)

Under **Pixels & color**, choose a starting resolution from 192 to 720 pixels on the short edge. Settings up to 384 keep crisp pixel edges at the home view. Higher settings use smoother scaling. Zoom out and the canvas gains detail in steps, up to 1,080 pixels on the short edge within the device and quality limits. Press **0** to restore the starting resolution and view.

- **Undertow** starts at 576 pixels and 170% palette speed. Bass lights up the heart of the spiral, mids fill the arms and treble brightens their tips. Pick **Cold fusion** to keep pink, violet and cyan together. Every kick reverses the current and sends a ripple through earlier waveform traces.
- **Depth Charge** starts at 480 pixels. Kicks erupt at different points on a rolling sea. Each impact sends waves across a 65 × 65 spring grid and throws glowing droplets into the air. Mids curl the crests, and treble catches the foam. Try low damping and a small impact radius to watch the waves intersect.
- **Parallax** keeps its 240-pixel home view. Low notes close the aperture, kicks invert the folds, and upper bands carve holes and stripes in the blades. Set tunnel travel to zero to study the folds from the side.
- **Supercoil** starts at 576 pixels. Bass stretches the knot, mids twist its ribbons and treble sends glints along their edges. Lower **Rotation speed** to watch the current run around the knot. **Weave depth** controls how far the loops reach over and under each other.

## Afterglow

![Afterglow in its opening blue and crimson palette. Five translucent folds spiral toward a dark center.](docs/afterglow.jpg)

Press **K** for a silent kick preview. Press **F** for fullscreen and **H** to hide the controls. A red capture light and a Stop button stay in the corner during capture. Before capture, the sculpture moves on its own.

Follow the bright line at the mouth of the flower. It traces the current waveform. Each kick pushes the folds apart and sends a ridge of light down the tunnel. As the camera turns, the older ridges come into view behind the newest one. About 4.7 seconds of measurements fit between the lip and the far end.

| Sound | Effect |
| --- | --- |
| Sub-bass and bass, 20–60 and 60–240 Hz | Bend the centerline and expand the folds |
| Low mids and mids, 240–500 Hz and 500 Hz–2 kHz | Change fold depth and the smaller ripples within each fold |
| Upper mids and treble, 2–4 and 4–18 kHz | Ripple the edge, brighten the outer strands and ignite sparks |
| Spectral flux and sudden attacks | Light up new ridges even when the average level barely changes |
| Sustained energy | Lengthen the petals, spread the strands and change the pace of the camera and palette |

### Tune the impact

Open **Settings** and use **Preview kick** or **K** to test a full-strength strike. This moves the scene silently without requesting capture. Play music to tune detection.

| Control | Default | What to listen and look for |
| --- | ---: | --- |
| Bass punch | 100% | The size of the first outward stroke and its recoil. A full hit expands the radius by 24.5% before perspective and the extra moving ridge. |
| Kick decay | 190 ms | Shorten for fast double hits. Lengthen for a slower rebound. |
| Camera shake | 100% | A brief kick of the view that alternates direction. Set to zero to isolate the movement of the folds. |
| Sustained bass | 100% | How much a held low note widens the folds and bends the tunnel. |
| Shockwave | 100% | The strength of the ridge traveling into the interior over half a second. |
| Kick threshold | 30% | Lower to catch weaker kicks under louder instruments. Raise if low notes trigger too often. The percentage is relative to the detector’s normalized attack strength. |

**Motion & detail** controls camera travel, flow speed, twist and geometric detail. Set travel to zero for a fixed viewpoint. Drag or zoom to take over and press **0** to return to the automatic path. Detail limits mesh resolution, sparks and strands within the automatic performance budget. With reduced motion enabled the camera, palette and automatic deformation hold still, shake stops and impacts soften. The Bass section offers an explicit override on those devices.

**Light & waveform** lets you lock any of five palettes or let them evolve. Tune glow, the waveform’s displacement and overall sensitivity separately. **Audio response** controls the shared attack and release envelopes.

## Reading the spectrum

The front view starts with 96 LED bars. Bass is on the left, treble on the right. Levels climb from green through amber to red. Each bar follows the current signal with no peak marker. The logarithmic scale runs from 14 Hz to 24 kHz by default. Try **10–250 Hz** to fill the screen with the low end.

**Scroll, pinch or drag** to see the spectrum in 3D. **Right-drag**, **Shift-drag** or move two fingers together to pan without changing the angle, even in the front view. The nearest row shows the current levels. Each older row represents another 50 ms at the default speed. Earlier levels fade to cyan and violet. The number of visible rows adapts to the device. Double-click or press **0** to return to the front view.

Before capture, a fixed pattern lets you explore the display in silence. Starting capture clears the pattern. Stopping clears the live history and restores the pattern.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| Space | Start capture, cancel a pending request or stop capture when no control has focus |
| [ and ] | Previous or next visualization |
| K | Preview a kick in any scene except Spectrum |
| Arrow keys | Rotate and tilt |
| Shift + arrow keys | Pan |
| + and − | Zoom in and out |
| 0 | Reset the view and resume automatic camera travel in Afterglow |
| H | Hide or restore controls. Tap the canvas to restore them |
| F | Toggle fullscreen where supported |
| Escape | Dismiss settings or restore controls |
| D | Toggle diagnostics in development |

## Settings

Drag a slider or type a number. **Global settings** controls master sensitivity, attack, release, kick detection, camera behavior, quality and pixel ratio. Master sensitivity scales the display after analysis. The second section contains only the current scene’s controls.

**Reset Global Settings** leaves individual scenes intact. **Reset Current Visualization** includes the frequency range in Spectrum. **Reset All Settings** restores every scene and the shared settings. If local storage is unavailable, adjustments last for the current session. Only settings are saved.

The table below covers Spectrum. Graphics quality adapts automatically. The front row uses the latest available measurements on the audio clock with no added delay.

| Control | Default | Effect |
| --- | ---: | --- |
| Sensitivity | 125% | Scales the displayed heights from 0–200% |
| Attack | 1 ms | Sets how quickly levels rise, from 1–50 ms |
| Release | 20 ms | Sets how quickly levels fall, from 1–400 ms |
| Bass punch | 100% | Scales the immediate kick response from 0–200%. Set to zero for spectral levels alone |
| Bars | 96 | Choose 2–200 spectrum bars |
| Min and max frequency | 14–24,000 Hz | Choose any ordered endpoints between 5 and 96,000 Hz. The scale follows the selection |
| Bar gap | 14% | Adjust spacing from 0–50% of each bar slot |
| 3D history speed | 100% | Adjust the rate of new rows from 25–200% |

Try **32,000 Hz** for the maximum if treble runs into the right edge. The analyzer can measure frequencies up to half the audio sample rate. With a 48 kHz input, bars above 24 kHz stay empty and leave room to see the high end fall away.

Frequency and bar count changes clear the old 3D rows so each column keeps a consistent meaning.

## Development

Use Node 26 and npm. Local development and GitHub Actions share the exact Node version in `.nvmrc`. With nvm installed, run these commands from the repository root on first setup.

```sh
nvm install
npm ci
npx playwright install --with-deps chromium webkit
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
| `npm run test:e2e` | Test the last build under the Pages subpath in Chromium and WebKit |
| `npm run profile` | Profile the last build in visible Chromium using the available graphics device |
| `npm run profile -- --mode=depth-charge` | Profile a scene using its ID. Add `--software` for SwiftShader or `--overview` to zoom out to half scale |
| `npm run profile -- --afterglow` | Profile Afterglow with a synthetic mix. Add `--software` for SwiftShader |
| `npm run profile -- --software` | Profile the front view with headless Chromium and SwiftShader |
| `npm run profile -- --software --3d` | Repeat with the 3D history visible. Omit `--software` for visible Chromium |
| `npm run profile -- --software --3d --bars=200` | Measure the maximum bar count in 3D |

Build before running browser tests or profiles. Playwright supplies synthetic streams and controlled permission responses. No test needs a real screen share, microphone or speaker output. The WebKit tests use an emulated iPhone and a synthetic microphone stream. The browser suite checks the emitted worklet, both rendering paths, frequency separation in actual rendered frames, permission and failure states, late grants, teardown, visibility changes, context recovery and touch controls.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/audio/capture.ts` | Choose the input, request permission and retain one live audio track |
| `src/audio/engine.ts`, `graph.ts` | Own capture state, the interactive AudioContext and the zero-output worklet connection |
| `src/audio/analysis.worklet.ts`, `analysis.ts` | Process incoming blocks and publish timestamped measurements |
| `src/audio/signal.ts`, `bass.ts` | Measure peak and RMS, filter samples and detect full-band and bass attacks |
| `src/audio/spectral.ts`, `fft.ts`, `levels.ts` | Transform overlapping windows, normalize energy and apply attack and release |
| `src/audio/metrics.ts`, `timeline.ts` | Define the feature format and select one frame at the audio clock, preserving short impulses |
| `src/graphics/renderer.ts`, `visualizer.ts` | Own the renderer, display loop, preset lifetime and resize handling |
| `src/graphics/view.ts`, `camera.ts`, `performance.ts`, `diagnostics.ts` | Handle navigation, frame budgets and development instrumentation |
| `src/presets/afterglow/` | Own the folded surface, musical history, camera path, palette changes and controls |
| `src/presets/spectrum/` | Own the LED scene, shaders, camera, history, settings, scale and React controls |
| `src/presets/retro/` | Share audio envelopes, palette cycling, pixel budgets and controls for the retro scenes |
| `src/presets/undertow/`, `depth-charge/`, `parallax/`, `supercoil/` | Own each simulation, shader and its resources |
| `src/ui/` | Bind capture, the viewport, settings and the visualization selector |

### Adding a visualization

1. Implement [`Preset`](src/graphics/preset.ts) in its own directory under `src/presets/`. Own the scene, camera and GPU resources. Fit the scene in `resize` and release resources in `dispose`.
2. In `update`, read the [`AudioFrame`](src/audio/metrics.ts) passed to the preset. The renderer samples the timeline once per frame. Treat the feature buffer as read-only and valid until the next frame. Copy only the measurements needed for visual history.
3. Register a [`Visualization`](src/ui/visualizations.ts) with a stable factory, controls, accessible description and optional overlay. Keep preset-specific state with the preset. See the [Afterglow controls](src/presets/afterglow/mode.tsx) for a working example.

The viewport applies the most recent selection on the next visible frame. A different factory replaces and disposes the old scene while retaining the renderer, canvas, audio clock and capture graph. The new scene starts at its home viewpoint. Changing bar count, sensitivity, gap, history speed or bass punch affects only the display. Only explicit edits to analysis settings and a reset configure the worklet.

### Signal processing and rendering

The worklet measures attacks every block. Two low-pass stages at 165 Hz track fast bass changes independently of the FFT. Spectrum maps a rise above the recent bass level and a fraction of the input peak to a pulse centered at 55 Hz. It follows the release control up to 70 ms. Band normalization also accounts for the full mix so a faint overtone stays faint.

A second detector compares both the low-pass signal and a 105 Hz bandpass against their recent levels. It publishes a timestamp and normalized strength immediately, refines the strength over 30 ms and holds off retriggering for 95 ms. Afterglow starts the outward stroke on the first rendered frame that sees a fresh timestamp. Subsequent motion follows the audio clock. Holding a note keeps the folds wide without continuously shaking the view.

At 48 kHz, a 128-sample block spans 2.67 ms. A 512-sample Hann window measures midrange and treble with a 256-sample hop. A 2,048-sample window covers the lower mids and the broad bass band with a 1,024-sample hop. Both sizes double above 64 kHz.

Below 120 Hz a third transform measures 512 samples of the low-pass signal at one twelfth of the input rate, or one twenty-fourth above 64 kHz. At 48 kHz this gives 7.81 Hz bin spacing over 128 ms. A rolloff below 22 Hz reduces infrasonic leakage. This longer window takes time to resolve the note. The kick detector responds independently, and digital silence starts the release on the first quiet block.

The worklet uses the actual block size, precomputed FFT tables and reused buffers. It posts 257 floats at the short hop and on urgent attacks. These include 200 logarithmic samples across the selected frequencies. The fixed bands and positive spectral flux use the existing transforms independently of the selected range. To preserve waveform shape, the worklet sums signed areas in 32 time buckets over the latest short window and quantizes their relative heights to 31 levels. Individual PCM samples stay in the worklet. Adjacent bars can share FFT bins, especially when zooming into a narrow range. Each displayed group retains the strongest reading.

Afterglow stores a live row and 95 older rows in a small RGBA texture. Each row holds six envelopes, attack strength, flux and the waveform contour. The GPU interpolates between snapshots on the audio clock. Five draws render the depth-tested sheet, waveform ribbons, outer strands, soft lights and sparks. Each uses the same spatial mapping. The shader builds the glow around the emitting geometry without a full-screen blur or a feedback buffer.

In Spectrum a single-channel texture holds up to 64 rows of bar heights. A single instanced draw renders all the bars. Rotating or zooming reveals earlier rows and adds a floor grid in a second draw. The live row updates independently of the history interval. Reduced motion removes camera easing. The idle view skips GPU submissions once the camera settles.

The renderer starts with smaller pixel and geometry budgets on coarse-pointer devices. It keeps every live bar and fits whole history rows into the remaining budget. Two high-pressure windows trigger a reduction, with faster backoff after six consecutive frames below 30 FPS. If the lowest normal budget still misses 30 FPS, a final tier caps the render target at 350,000 pixels. Recovery takes twelve stable windows per tier. Hidden pages stop drawing and disconnect analysis while keeping the share active. Page exit releases capture. Device loss offers a fresh WebGL2 canvas without rebuilding the audio engine.

## Measurement

Open `/?stats` during development. Use `/?backend=webgl&stats` for the forced fallback. The overlay reports FPS, frame interval and standard deviation, CPU submission time, draw calls, backend, resolution, sample rate, FFT sizes and counts, block sizes and counts, levels, bass attack strength and onset age. In Afterglow it also shows the last bass hit, stroke, shake, traveling wave, camera dive and geometry counts. Open **Settings → Afterglow debug** in development for a silent repeating preview at 50–200 BPM while idle. Switch the membrane, waveform, strands, soft lights and sparks on or off independently. Production omits these debug tools.

Signal tests check the timing of a known impulse, fast bass attacks, sustained notes, stereo volume and the shape of the low end at 200 bars. The Afterglow browser test measures the spatial spread of bright pixels before a preview kick, on the first frame and after recovery, with shake and shockwave disabled. Spectrum browser tests count rendered bar slots, measure lit pixels around 48 Hz and 8 kHz and retune the range during one share. They also verify right-drag panning, rotation, zoom, reset and touch gestures across orientation changes.

For physical timing, feed repeated known bass impulses into the system output and use a synchronized audio and light measurement to compare the impulse with the rise of the left bars. Report the source, device, refresh rate, browser, backend, median and tail latency. Separate OS capture, DSP windows, message delivery, frame scheduling, GPU submission, compositor and display scanout. Audio output buffering and Bluetooth can shift perceived sync. The onset value measures only the time from the detected block's end to the frame's audio sample.

The targets are 120+ FPS on capable desktops, 60–120 FPS on capable phones and under 30 ms reaction where the source and hardware permit. A production smoke profile used Linux Chromium 160.0.8195.19 on a Ryzen 7 9800X3D host with SwiftShader, 1080 × 720, automatic quality and a synthetic stream of 48 Hz bass pulses, midrange and treble. Each path warmed up for six seconds and sampled animation-frame intervals for eight seconds. The 3D runs used a centered 1.49× zoom.

| Software backend | View | FPS | Mean | Standard deviation | P95 |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGPU | Front, 96 bars | 60.0 | 16.7 ms | 0.06 ms | 16.8 ms |
| WebGL2 | Front, 96 bars | 60.0 | 16.7 ms | 0.06 ms | 16.8 ms |
| WebGPU | 3D, 96 bars | 57.9 | 17.3 ms | 3.1 ms | 16.8 ms |
| WebGL2 | 3D, 96 bars | 53.5 | 18.7 ms | 10.1 ms | 33.3 ms |
| WebGPU | 3D, 200 bars | 40.4 | 24.7 ms | 9.3 ms | 33.4 ms |
| WebGL2 | 3D, 200 bars | 51.6 | 19.4 ms | 13.2 ms | 33.3 ms |

The maximum workload varied between runs. A second 200-bar run measured 50.0 FPS on WebGPU and 41.7 FPS on WebGL2, with 95th-percentile intervals of 33.4 and 66.7 ms. The previous commit (`24b6d96`) measured 49.3 and 49.6 FPS respectively on the same host, with 95th-percentile intervals of 33.4 and 50.0 ms.

Automatic quality can drop history rows sooner at higher bar counts, so the 3D runs can cover different depths. These software-rendered callback intervals cannot establish hardware GPU throughput or end-to-end latency. Physical desktop and mobile checks remain for the real permission flow, iOS microphone behavior, system audio availability, output routing, display refresh rate, battery and thermal behavior, touch targets, orientation, safe areas, interruptions and context recovery.

### Retro profiles

Headless Chromium 160.0.8195.19 under WSL ran the production build with SwiftShader on a Ryzen 7 9800X3D, a 1080 × 720 viewport and automatic quality. Each run used the synthetic mix of 48 Hz pulses, mids and treble. After six seconds of warmup, the profiler sampled animation frame callbacks for eight seconds. Parallax used the centered 0.50× overview. The other scenes used their home views.

| Scene | Canvas | Backend | FPS | Mean | Standard deviation | P95 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Undertow | 864 × 576 | WebGPU | 60.0 | 16.67 ms | 0.057 ms | 16.7 ms |
| Undertow | 864 × 576 | WebGL2 | 60.0 | 16.67 ms | 0.060 ms | 16.8 ms |
| Depth Charge | 720 × 480 | WebGPU | 60.0 | 16.67 ms | 0.054 ms | 16.7 ms |
| Depth Charge | 720 × 480 | WebGL2 | 60.0 | 16.67 ms | 0.054 ms | 16.7 ms |
| Parallax | 720 × 480 | WebGPU | 60.0 | 16.67 ms | 0.056 ms | 16.7 ms |
| Parallax | 720 × 480 | WebGL2 | 60.0 | 16.67 ms | 0.056 ms | 16.7 ms |
| Supercoil | 864 × 576 | WebGPU | 60.0 | 16.67 ms | 0.059 ms | 16.8 ms |
| Supercoil | 864 × 576 | WebGL2 | 60.0 | 16.67 ms | 0.057 ms | 16.7 ms |

The browser tests compare lit pixel locations immediately before and on the first preview frame with procedural motion paused. The signal tests check detection separately. Physical high-refresh pacing, mobile thermals, hardware WebGPU and audio-to-light latency still need device measurements.

### Afterglow profile

The production profile used the same synthetic mix, six-second warmup and eight-second sample as the LED checks. Chromium 160.0.8195.19 ran on Linux under WSL with a 1080 × 720 viewport. The hardware run used ANGLE over Mesa D3D12 on a GeForce RTX 3090. The automatic backend selected WebGL2. A second hardware profile used a 1920 × 1080 viewport and a 70-second sample to cover a camera dive. The software runs used the Ryzen 7 9800X3D host and reached the lowest quality tier.

| Device and backend | Final canvas | FPS | Mean | Standard deviation | P95 |
| --- | --- | ---: | ---: | ---: | ---: |
| RTX 3090 WebGL2 | 1080 × 720 | 60.0 | 16.7 ms | 0.06 ms | 16.8 ms |
| RTX 3090 WebGL2, 70 s | 1920 × 1080 | 59.9 | 16.7 ms | 1.29 ms | 16.8 ms |
| SwiftShader WebGPU | 725 × 483 | 35.6 | 28.1 ms | 8.9 ms | 33.4 ms |
| SwiftShader WebGL2 | 725 × 483 | 26.8 | 37.3 ms | 42.9 ms | 83.4 ms |

In a separate deterministic WebGL2 render, a 70 Hz kick at 0.085 peak amplitude under a 1,300 Hz tone at 0.30 reached the detector 12 ms into the synthetic signal change. The first 60 Hz frame after the strike showed a 24% increase in the root mean square distance of blue pixels from the center. The camera path and automatic flow were held still. The signal passed through the analysis and timeline directly, bypassing capture and message delivery.

The performance intervals measure animation frame callbacks. Hardware WebGPU, high-refresh displays, physical phones and end-to-end audio-to-light latency remain unmeasured.

## Publishing

[The workflow](.github/workflows/pages.yml) builds and tests pull requests and main. Successful main runs upload only `dist/` and deploy through the GitHub Pages environment. Pages uses GitHub Actions as its source with HTTPS enforced. Vite emits relative asset URLs and a separate hashed worklet via `?worker&url`. Three generates the shaders locally. No production backend, database, secrets, custom headers or external asset hosts are needed.

GitHub Pages serves the visualizer at [audio.grantklassy.com](https://audio.grantklassy.com/). In Cloudflare, the DNS-only `CNAME` record for `audio` points to `grantklassy.github.io`, following [GitHub’s subdomain instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#configuring-a-subdomain).
