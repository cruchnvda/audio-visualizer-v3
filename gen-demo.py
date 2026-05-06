"""Generate a demo WAV file with interesting spectral content (~15 seconds)."""
import math
import os
import struct
import wave

SAMPLE_RATE = 44100
NUM_CHANNELS = 1
SAMPLE_WIDTH = 2  # 16-bit
MAX_AMPLITUDE = 32767
OUTPUT_PATH = os.path.join(os.path.dirname(__file__), 'audio', 'demo.wav')

TWO_PI = 2.0 * math.pi


def sine(freq, t):
    return math.sin(TWO_PI * freq * t)


def _segment_sweep(duration, freq_start, freq_end, amplitude=0.6):
    """Linear-in-log-space frequency sweep."""
    n = int(SAMPLE_RATE * duration)
    samples = []
    log_start = math.log(freq_start)
    log_end = math.log(freq_end)
    phase = 0.0
    for i in range(n):
        t_norm = i / n
        freq = math.exp(log_start + t_norm * (log_end - log_start))
        phase += TWO_PI * freq / SAMPLE_RATE
        samples.append(amplitude * math.sin(phase))
    return samples


def _segment_chord(duration, freqs, amplitude=0.5):
    """Mix of sine tones (chord/harmonics)."""
    n = int(SAMPLE_RATE * duration)
    scale = amplitude / len(freqs)
    samples = []
    for i in range(n):
        t = i / SAMPLE_RATE
        v = sum(scale * sine(f, t) for f in freqs)
        samples.append(v)
    return samples


def _segment_silence(duration):
    n = int(SAMPLE_RATE * duration)
    return [0.0] * n


def _segment_impulse_burst(duration, rate_hz=8.0, amplitude=0.8):
    """Periodic impulses (clicks) at rate_hz."""
    n = int(SAMPLE_RATE * duration)
    period = int(SAMPLE_RATE / rate_hz)
    samples = []
    for i in range(n):
        if i % period == 0:
            samples.append(amplitude)
        else:
            # Exponential decay after impulse
            phase_in_period = i % period
            samples.append(amplitude * math.exp(-phase_in_period * 0.003))
    return samples


def _normalize(samples):
    peak = max(abs(s) for s in samples)
    if peak < 1e-9:
        return samples
    return [s / peak for s in samples]


def _apply_fade(samples, fade_samples=2205):
    """Apply fade-in and fade-out over fade_samples frames."""
    result = list(samples)
    fade = min(fade_samples, len(result) // 2)
    for i in range(fade):
        t = i / fade
        result[i] *= t
        result[-(i + 1)] *= t
    return result


def generate():
    segments = []
    # 1. Upward sweep 200 Hz → 4000 Hz (4 sec)
    segments += _segment_sweep(4.0, 200, 4000, amplitude=0.7)
    # 2. Chord: fundamental + harmonics 110, 220, 330, 440, 880, 1320 Hz (3 sec)
    segments += _segment_chord(3.0, [110, 220, 330, 440, 880, 1320], amplitude=0.65)
    # 3. Downward sweep 5000 Hz → 100 Hz (4 sec)
    segments += _segment_sweep(4.0, 5000, 100, amplitude=0.7)
    # 4. Silence (0.5 sec)
    segments += _segment_silence(0.5)
    # 5. Impulse burst at 12 Hz (2 sec)
    segments += _segment_impulse_burst(2.0, rate_hz=12.0, amplitude=0.9)
    # 6. High-freq chord: 1000, 2000, 3000, 4000 Hz (1.5 sec)
    segments += _segment_chord(1.5, [1000, 2000, 3000, 4000], amplitude=0.55)

    normalized = _normalize(segments)
    faded = _apply_fade(normalized)

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with wave.open(OUTPUT_PATH, 'w') as wf:
        wf.setnchannels(NUM_CHANNELS)
        wf.setsampwidth(SAMPLE_WIDTH)
        wf.setframerate(SAMPLE_RATE)
        packed = struct.pack(f'<{len(faded)}h',
                             *(int(s * MAX_AMPLITUDE) for s in faded))
        wf.writeframes(packed)

    duration = len(faded) / SAMPLE_RATE
    print(f'Generated {OUTPUT_PATH}  ({duration:.1f}s, {len(faded)} samples)')


if __name__ == '__main__':
    generate()
