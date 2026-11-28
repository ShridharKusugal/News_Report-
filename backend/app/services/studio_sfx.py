import io
import math
import struct
import wave


PRESET_META = {
    "breaking_alert": ("Breaking News TV Alert Stinger", 2.5, 0.22),
    "intro_music": ("SOCH TAK Studio Intro Theme", 6.0, 0.16),
    "dramatic_bgm": ("Dramatic Tension Underline Bed", 12.0, 0.14),
    "transition_sfx": ("Newsroom Whoosh & Chime Transition", 1.2, 0.22),
    "funny_sfx": ("Lighthearted Comedy Boing Chord", 1.5, 0.24),
    "closing_music": ("Bulletin Sign-Off Instrumental Bed", 5.0, 0.16),
}


def generate_studio_instrumental_wav(track_type: str) -> tuple[bytes, float]:
    """Generate non-vocal instrumental chimes/alerts/beds strictly for BGM/SFX tracks (never for speech)."""
    _, duration_sec, _ = PRESET_META.get(track_type, ("Studio Cue", 3.0, 0.16))
    sample_rate = 24000
    n_frames = int(sample_rate * duration_sec)
    buf = io.BytesIO()

    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_frames):
            t = i / sample_rate
            fade_in = min(1.0, t / 0.15)
            fade_out = min(1.0, max(0.0, (duration_sec - t) / 0.25))
            env = fade_in * fade_out

            if track_type == "breaking_alert":
                pulse = 1.0 if int(t * 4) % 2 == 0 else 0.55
                val = pulse * (0.55 * math.sin(2 * math.pi * 659.25 * t) + 0.45 * math.sin(2 * math.pi * 987.77 * t))
            elif track_type == "funny_sfx":
                f_sweep = 260.0 + 380.0 * math.sin(math.pi * min(1.0, t / duration_sec))
                val = math.sin(2 * math.pi * f_sweep * t)
            elif track_type == "transition_sfx":
                val = 0.6 * math.sin(2 * math.pi * (420 + 280 * t) * t) + 0.4 * math.sin(2 * math.pi * 880 * t)
            elif track_type == "intro_music":
                val = 0.4 * math.sin(2 * math.pi * 220 * t) + 0.35 * math.sin(2 * math.pi * 329.63 * t) + 0.25 * math.sin(2 * math.pi * 440 * t)
            elif track_type == "closing_music":
                val = 0.45 * math.sin(2 * math.pi * 196 * t) + 0.35 * math.sin(2 * math.pi * 293.66 * t) + 0.2 * math.sin(2 * math.pi * 392 * t)
            else:
                # dramatic_bgm low pulse
                beat = 0.65 + 0.35 * math.sin(2 * math.pi * 2.0 * t)
                val = beat * (0.6 * math.sin(2 * math.pi * 110.0 * t) + 0.4 * math.sin(2 * math.pi * 164.81 * t))

            sample = max(-32767, min(32767, int(9000 * env * val)))
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(bytes(frames))
    return buf.getvalue(), float(duration_sec)
