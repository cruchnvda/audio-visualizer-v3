# Implementation Plan — Audio FFT Visualizer

## Overview

11 tasks, TDD where testable. Each commit is one task.

---

## Task 1 — Project scaffold

Files: `.gitignore`, `audio/.gitkeep`, `tests/.gitkeep`

Create `.gitignore` excluding `__pycache__/`, `*.pyc`, `audio/demo.wav`.
Create empty `audio/` and `tests/` dirs with `.gitkeep`.

---

## Task 2 — Write failing JS tests (`tests/test_utils.js`)

TDD: write tests before implementation. Run with `node tests/test_utils.js` — expect failures since `utils.js` doesn't exist yet.

Tests cover:
- `clamp(v, lo, hi)`: basic cases, at boundary
- `lerp(a, b, t)`: t=0, t=1, t=0.5
- `buildFreqBinMap(fftSize, sampleRate, numBars, minHz, maxHz)`:
  - returns array of length `numBars`
  - all indices in [0, fftSize/2 - 1]
  - monotonically non-decreasing
- `barColor(amplitude)`: returns string, amplitude=0 green-ish, amplitude=255 magenta-ish
- `waterfallColor(amplitude)`: returns string, amplitude=0 black, amplitude=255 white-ish

Uses Node.js `assert` module, no test framework. Exits non-zero on failure.

---

## Task 3 — Implement `utils.js` (UMD module)

Makes Task 2 tests pass.

UMD pattern: works in `require()` (Node tests) and browser (`<script>`).

Exports:
- `clamp(v, lo, hi)` — Math.min/max
- `lerp(a, b, t)` — a + (b-a)*t
- `buildFreqBinMap(fftSize, sampleRate, numBars, minHz, maxHz)` — log-spaced bin indices
- `barColor(amp)` — 0-255 → CSS rgba, gradient: green→yellow→red→magenta
- `waterfallColor(amp)` — 0-255 → CSS rgba, gradient: black→blue→cyan→green→yellow→red→white

Constants at top: `MIN_HZ = 20`, `NYQUIST_DIVISOR = 2`.

---

## Task 4 — Write failing Python tests (`test_serve.py`)

TDD: spin up real server on random port, test HTTP responses.

Tests cover:
- `GET /api/tracks` → 200, `Content-Type: application/json`, valid JSON array
- CORS header `Access-Control-Allow-Origin: *` on `/api/tracks`
- `GET /` → 200, `Content-Type: text/html`
- `GET /nonexistent.xyz` → 404
- Path traversal `GET /../etc/passwd` → 400 or 404 (not 200)
- Static file serving: `GET /style.css` once the file exists (skip if absent)

Run with `python3 -m unittest test_serve.py`.

---

## Task 5 — Implement `serve.py`

Makes Task 4 tests pass.

- `http.server.BaseHTTPRequestHandler` subclass
- Port via CLI arg (default 8000)
- `GET /api/tracks`: scan `audio/` dir for `.wav`/`.mp3`/`.ogg`/`.flac`, return JSON array of paths like `audio/demo.wav`
- Static file serving from project root with MIME types
- CORS: `Access-Control-Allow-Origin: *` on all responses
- Path traversal: resolve real path, reject if outside project root
- 404 for unknown paths

---

## Task 6 — Implement `gen-demo.py` and generate `audio/demo.wav`

Pure Python stdlib (`wave`, `struct`, `math`). No external deps.

Generates ~15s mono 44100Hz 16-bit WAV with:
- Frequency sweep (200 Hz → 2000 Hz over 5 seconds)
- Chord (fundamental + harmonics: 220, 440, 880, 1320 Hz, 3 seconds)
- Another sweep (500 Hz → 5000 Hz, 4 seconds)
- Silence + impulse burst (1 second each)

Mix signals, normalize, write WAV. Run it immediately to produce `audio/demo.wav`.

---

## Task 7 — Implement `style.css`

Dark theme. Layout:
- `body`: `background: #000; color: #fff; margin: 0; overflow: hidden`
- `#canvas`: `display: block; width: 100vw; height: 100vh`
- `#controls`: fixed overlay, bottom-center, `transition: opacity 0.4s`
- `.hidden`: `opacity: 0; pointer-events: none`
- Controls elements: `min-height: 44px`, `font-size: 16px`, `touch-action: manipulation`
- `#play-btn`: large, styled button
- `#volume-slider`, `#track-select`: full-width within controls
- Mobile media query: centered column, padding

---

## Task 8 — Implement `index.html`

Minimal markup:
- `<!DOCTYPE html>`, charset utf-8, viewport meta (prevent iOS zoom: `width=device-width, initial-scale=1`)
- `<canvas id="canvas">` with aria-label
- `<div id="controls">` with:
  - `<select id="track-select" aria-label="Track">` 
  - `<button id="play-btn" aria-label="Play">▶</button>`
  - `<label>Volume <input type="range" id="volume-slider" min="0" max="1" step="0.01" value="0.8"></label>`
- `<script src="utils.js">`, `<script src="app.js">`
- Drag-and-drop instructions in a `<p id="hint">`

---

## Task 9 — Implement `app.js`

Application core. Constants section at top.

### Constants
```
FFT_SIZE = 2048
SMOOTHING = 0.8
DEFAULT_NUM_BARS = 128
MIN_BARS = 32
MAX_BARS = 128
FRAME_WINDOW = 60
SLOW_THRESHOLD_MS = 18
FAST_THRESHOLD_MS = 12
PEAK_DECAY = 1.5
CONTROL_HIDE_MS = 8000
FALLBACK_TRACKS = ['audio/demo.wav']
```

### Structure
- `AudioState` object (not globals): ctx, source, gainNode, analyser, buffer, isPlaying, pauseOffset, startTime
- `RenderState`: numBars, peaks[], frameTimes[], waterfallCanvas, waterfallCtx, freqBinMap[]
- `UIState`: hideTimer, controlsEl

### Key functions
- `initAudio()` — creates AudioContext (on user gesture), AnalyserNode, GainNode, chains them
- `loadTrack(url)` — fetch + decodeAudioData (try/catch), updates buffer
- `play()` — creates AudioBufferSourceNode, connects, starts at pauseOffset
- `pause()` — updates pauseOffset, calls source.stop() in try/catch
- `renderLoop()` — rAF loop: renderBars() + renderWaterfall() + adaptQuality()
- `renderBars(data)` — draws 40% of canvas, log-mapped, peak hold
- `renderWaterfall(data)` — draws 60% of canvas, scrolling via drawImage
- `adaptQuality()` — frame timing window, adjust numBars
- `populateTracks()` — fetch /api/tracks, fallback to FALLBACK_TRACKS
- `setupDragDrop()` — dragover + drop handlers
- `setupControls()` — event listeners, auto-hide timer
- `init()` — called on DOMContentLoaded

---

## Task 10 — Implement `Makefile`

Targets:
- `demo`: `python3 gen-demo.py`
- `serve`: `python3 serve.py`
- `test`: `$(MAKE) test-js && $(MAKE) test-py`
- `test-js`: `node tests/test_utils.js`
- `test-py`: `python3 -m unittest test_serve.py -v`
- `clean`: remove `audio/demo.wav`, `__pycache__/`, `*.pyc`
- `.PHONY` for all targets

---

## Task 11 — Implement `README.md`

Sections:
- Quick Start (3 commands: make demo, make serve, open browser)
- Controls table (keyboard shortcuts + mouse)
- Browser support table
- Static hosting note (drag-and-drop)
- Dev / Testing section
