#!/usr/bin/env python3
"""Synthesises the reveal sounds (original, generated here; no samples).

    python3 scripts/make-sounds.py            # needs numpy + ffmpeg

Timbre: a felt-mallet voice (soft attack, fast-decaying upper partials) with a short diffuse tail.
  majority  G4 -> C5  the step home: "you are with the crowd"
  minority  D5 -> A5  an open rising fifth, left ringing: "you stand on your own"
  neutral   E4        one quiet note
The second note falls on SECOND_NOTE, the same beat as the second haptic pulse (src/lib/reveal.ts BEAT_MS).
"""
import pathlib
import subprocess
import tempfile
import wave

import numpy as np

SR = 48_000
SECOND_NOTE = 0.13
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "sounds"
# (frequency ratio, level, decay time constant in s)
PARTIALS = [(1.0, 1.0, 0.34), (2.0, 0.26, 0.17), (3.0, 0.07, 0.08), (4.02, 0.035, 0.045)]


def note(freq, samples, level, ring):
    t = np.arange(samples) / SR
    out = np.zeros_like(t)
    for ratio, amp, tau in PARTIALS:
        for detune in (-0.0009, 0.0009):  # slow beating = warmth
            out += 0.5 * amp * np.exp(-t / (tau * ring)) * np.sin(2 * np.pi * freq * ratio * (1 + detune) * t)
    attack = int(SR * 0.007)
    out[:attack] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(attack) / attack)
    return level * out


def render(notes, length):
    n = int(SR * length)
    dry = np.zeros(n)
    for start, freq, level, ring in notes:
        i = int(SR * start)
        dry[i:] += note(freq, n - i, level, ring)
    # Diffuse tail: exponentially decaying, low-passed noise. Fixed seed keeps the output reproducible.
    m = int(SR * 0.35)
    ir = np.random.default_rng(7).standard_normal(m) * np.exp(-np.arange(m) / (SR * 0.09))
    ir = np.convolve(ir, np.hanning(41) / np.hanning(41).sum(), mode="same")
    ir[: int(SR * 0.012)] = 0
    ir /= np.sqrt((ir**2).sum())
    out = dry + 0.16 * np.convolve(dry, ir)[:n]
    fade = int(SR * 0.18)
    out[-fade:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(fade) / fade)
    return out


def write(name, audio, peak_db):
    pcm = (audio / np.abs(audio).max() * 10 ** (peak_db / 20) * 32767).round().astype("<i2")
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f"{name}.m4a"
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / "a.wav"
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", "96k", "-map_metadata", "-1",
             "-fflags", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart", str(target)],
            check=True,
        )
    print(f"{target.name}: {target.stat().st_size / 1024:.1f} KB, {len(pcm) / SR:.2f} s")


G4, C5, D5, A5, E4 = 392.0, 523.25, 587.33, 880.0, 329.63
write("majority", render([(0, G4, 0.8, 0.8), (SECOND_NOTE, C5, 1.0, 1.1)], 1.2), -3)
write("minority", render([(0, D5, 0.75, 0.8), (SECOND_NOTE, A5, 0.85, 1.35)], 1.35), -4)
write("neutral", render([(0, E4, 1.0, 0.9)], 0.9), -7)
