/* global AudioUtils */
'use strict';

// ── Constants ────────────────────────────────────────────────────────────────
const FFT_SIZE = 2048;
const SMOOTHING = 0.8;
const DEFAULT_NUM_BARS = 128;
const MIN_BARS = 32;
const MAX_BARS = 128;
const FRAME_WINDOW = 60;
const SLOW_THRESHOLD_MS = 18;
const FAST_THRESHOLD_MS = 12;
const PEAK_DECAY = 1.5;
const CONTROL_HIDE_MS = 8000;
const FALLBACK_TRACKS = ['audio/demo.wav'];
const MIN_HZ = 20;
const BAR_AREA_RATIO = 0.4;   // top 40% for bars
const WFALL_AREA_RATIO = 0.6; // bottom 60% for waterfall

const { clamp, buildFreqBinMap, barColor, waterfallColor } = AudioUtils;

// ── State ─────────────────────────────────────────────────────────────────────
const audio = {
  ctx: null,
  source: null,
  gainNode: null,
  analyser: null,
  buffer: null,
  isPlaying: false,
  pauseOffset: 0,
  startTime: 0,
};

const render = {
  numBars: DEFAULT_NUM_BARS,
  peaks: new Float32Array(MAX_BARS),
  frameTimes: [],
  waterfallCanvas: null,
  waterfallCtx: null,
  freqBinMap: null,
  rafId: null,
};

const ui = {
  hideTimer: null,
  controlsEl: null,
  playBtn: null,
  trackSelect: null,
  volumeSlider: null,
  dropOverlay: null,
  hintEl: null,
  canvas: null,
  ctx2d: null,
};

// ── Audio init (requires user gesture) ───────────────────────────────────────
function ensureAudioContext() {
  if (!audio.ctx) {
    audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    audio.analyser = audio.ctx.createAnalyser();
    audio.analyser.fftSize = FFT_SIZE;
    audio.analyser.smoothingTimeConstant = SMOOTHING;

    audio.gainNode = audio.ctx.createGain();
    audio.gainNode.gain.value = parseFloat(ui.volumeSlider.value);

    audio.analyser.connect(audio.gainNode);
    audio.gainNode.connect(audio.ctx.destination);
  }
  if (audio.ctx.state === 'suspended') {
    audio.ctx.resume().catch(err => console.error('AudioContext resume failed:', err));
  }
}

// ── Load track ────────────────────────────────────────────────────────────────
async function loadTrack(url) {
  stopSource();
  audio.pauseOffset = 0;
  audio.buffer = null;

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
    const arrayBuf = await resp.arrayBuffer();
    audio.buffer = await audio.ctx.decodeAudioData(arrayBuf);
  } catch (err) {
    console.error('Failed to load track:', err);
    return;
  }

  play();
}

// ── Playback ──────────────────────────────────────────────────────────────────
function play() {
  if (!audio.buffer || !audio.ctx) return;

  stopSource();

  const source = audio.ctx.createBufferSource();
  source.buffer = audio.buffer;
  source.loop = true;
  source.connect(audio.analyser);

  const offset = audio.pauseOffset % audio.buffer.duration;
  source.start(0, offset);
  audio.source = source;
  audio.startTime = audio.ctx.currentTime;
  audio.isPlaying = true;

  ui.playBtn.textContent = '⏸'; // ⏸
  ui.playBtn.setAttribute('aria-label', 'Pause');

  if (!render.rafId) startRenderLoop();
}

function stopSource() {
  if (audio.source) {
    try { audio.source.stop(); } catch (e) { /* already stopped — expected */ }
    try { audio.source.disconnect(); } catch (e) { /* already disconnected — expected */ }
    audio.source = null;
  }
}

function pause() {
  if (!audio.isPlaying) return;
  audio.pauseOffset += audio.ctx.currentTime - audio.startTime;
  stopSource();
  audio.isPlaying = false;

  ui.playBtn.textContent = '▶'; // ▶
  ui.playBtn.setAttribute('aria-label', 'Play');
}

function togglePlayPause() {
  ensureAudioContext();
  if (audio.isPlaying) {
    pause();
  } else if (audio.buffer) {
    play();
  } else {
    const selected = ui.trackSelect.value;
    if (selected) loadTrack(selected);
  }
}

// ── Track population ──────────────────────────────────────────────────────────
async function populateTracks() {
  let tracks = FALLBACK_TRACKS;
  try {
    const resp = await fetch('/api/tracks');
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) tracks = data;
    }
  } catch (e) {
    // server unavailable — use fallback silently (expected in static hosting)
  }

  ui.trackSelect.innerHTML = '';
  tracks.forEach(path => {
    const opt = document.createElement('option');
    opt.value = path;
    opt.textContent = path.replace(/^audio\//, '').replace(/\.[^.]+$/, '');
    ui.trackSelect.appendChild(opt);
  });
}

// ── Rendering ─────────────────────────────────────────────────────────────────
function buildBinMap() {
  if (!audio.ctx) return;
  const nyquist = audio.ctx.sampleRate / 2;
  render.freqBinMap = buildFreqBinMap(FFT_SIZE, audio.ctx.sampleRate,
                                      render.numBars, MIN_HZ, nyquist);
}

function initWaterfallCanvas(wfWidth, wfHeight) {
  render.waterfallCanvas = document.createElement('canvas');
  render.waterfallCanvas.width = wfWidth;
  render.waterfallCanvas.height = wfHeight;
  render.waterfallCtx = render.waterfallCanvas.getContext('2d');
  render.waterfallCtx.fillStyle = '#000';
  render.waterfallCtx.fillRect(0, 0, wfWidth, wfHeight);
}

function renderBars(data, x, y, w, h) {
  const ctx = ui.ctx2d;
  ctx.fillStyle = '#000';
  ctx.fillRect(x, y, w, h);

  if (!render.freqBinMap) return;

  const barW = w / render.numBars;
  const gap = Math.max(1, Math.floor(barW * 0.15));

  for (let i = 0; i < render.numBars; i++) {
    const bin = render.freqBinMap[i];
    const amp = data[bin];
    const barH = (amp / 255) * h;
    const bx = Math.round(x + i * barW);
    const bw = Math.max(1, Math.round(barW) - gap);

    ctx.fillStyle = barColor(amp);
    ctx.fillRect(bx, y + h - barH, bw, barH);

    // Peak hold
    if (amp >= render.peaks[i]) {
      render.peaks[i] = amp;
    } else {
      render.peaks[i] = Math.max(0, render.peaks[i] - PEAK_DECAY);
    }

    const peakY = y + h - (render.peaks[i] / 255) * h;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(bx, peakY, bw, 2);
  }
}

function renderWaterfall(data, x, y, w, h) {
  const wfc = render.waterfallCanvas;
  const wfCtx = render.waterfallCtx;

  // Resize offscreen canvas if needed
  if (!wfc || wfc.width !== w || wfc.height !== h) {
    initWaterfallCanvas(w, h);
  }

  // Scroll down by 1 pixel
  wfCtx.drawImage(wfc, 0, 0, w, h - 1, 0, 1, w, h - 1);

  // Draw new row at top
  const barW = w / render.numBars;
  for (let i = 0; i < render.numBars; i++) {
    const bin = render.freqBinMap ? render.freqBinMap[i] : i;
    const amp = data[bin];
    wfCtx.fillStyle = waterfallColor(amp);
    const bx = Math.round(i * barW);
    const bw = Math.max(1, Math.round((i + 1) * barW) - bx);
    wfCtx.fillRect(bx, 0, bw, 1);
  }

  // Blit offscreen canvas onto main canvas
  ui.ctx2d.drawImage(wfc, x, y, w, h);
}

function adaptQuality(frameMs) {
  render.frameTimes.push(frameMs);
  if (render.frameTimes.length > FRAME_WINDOW) render.frameTimes.shift();
  if (render.frameTimes.length < FRAME_WINDOW) return;

  const avg = render.frameTimes.reduce((a, b) => a + b, 0) / FRAME_WINDOW;
  if (avg > SLOW_THRESHOLD_MS && render.numBars > MIN_BARS) {
    render.numBars = Math.max(MIN_BARS, render.numBars - 8);
    render.freqBinMap = null; // rebuild next frame
  } else if (avg < FAST_THRESHOLD_MS && render.numBars < MAX_BARS) {
    render.numBars = Math.min(MAX_BARS, render.numBars + 8);
    render.freqBinMap = null;
  }
}

let lastTimestamp = 0;

function renderLoop(timestamp) {
  render.rafId = requestAnimationFrame(renderLoop);

  const frameMs = timestamp - lastTimestamp;
  lastTimestamp = timestamp;
  if (frameMs > 0 && frameMs < 200) adaptQuality(frameMs);

  const W = ui.canvas.width;
  const H = ui.canvas.height;
  const barH = Math.floor(H * BAR_AREA_RATIO);
  const wfH = H - barH;

  if (!render.freqBinMap && audio.ctx) buildBinMap();

  const data = new Uint8Array(FFT_SIZE / 2);
  if (audio.analyser) {
    audio.analyser.getByteFrequencyData(data);
  }

  renderBars(data, 0, 0, W, barH);
  renderWaterfall(data, 0, barH, W, wfH);
}

function startRenderLoop() {
  if (render.rafId) return;
  lastTimestamp = performance.now();
  render.rafId = requestAnimationFrame(renderLoop);
}

// ── Canvas resize ─────────────────────────────────────────────────────────────
function resizeCanvas() {
  ui.canvas.width = window.innerWidth;
  ui.canvas.height = window.innerHeight;
  render.waterfallCanvas = null; // force reinit
  render.freqBinMap = null;
}

// ── Controls auto-hide ────────────────────────────────────────────────────────
function showControls() {
  ui.controlsEl.classList.remove('hidden');
  clearTimeout(ui.hideTimer);
  ui.hideTimer = setTimeout(() => ui.controlsEl.classList.add('hidden'), CONTROL_HIDE_MS);
}

// ── Drag and drop ─────────────────────────────────────────────────────────────
function setupDragDrop() {
  document.addEventListener('dragover', e => {
    e.preventDefault();
    ui.dropOverlay.classList.add('active');
  });

  document.addEventListener('dragleave', e => {
    if (e.relatedTarget === null) ui.dropOverlay.classList.remove('active');
  });

  document.addEventListener('drop', async e => {
    e.preventDefault();
    ui.dropOverlay.classList.remove('active');
    const file = e.dataTransfer.files[0];
    if (!file) return;

    ensureAudioContext();
    const url = URL.createObjectURL(file);
    stopSource();
    audio.pauseOffset = 0;
    audio.buffer = null;

    try {
      const arrayBuf = await file.arrayBuffer();
      audio.buffer = await audio.ctx.decodeAudioData(arrayBuf);

      // Add to track selector
      const opt = document.createElement('option');
      opt.value = url;
      opt.textContent = file.name.replace(/\.[^.]+$/, '');
      ui.trackSelect.insertBefore(opt, ui.trackSelect.firstChild);
      ui.trackSelect.value = url;
    } catch (err) {
      console.error('Failed to decode dropped file:', err);
      return;
    }

    play();
    ui.hintEl.classList.add('hidden');
  });
}

// ── Controls setup ────────────────────────────────────────────────────────────
function setupControls() {
  ui.playBtn.addEventListener('click', togglePlayPause);

  ui.trackSelect.addEventListener('change', () => {
    ensureAudioContext();
    const url = ui.trackSelect.value;
    if (url) loadTrack(url);
  });

  ui.volumeSlider.addEventListener('input', () => {
    if (audio.gainNode) {
      audio.gainNode.gain.value = parseFloat(ui.volumeSlider.value);
    }
  });

  const wakeControls = () => showControls();
  document.addEventListener('mousemove', wakeControls);
  document.addEventListener('touchstart', wakeControls, { passive: true });
  document.addEventListener('keydown', wakeControls);

  showControls();
}

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  ui.canvas = document.getElementById('canvas');
  ui.ctx2d = ui.canvas.getContext('2d');
  ui.controlsEl = document.getElementById('controls');
  ui.playBtn = document.getElementById('play-btn');
  ui.trackSelect = document.getElementById('track-select');
  ui.volumeSlider = document.getElementById('volume-slider');
  ui.dropOverlay = document.getElementById('drop-overlay');
  ui.hintEl = document.getElementById('hint');

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  await populateTracks();
  setupControls();
  setupDragDrop();

  startRenderLoop();
}

document.addEventListener('DOMContentLoaded', init);
