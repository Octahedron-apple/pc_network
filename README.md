<p align="center">
  <img src="./assets/logo.svg" alt="Beige DOS CRT PC Logo" width="128" height="128" />
</p>

<h1 align="center">The Flawed 1980s/90s PC Network</h1>

<p align="center">
  A frontend-only multi-node browser simulation of 1980s/90s PCs running in isolated Web Workers connected by a "dirty" virtual coax/serial network bus.
</p>

---

## Showcase

<video src="./docs/assets/demo.mp4" controls width="100%" poster="./docs/assets/demo.png">
  Your browser does not support the video tag. <a href="./docs/assets/demo.mp4">Watch demo.mp4</a>
</video>

![Flawed 1980s/90s PC Network Terminal](./docs/assets/demo.png)

## Features

- **Beige Chassis & CRT UI:** P31 Green, Amber, and VGA Blue phosphor modes, toggleable scanlines, and hardware status LEDs (`POWER`, `CARRIER`, `HDD / FDD`).
- **Dirty Virtual Network Bus (`js/network-bus.js`):**
  - Baud-rate trickle throttling (1200–14,400+ baud).
  - Coax collisions when multiple nodes transmit simultaneously.
  - Random serial line noise injection and `NO CARRIER` drops.
- **Isolated Web Worker Nodes (`workers/pc-node.worker.js`):**
  - Ready for `v86` WASM with `assets/roms/seabios.bin` and `assets/roms/vgabios.bin` included.
  - Graceful stub mode when no OS disk image is mounted.
- **Hardware Audio (`js/audio.js`):** Web Audio API synthesizer for 5.25" floppy seek clunks and carrier tones.

## GitHub Pages Compatibility

All asset, script, worker, and ROM paths are **relative** (`./css/styles.css`, `./js/main.js`, `./workers/pc-node.worker.js`, `../assets/roms/seabios.bin`), so the project can be hosted directly on **GitHub Pages** from the `main` branch root without any build step.

## Running Locally

```bash
python3 -m http.server 8080
```

- App: `http://localhost:8080/`
- Browser Tests: `http://localhost:8080/tests/test-runner.html`

## Running Tests

```bash
python3 tests/run_tests.py
```
