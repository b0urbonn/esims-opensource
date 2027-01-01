"""Makes the video's soundtrack (original, synthesized here). Usage: python3 music.py out.wav"""
import math, random, struct, sys, wave

RATE, LENGTH = 44100, 36.0
BEAT = 0.6                      # 100 bpm, so 36 s is 15 bars of four
CUTS = [4.4, 10.6, 16.6, 22.0, 28.0, 31.6]   # scene changes in video.html
N = int(RATE * LENGTH)
left, right = [0.0] * N, [0.0] * N
random.seed(7)

def hz(midi): return 440.0 * 2 ** ((midi - 69) / 12)

def add(start, length, voice, pan=0.0):
    first = int(start * RATE)
    for i in range(int(length * RATE)):
        if first + i >= N: break
        v = voice(i / RATE)
        left[first + i] += v * (1 - pan); right[first + i] += v * (1 + pan)

def pad(freq, length, level):
    def voice(t):
        env = min(1.0, t / 0.5) * min(1.0, max(0.0, (length - t) / 0.6))
        w = 2 * math.pi * freq * t
        return level * env * (math.sin(w) + 0.5 * math.sin(w * 1.004) + 0.18 * math.sin(2 * w))
    return voice

def pluck(freq, level, decay=9.0):
    def voice(t):
        w = 2 * math.pi * freq * t
        return level * min(1.0, t / 0.004) * math.exp(-decay * t) * (math.sin(w) + 0.3 * math.sin(3 * w) * math.exp(-14 * t))
    return voice

def kick(t):
    phase = 2 * math.pi * (46 * t + (95 / 28) * (1 - math.exp(-28 * t)))
    return 0.30 * math.exp(-11 * t) * math.sin(phase)

def hat(level):
    last = [0.0]
    def voice(t):
        noise = random.uniform(-1, 1); out = noise - last[0]; last[0] = noise
        return level * math.exp(-70 * t) * out
    return voice

def whoosh(length):
    state = [0.0]
    def voice(t):
        x = t / length
        k = 0.02 + 0.30 * x * x                      # opens up as it rises
        state[0] += k * (random.uniform(-1, 1) - state[0])
        return 0.30 * math.sin(math.pi * x ** 1.6) ** 2 * state[0]
    return voice

# C  G  Am  F, as (bass note, chord)
CHORDS = [(36, [60, 64, 67, 72]), (43, [59, 62, 67, 71]), (45, [60, 64, 69, 72]), (41, [60, 65, 69, 72])]
BAR = 4 * BEAT
for bar in range(15):
    t0 = bar * BAR
    root, chord = CHORDS[bar % 4] if bar < 13 else CHORDS[0]   # settle on C for the logo
    for j, note in enumerate(chord[:3]):
        add(t0, BAR + 0.4, pad(hz(note - 12), BAR + 0.4, 0.045), pan=(j - 1) * 0.35)
    for beat in (0, 2):
        add(t0 + beat * BEAT, 1.1, pluck(hz(root), 0.16, decay=3.0))
    if bar < 13:
        for step, index in enumerate([0, 1, 2, 3, 2, 1, 2, 1]):
            add(t0 + step * BEAT / 2, 0.5, pluck(hz(chord[index] + 12), 0.055), pan=0.4 if step % 2 else -0.4)
    if 1 <= bar < 13:
        for beat in range(4):
            add(t0 + beat * BEAT, 0.4, kick)
            add(t0 + beat * BEAT + BEAT / 2, 0.09, hat(0.045), pan=0.25)

for cut in CUTS:
    add(cut - 0.45, 0.6, whoosh(0.6))
    add(cut, 0.9, pluck(hz(84), 0.07, decay=5.0), pan=0.2)
for i, note in enumerate([72, 76, 79, 84]):          # closing chime
    add(31.7 + i * 0.12, 3.5, pluck(hz(note), 0.12, decay=1.4), pan=(i - 1.5) * 0.25)

peak = max(max(map(abs, left)), max(map(abs, right)))
gain = 0.7 / peak
frames = bytearray()
for i in range(N):
    t = i / RATE
    fade = min(1.0, t / 0.25) * min(1.0, (LENGTH - t) / 1.8)
    frames += struct.pack('<hh', int(left[i] * gain * fade * 32767), int(right[i] * gain * fade * 32767))
with wave.open(sys.argv[1], 'wb') as out:
    out.setnchannels(2); out.setsampwidth(2); out.setframerate(RATE); out.writeframes(bytes(frames))
