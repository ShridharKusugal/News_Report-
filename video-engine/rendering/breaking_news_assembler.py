from __future__ import annotations

import os
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw, ImageFont

from rendering.ffmpeg_pipeline import _has_audio_stream, _run_cmd, find_ffmpeg_executable


def load_multilingual_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Load a font supporting Kannada, Devanagari (Hindi), and Latin/English."""
    candidates = [
        ("C:/Windows/Fonts/Nirmala.ttc", 1 if bold else 0),
        ("C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf", 0),
        ("/usr/share/fonts/truetype/noto/NotoSansKannada-Bold.ttf" if bold else "/usr/share/fonts/truetype/noto/NotoSansKannada-Regular.ttf", 0),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 0),
    ]
    for path, idx in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size, index=idx)
            except Exception:
                try:
                    return ImageFont.truetype(path, size)
                except Exception:
                    pass
    return ImageFont.load_default()


def _wrap_text(
    text: str,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    max_px: int,
    draw: ImageDraw.ImageDraw,
    max_lines: int = 3,
) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        test = f"{cur} {w}".strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if (bbox[2] - bbox[0]) > max_px and cur:
            lines.append(cur)
            cur = w
            if len(lines) >= max_lines:
                break
        else:
            cur = test
    if cur and len(lines) < max_lines:
        lines.append(cur)
    return lines


def render_soch_tak_scene_card(
    output_path: Path,
    *,
    width: int,
    height: int,
    badge: str,
    headline: str,
    subline: str,
    footer: str,
    scene_tag: str = "SOCH TAK • ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ",
    presenter_label: str = "",
) -> Path:
    img = Image.new("RGB", (width, height), (12, 24, 42))
    draw = ImageDraw.Draw(img)

    # Top red TV broadcast header & gold accent stripe
    draw.rectangle([(0, 0), (width, int(height * 0.13))], fill=(215, 25, 32))
    draw.rectangle([(0, int(height * 0.13)), (width, int(height * 0.142))], fill=(244, 197, 66))

    # Bottom dark ticker bar with red BREAKING flag
    draw.rectangle([(0, int(height * 0.87)), (width, height)], fill=(15, 17, 22))
    draw.rectangle([(0, int(height * 0.87)), (int(width * 0.22), height)], fill=(215, 25, 32))

    f_logo = load_multilingual_font(max(22, int(height * 0.045)), bold=True)
    f_badge = load_multilingual_font(max(18, int(height * 0.030)), bold=True)
    f_title = load_multilingual_font(max(26, int(height * 0.050)), bold=True)
    f_sub = load_multilingual_font(max(18, int(height * 0.030)), bold=False)
    f_foot = load_multilingual_font(max(15, int(height * 0.024)), bold=True)

    draw.text((int(width * 0.04), int(height * 0.035)), "SOCH TAK | ಸೋಚ್ ಟಕ್", fill="#FFFFFF", font=f_logo)
    draw.text((int(width * 0.62), int(height * 0.045)), scene_tag[:34], fill="#F4C542", font=f_badge)

    draw.rectangle([(int(width * 0.05), int(height * 0.19)), (int(width * 0.56), int(height * 0.265))], fill=(168, 15, 23))
    draw.text((int(width * 0.065), int(height * 0.205)), badge[:46], fill="#FFFFFF", font=f_badge)

    if presenter_label:
        draw.rectangle([(int(width * 0.59), int(height * 0.19)), (int(width * 0.95), int(height * 0.265))], fill=(19, 38, 59))
        draw.text((int(width * 0.605), int(height * 0.205)), presenter_label[:34], fill="#F4C542", font=f_badge)

    lines = _wrap_text(headline, f_title, int(width * 0.88), draw, max_lines=3)
    y = int(height * 0.31)
    for line in lines:
        draw.text((int(width * 0.05), y), line, fill="#FFFFFF", font=f_title)
        y += int(height * 0.085)

    sub_lines = _wrap_text(subline, f_sub, int(width * 0.88), draw, max_lines=3)
    y = max(y + 14, int(height * 0.59))
    for sline in sub_lines:
        draw.text((int(width * 0.05), y), sline, fill="#F2F2F2", font=f_sub)
        y += int(height * 0.05)

    draw.text((int(width * 0.025), int(height * 0.91)), "BREAKING NEWS", fill="#FFFFFF", font=f_foot)
    draw.text((int(width * 0.24), int(height * 0.91)), footer[:90], fill="#F4C542", font=f_foot)

    img.save(output_path, "PNG")
    return output_path


def render_soch_tak_overlay(
    output_path: Path,
    *,
    width: int,
    height: int,
    anchor_name: str,
    scene_label: str,
    headline: str,
    caption: str,
    ticker: str,
) -> Path:
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    f_bug = load_multilingual_font(max(14, int(height * 0.024)), bold=True)
    f_name = load_multilingual_font(max(16, int(height * 0.028)), bold=True)
    f_sub = load_multilingual_font(max(14, int(height * 0.022)), bold=False)
    f_tick = load_multilingual_font(max(14, int(height * 0.022)), bold=True)

    draw.rectangle([(int(width * 0.03), int(height * 0.035)), (int(width * 0.36), int(height * 0.095))], fill=(215, 25, 32, 240))
    draw.text((int(width * 0.042), int(height * 0.048)), "SOCH TAK • ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ", fill=(255, 255, 255, 255), font=f_bug)

    draw.rectangle([(int(width * 0.65), int(height * 0.035)), (int(width * 0.97), int(height * 0.095))], fill=(16, 27, 43, 232))
    draw.text((int(width * 0.665), int(height * 0.048)), f"{scene_label[:20]} • COMEDY", fill=(244, 197, 66, 255), font=f_bug)

    lt_top = int(height * 0.75)
    lt_mid = int(height * 0.825)
    lt_bot = int(height * 0.90)
    draw.rectangle([(int(width * 0.03), lt_top), (int(width * 0.045), lt_bot)], fill=(215, 25, 32, 255))
    draw.rectangle([(int(width * 0.045), lt_top), (int(width * 0.97), lt_mid)], fill=(16, 27, 43, 240))
    draw.rectangle([(int(width * 0.045), lt_mid), (int(width * 0.97), lt_bot)], fill=(255, 255, 255, 244))

    draw.text((int(width * 0.058), int(height * 0.768)), f"{anchor_name} • {headline[:56]}", fill=(255, 255, 255, 255), font=f_name)
    draw.text((int(width * 0.058), int(height * 0.842)), caption[:92], fill=(17, 17, 17, 255), font=f_sub)

    draw.rectangle([(0, int(height * 0.915)), (int(width * 0.21), height)], fill=(215, 25, 32, 255))
    draw.rectangle([(int(width * 0.21), int(height * 0.915)), (width, height)], fill=(17, 17, 17, 248))
    draw.text((int(width * 0.02), int(height * 0.938)), "BREAKING NEWS", fill=(255, 255, 255, 255), font=f_tick)
    draw.text((int(width * 0.225), int(height * 0.938)), ticker[:92], fill=(244, 197, 66, 255), font=f_tick)

    img.save(output_path, "PNG")
    return output_path


def _probe_duration(ffmpeg_exe: str, file_path: Path) -> float:
    proc = subprocess.run([ffmpeg_exe, "-i", str(file_path)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=False)
    for line in proc.stderr.splitlines():
        if "Duration:" in line:
            raw = line.split("Duration:")[1].split(",")[0].strip()
            parts = raw.split(":")
            if len(parts) == 3:
                return max(0.5, float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2]))
    return 4.0


@dataclass
class UploadedMediaAsset:
    path: Path
    media_type: str  # image | video
    caption: str


@dataclass
class VoiceSlotInput:
    segment_key: str
    title: str
    voice_role: str
    presenter_name: str
    subtitle_text: str
    audio_path: Path | None = None
    trim_start_sec: float = 0.0
    trim_end_sec: float | None = None
    volume_gain: float = 1.0
    footage_path: Path | None = None
    footage_media_type: str | None = None


@dataclass
class AudioTrackInput:
    path: Path
    track_type: str
    volume: float = 0.18
    start_time_sec: float = 0.0
    end_time_sec: float | None = None
    fade_in_sec: float = 0.35
    fade_out_sec: float = 0.6


@dataclass
class BreakingVideoPlan:
    story_id: str
    case_code: str
    headline: str
    secondary_headline: str
    anchor_name: str
    reporter_name: str
    ticker_text: str
    closing_statement: str
    story_audio_path: Path | None = None
    intro_audio_path: Path | None = None
    closing_audio_path: Path | None = None
    voice_slots: list[VoiceSlotInput] = field(default_factory=list)
    media_assets: list[UploadedMediaAsset] = field(default_factory=list)
    audio_tracks: list[AudioTrackInput] = field(default_factory=list)
    target_resolution: str = "1920x1080"
    fps: int = 30


def _compose_visual_over_audio(
    ffmpeg: str,
    visual_path: Path | None,
    visual_type: str | None,
    fallback_card_png: Path,
    overlay_png: Path,
    audio_in_path: Path,
    audio_trim_start: float,
    audio_dur: float,
    audio_gain: float,
    out_mp4: Path,
    width: int,
    height: int,
    fps: int,
) -> None:
    gain = max(0.3, min(2.0, float(audio_gain or 1.0)))
    if visual_path and visual_path.exists() and visual_type in {"image", "video"}:
        in_flags = ["-loop", "1", "-t", f"{audio_dur:.3f}"] if visual_type == "image" else ["-stream_loop", "-1"]
        _run_cmd([
            ffmpeg, "-y",
            *in_flags, "-i", str(visual_path),
            "-i", str(overlay_png),
            "-ss", f"{max(0.0, audio_trim_start):.3f}", "-t", f"{audio_dur:.3f}", "-i", str(audio_in_path),
            "-filter_complex",
            f"[0:v]scale=160:90:force_original_aspect_ratio=increase,crop=160:90,boxblur=4:2,scale={width}:{height}[bg];"
            f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease[fg];"
            f"[bg][fg]overlay=(W-w)/2:(H-h)/2,fps={fps}[framed];"
            f"[framed][1:v]overlay=0:0,format=yuv420p[v];"
            f"[2:a]volume={gain:.2f},aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "160k", "-t", f"{audio_dur:.3f}", str(out_mp4),
        ])
    else:
        _run_cmd([
            ffmpeg, "-y",
            "-loop", "1", "-t", f"{audio_dur:.3f}", "-i", str(fallback_card_png),
            "-ss", f"{max(0.0, audio_trim_start):.3f}", "-t", f"{audio_dur:.3f}", "-i", str(audio_in_path),
            "-filter_complex",
            f"[0:v]scale={width}:{height},fps={fps},format=yuv420p[v];"
            f"[1:a]volume={gain:.2f},aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "160k", "-t", f"{audio_dur:.3f}", str(out_mp4),
        ])


def _mix_bgm_and_sfx(
    ffmpeg: str,
    base_mp4: Path,
    total_dur: float,
    audio_tracks: list[AudioTrackInput],
    final_mp4: Path,
) -> None:
    if not audio_tracks:
        return
    cmd = [ffmpeg, "-y", "-i", str(base_mp4)]
    filters: list[str] = ["[0:a]aresample=48000,aformat=channel_layouts=stereo[voice]"]
    mix_labels = ["[voice]"]

    for idx, tr in enumerate(audio_tracks):
        if not tr.path.exists():
            continue
        cmd.extend(["-i", str(tr.path)])
        in_idx = idx + 1
        vol = max(0.02, min(0.32, float(tr.volume)))
        start_ms = max(0, int(tr.start_time_sec * 1000))
        track_len = _probe_duration(ffmpeg, tr.path)
        clip_dur = (
            max(0.4, min(total_dur - tr.start_time_sec, float(tr.end_time_sec - tr.start_time_sec)))
            if tr.end_time_sec and tr.end_time_sec > tr.start_time_sec
            else max(0.4, min(track_len, max(0.5, total_dur - tr.start_time_sec)))
        )
        fi = max(0.05, min(clip_dur * 0.4, float(tr.fade_in_sec)))
        fo = max(0.05, min(clip_dur * 0.4, float(tr.fade_out_sec)))
        st_fo = max(0.0, clip_dur - fo)
        lbl = f"[fx{idx}]"
        filters.append(
            f"[{in_idx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{clip_dur:.3f},asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d={fi:.2f},afade=t=out:st={st_fo:.2f}:d={fo:.2f},"
            f"volume={vol:.3f},adelay={start_ms}|{start_ms}{lbl}"
        )
        mix_labels.append(lbl)

    if len(mix_labels) == 1:
        return

    filters.append(f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0[aout]")
    _run_cmd([
        *cmd,
        "-filter_complex", ";".join(filters),
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        str(final_mp4),
    ])


def assemble_breaking_news_video(
    plan: BreakingVideoPlan,
    output_mp4_path: Path,
    thumbnail_path: Path,
    *,
    ffmpeg_explicit: str = "",
    on_progress: Callable[[int, str], None] | None = None,
) -> dict[str, str | float]:
    """Assemble Breaking News MP4 using genuine human audio recordings, uploaded media, and BGM/SFX mix."""
    has_slot_audio = any(s.audio_path and s.audio_path.exists() for s in plan.voice_slots)
    has_legacy_audio = bool(plan.story_audio_path and plan.story_audio_path.exists())
    if not has_slot_audio and not has_legacy_audio:
        raise RuntimeError("VOICE RECORDING PENDING – Please record or upload genuine human narration.")

    ffmpeg = find_ffmpeg_executable(ffmpeg_explicit)
    w_str, h_str = plan.target_resolution.lower().split("x")
    width, height = int(w_str), int(h_str)

    def report(pct: int, msg: str) -> None:
        if on_progress:
            on_progress(pct, msg)

    report(8, "Validating genuine human recordings & incident footage")

    with tempfile.TemporaryDirectory(prefix="sochtak_breaking_") as tmpdir:
        tmp = Path(tmpdir)
        scenes: list[Path] = []

        # 1. SOCH TAK OPENING ANIMATION (3s instrumental sting)
        report(16, "Rendering 1/8: SOCH TAK Breaking News Opening")
        open_png = tmp / "scene_open.png"
        render_soch_tak_scene_card(
            open_png,
            width=width,
            height=height,
            badge="ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ • BREAKING NEWS",
            headline=plan.headline,
            subline=plan.secondary_headline,
            footer=plan.ticker_text,
            scene_tag="SOCH TAK • OPENING",
            presenter_label=f"ANCHOR: {plan.anchor_name}",
        )
        open_mp4 = tmp / "scene_open.mp4"
        _run_cmd([
            ffmpeg, "-y",
            "-loop", "1", "-t", "2.8", "-i", str(open_png),
            "-f", "lavfi", "-t", "2.8", "-i", "sine=frequency=523:sample_rate=48000",
            "-filter_complex",
            f"[0:v]scale={width}:{height},fps={plan.fps},format=yuv420p[v];"
            "[1:a]volume=0.05,afade=t=out:st=2.0:d=0.8,aformat=channel_layouts=stereo:sample_rates=48000[a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "160k", "-shortest", str(open_mp4),
        ])
        scenes.append(open_mp4)

        if has_slot_audio:
            # Multi-segment Studio Assembly: renders ONLY segments that have actual human audio/footage (never fakes placeholders!)
            active_slots = [s for s in plan.voice_slots if s.audio_path and s.audio_path.exists()]
            media_assets = list(plan.media_assets)
            media_idx = 0

            for idx, slot in enumerate(active_slots):
                pct = 24 + int(56 * ((idx + 1) / max(1, len(active_slots))))
                report(pct, f"Rendering human voice segment: {slot.title}")

                raw_dur = _probe_duration(ffmpeg, slot.audio_path)  # type: ignore[arg-type]
                t_start = max(0.0, float(slot.trim_start_sec or 0.0))
                t_end = float(slot.trim_end_sec) if (slot.trim_end_sec and slot.trim_end_sec > t_start) else raw_dur
                seg_dur = max(0.8, min(raw_dur - t_start, t_end - t_start))

                # Choose visual: slot's own presenter/reporter footage first, else uploaded incident media for incident/reporter/support slots
                vis_path: Path | None = None
                vis_type: str | None = None
                vis_caption = slot.subtitle_text or plan.secondary_headline
                if slot.footage_path and slot.footage_path.exists() and slot.footage_media_type:
                    vis_path = slot.footage_path
                    vis_type = slot.footage_media_type
                elif slot.segment_key in {"breaking_incident", "field_reporter", "platform_intro"} and media_assets:
                    asset = media_assets[media_idx % len(media_assets)]
                    vis_path = asset.path
                    vis_type = asset.media_type
                    vis_caption = asset.caption or vis_caption
                    media_idx += 1

                card_png = tmp / f"slot_card_{idx}.png"
                render_soch_tak_scene_card(
                    card_png,
                    width=width,
                    height=height,
                    badge=f"{slot.voice_role.upper()} • {slot.title.split('–')[-1].strip()}",
                    headline=plan.headline,
                    subline=slot.subtitle_text or plan.secondary_headline,
                    footer=plan.ticker_text,
                    scene_tag=slot.title[:28],
                    presenter_label=f"{slot.presenter_name} ({slot.voice_role})",
                )
                ov_png = tmp / f"slot_ov_{idx}.png"
                render_soch_tak_overlay(
                    ov_png,
                    width=width,
                    height=height,
                    anchor_name=f"{slot.presenter_name} ({slot.voice_role})",
                    scene_label=slot.title[:20],
                    headline=plan.headline,
                    caption=vis_caption,
                    ticker=plan.ticker_text,
                )
                seg_mp4 = tmp / f"slot_seg_{idx}.mp4"
                _compose_visual_over_audio(
                    ffmpeg,
                    vis_path,
                    vis_type,
                    card_png,
                    ov_png,
                    slot.audio_path,  # type: ignore[arg-type]
                    t_start,
                    seg_dur,
                    slot.volume_gain,
                    seg_mp4,
                    width,
                    height,
                    plan.fps,
                )
                scenes.append(seg_mp4)
        else:
            # Legacy single-audio path (Female Anchor Booth) preserving 6-scene structure
            assert plan.story_audio_path is not None
            story_audio_dur = max(3.0, _probe_duration(ffmpeg, plan.story_audio_path))
            if plan.intro_audio_path and plan.intro_audio_path.exists():
                report(32, "Rendering Female Anchor Library Intro")
                s2_png = tmp / "scene2.png"
                render_soch_tak_scene_card(
                    s2_png, width=width, height=height,
                    badge=f"ANCHOR: {plan.anchor_name.upper()}", headline=plan.headline,
                    subline="ನಮಸ್ಕಾರ! SOCH TAKಗೆ ಸ್ವಾಗತ • Human Anchor Audio Desk", footer=plan.ticker_text, scene_tag="ANCHOR INTRO",
                )
                s2_mp4 = tmp / "scene2.mp4"
                intro_dur = _probe_duration(ffmpeg, plan.intro_audio_path)
                _compose_visual_over_audio(
                    ffmpeg, None, None, s2_png, s2_png, plan.intro_audio_path, 0.0, intro_dur, 1.0, s2_mp4, width, height, plan.fps
                )
                scenes.append(s2_mp4)

            report(52, "Rendering Uploaded Media Coverage + Female Anchor Narration")
            cov_mp4 = tmp / "cov_scene.mp4"
            if not plan.media_assets:
                cov_png = tmp / "cov_card.png"
                render_soch_tak_scene_card(
                    cov_png, width=width, height=height, badge="MAIN INCIDENT COVERAGE",
                    headline=plan.headline, subline=plan.secondary_headline, footer=plan.ticker_text, scene_tag="REPORT",
                )
                _compose_visual_over_audio(
                    ffmpeg, None, None, cov_png, cov_png, plan.story_audio_path, 0.0, story_audio_dur, 1.0, cov_mp4, width, height, plan.fps
                )
                scenes.append(cov_mp4)
            else:
                media_clips: list[Path] = []
                per_dur = max(3.0, story_audio_dur / len(plan.media_assets))
                for idx, asset in enumerate(plan.media_assets):
                    ov_png = tmp / f"ov_{idx}.png"
                    render_soch_tak_overlay(
                        ov_png, width=width, height=height, anchor_name=plan.anchor_name,
                        scene_label=f"MEDIA #{idx + 1}", headline=plan.headline, caption=asset.caption, ticker=plan.ticker_text,
                    )
                    clip_out = tmp / f"m_{idx}.mp4"
                    in_f = ["-loop", "1", "-t", f"{per_dur:.3f}"] if asset.media_type == "image" else ["-stream_loop", "-1"]
                    _run_cmd([
                        ffmpeg, "-y", *in_f, "-i", str(asset.path), "-i", str(ov_png),
                        "-filter_complex",
                        f"[0:v]scale=160:90:force_original_aspect_ratio=increase,crop=160:90,boxblur=4:2,scale={width}:{height}[bg];"
                        f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease[fg];"
                        f"[bg][fg]overlay=(W-w)/2:(H-h)/2,fps={plan.fps}[framed];"
                        f"[framed][1:v]overlay=0:0,format=yuv420p[v]",
                        "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-t", f"{per_dur:.3f}", str(clip_out),
                    ])
                    media_clips.append(clip_out)
                vis_all = tmp / "vis_all.mp4"
                if len(media_clips) == 1:
                    vis_all = media_clips[0]
                else:
                    cl = tmp / "ml.txt"
                    cl.write_text("\n".join(f"file '{c.as_posix()}'" for c in media_clips), encoding="utf-8")
                    _run_cmd([ffmpeg, "-y", "-f", "concat", "-safe", "0", "-i", str(cl), "-c", "copy", str(vis_all)])
                _run_cmd([
                    ffmpeg, "-y", "-i", str(vis_all), "-i", str(plan.story_audio_path),
                    "-filter_complex", "[1:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", str(cov_mp4),
                ])
                scenes.append(cov_mp4)

            if plan.closing_audio_path and plan.closing_audio_path.exists():
                s5_png = tmp / "s5.png"
                render_soch_tak_scene_card(
                    s5_png, width=width, height=height, badge="FINAL SUMMARY", headline=plan.headline,
                    subline=plan.closing_statement, footer="SOCH TAK", scene_tag="SUMMARY",
                )
                s5_mp4 = tmp / "s5.mp4"
                close_dur = _probe_duration(ffmpeg, plan.closing_audio_path)
                _compose_visual_over_audio(
                    ffmpeg, None, None, s5_png, s5_png, plan.closing_audio_path, 0.0, close_dur, 1.0, s5_mp4, width, height, plan.fps
                )
                scenes.append(s5_mp4)

        # CLOSING SOCH TAK SLATE (2.8s)
        report(84, "Rendering SOCH TAK Closing Tagline")
        close_png = tmp / "scene_close.png"
        render_soch_tak_scene_card(
            close_png,
            width=width,
            height=height,
            badge="SOCH TAK • ಸೋಚ್ ಟಕ್",
            headline="ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ! • ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
            subline=f"Anchor: {plan.anchor_name} • Reporter: {plan.reporter_name} • Fictional Comedy",
            footer="SOCH TAK TELEVISION NEWS",
            scene_tag="CLOSING",
        )
        close_mp4 = tmp / "scene_close.mp4"
        _run_cmd([
            ffmpeg, "-y", "-loop", "1", "-t", "2.8", "-i", str(close_png),
            "-f", "lavfi", "-t", "2.8", "-i", "sine=frequency=440:sample_rate=48000",
            "-filter_complex",
            f"[0:v]scale={width}:{height},fps={plan.fps},format=yuv420p[v];"
            "[1:a]volume=0.04,afade=t=out:st=1.8:d=1.0,aformat=channel_layouts=stereo:sample_rates=48000[a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "160k", "-shortest", str(close_mp4),
        ])
        scenes.append(close_mp4)

        report(90, "Assembling broadcast video timeline")
        pre_bgm_mp4 = tmp / "pre_bgm.mp4"
        concat_cmd = [ffmpeg, "-y"]
        concat_inputs = []
        for idx, sc in enumerate(scenes):
            concat_cmd.extend(["-i", str(sc)])
            concat_inputs.append(f"[{idx}:v:0][{idx}:a:0]")
        concat_filter = "".join(concat_inputs) + f"concat=n={len(scenes)}:v=1:a=1[vcat][acat]"
        _run_cmd([
            *concat_cmd,
            "-filter_complex", concat_filter,
            "-map", "[vcat]", "-map", "[acat]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart",
            str(pre_bgm_mp4),
        ])

        output_mp4_path.parent.mkdir(parents=True, exist_ok=True)
        total_dur = _probe_duration(ffmpeg, pre_bgm_mp4)
        if plan.audio_tracks:
            report(94, "Mixing background music & sound effects beneath human voice")
            _mix_bgm_and_sfx(ffmpeg, pre_bgm_mp4, total_dur, plan.audio_tracks, output_mp4_path)
        else:
            output_mp4_path.write_bytes(pre_bgm_mp4.read_bytes())

        report(97, "Extracting 16:9 broadcast thumbnail")
        _run_cmd([
            ffmpeg, "-y", "-ss", "00:00:01", "-i", str(output_mp4_path),
            "-vframes", "1", "-q:v", "2", str(thumbnail_path),
        ])

        final_dur = _probe_duration(ffmpeg, output_mp4_path)
        report(100, "Breaking News MP4 export complete")
        return {
            "duration_sec": round(final_dur, 2),
            "resolution": f"{width}x{height}",
        }
