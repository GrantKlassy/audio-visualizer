# Permanent engineering requirements

These requirements apply throughout the repository. Read this file before editing. Preserve the visual composition, low latency, consistent frame pacing and mobile compatibility as priorities. Focus on one excellent preset. Explain trade-offs and obtain approval before introducing a major architecture change or new framework.

## Local Node setup

- Before running Node or npm commands, run `nvm use` from the repository root in the same shell. If Bash cannot find `nvm`, first run `source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" --no-use`.
- Run `nvm install` if the pinned version is missing. Use the npm version bundled with Node. Avoid system Node and temporary Node installations under `/tmp`.
- Keep `.nvmrc` as the exact version for local development and GitHub Actions. Keep `engines.node` and `@types/node` on the same major version.

## Boundaries

- Keep Vite, strict TypeScript and a static client. Use React for accessible HTML controls. Own the scene, resources and animation loop in Three.js. Keep the audio engine independent of React, Three.js and specific presets.
- Keep input ownership, worklet processing, feature extraction, timing, renderer setup, preset shaders, performance management and UI separate. New presets implement `Preset` and consume the existing metrics interface. Leave the audio graph intact when changing visuals.
- Verify stable versions and peer compatibility before dependency changes. Minimize dependencies. Commit `package-lock.json` and use `npm ci` in CI.

## Audio and privacy

- Process all audio locally. Never transmit, upload, record, log or persist audio. Start capture only through an explicit user gesture and browser permission. Detect unavailable APIs and handle denials, absent audio tracks and late grants.
- Never monitor captured streams through speakers. Keep a single listening path for files and built-in signals. Show a capture indicator and a working stop action even with controls hidden.
- Own and release every stream track, node, port, object URL and audio context. Test switching, cancellation, source termination, backgrounding and teardown.
- Run time-critical processing in AudioWorklet. Use actual sample rate and block length. Keep onset detection independent from short and long spectral windows. Preserve peak, RMS, adaptive normalization and configurable attack and release. Avoid smoothing away attacks.
- Preallocate buffers. Avoid locks, heavy work, per-block allocation, PCM copies between threads and unbounded queues. Pass compact timestamped features using the audio clock. Preserve adjustable sync offsets without mandatory lookahead or extra playback buffering.

## Rendering and performance

- Use a single persistent viewport canvas and one display-paced rendering loop. Use WebGPURenderer with WebGL2 fallback and portable TSL. Keep a recovery path for device/context loss. Avoid React state writes inside frame loops.
- Drive procedural geometry, lighting and particle motion on the GPU. Reuse geometry, materials, textures, typed arrays and uniforms. Avoid hot-path garbage, GPU readbacks, synchronous GPU waits, unnecessary passes and network activity.
- Adapt resolution and workload to sustained frame pressure. Retain manual quality controls. Respect touch, keyboard access, reduced motion, safe areas, orientation changes, dynamic viewports and mobile power limits. Suspend unnecessary rendering and analysis in hidden pages.
- Target 120+ FPS on capable desktops, 60–120 FPS on capable mobile devices and under 30 ms audio-to-visual reaction where hardware permits. Measure actual frame variability and costs. Identify browser, device, backend, resolution and test conditions. Distinguish capture, DSP, rendering, output and display delay. Never report internal timing as measured end-to-end latency.
- Keep diagnostics development-only. Preserve the deterministic click/flash synchronization check.

## Verification and deployment

- Run `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e`. Keep deterministic signal tests and production-browser checks for both GPU paths, input lifecycle, failure cases and mobile controls. Profile relevant performance changes and document any untested physical-device behavior.
- Deploy only Vite's `dist/` via GitHub Actions to GitHub Pages over HTTPS. Keep URLs compatible with the project URL and a root custom domain. Verify emitted worklets, assets, shaders and workers in production. Require no server runtime, API keys, database, SSR, special headers or SharedArrayBuffer.
