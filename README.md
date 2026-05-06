# Audio FFT Visualizer

Real-time audio frequency visualizer with an FFT bar chart and scrolling waterfall spectrogram. No build tools, no frameworks — pure vanilla JS with a Python dev server.

## Quick Start

```bash
# 1. Generate the demo audio file
make demo

# 2. Start the dev server
make serve

# 3. Open in browser
open http://localhost:8000
```

Then click **▶** to start playback.

## Controls

| Control | Action |
|---|---|
| **▶ / ⏸** button | Play / Pause |
| Track dropdown | Select audio track |
| Volume slider | Adjust output volume |
| Mouse move / touch / any key | Show controls (auto-hide after 8 s) |
| Drag & drop audio file | Load file directly in browser |

## Display

| Area | Content |
|---|---|
| Top 40% | FFT bar chart — logarithmic frequency axis, 20 Hz – Nyquist |
| Bottom 60% | Scrolling waterfall spectrogram — newest data at top |

## Static Hosting

The visualizer works without a server — just open `index.html` directly:

- Drop any audio file (WAV / MP3 / OGG / FLAC) onto the page to load it
- Falls back to `audio/demo.wav` when no server track list is available

## Development

```bash
make test       # run all tests
make test-js    # JS unit tests (node tests/test_utils.js)
make test-py    # Python integration tests (unittest)
make clean      # remove generated files
```

## Browser Support

| Browser | Minimum version |
|---|---|
| Chrome | 66+ |
| Firefox | 60+ |
| Safari | 14.1+ |
| iOS Safari | 14.5+ |

## Architecture

```
utils.js   — pure math/color utilities (UMD, testable in Node.js)
app.js     — audio pipeline, rendering loop, UI controls
index.html — canvas + controls overlay
style.css  — dark theme, responsive, mobile-optimized
serve.py   — local HTTP server with /api/tracks endpoint
gen-demo.py — generates audio/demo.wav (stdlib only)
```
