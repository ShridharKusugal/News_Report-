from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw, ImageFont


def find_ffmpeg_executable(explicit_path: str = "") -> str:
    if explicit_path and Path(explicit_path).exists():
        return explicit_path
    which_ffmpeg = shutil.which("ffmpeg")
    if which_ffmpeg:
        return which_ffmpeg
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:
        raise RuntimeError(
            "FFmpeg executable not found. Install FFmpeg or imageio-ffmpeg, or set FFMPEG_PATH."
        ) from exc


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def render_slate_png(
    output_path: Path,
    *,
    width: int,
    height: int,
    headline: str,
    subline: str,
    badge: str = "SOCH TAK",
    footer: str = "SOCH TAK | Every Friend Has a Story. Every Story Makes Headlines. | FICTIONAL COMEDY",
    accent_hex: str = "#D71920",
) -> Path:
    img = Image.new("RGB", (width, height), (7, 17, 31))
    draw = ImageDraw.Draw(img)

    # Broadcast grid bands
    draw.rectangle([(0, 0), (width, int(height * 0.11))], fill=(13, 27, 42))
    draw.rectangle([(0, int(height * 0.11)), (width, int(height * 0.115))], fill=accent_hex)
    draw.rectangle([(0, int(height * 0.87)), (width, height)], fill=(13, 27, 42))
    draw.rectangle([(0, int(height * 0.87)), (width, int(height * 0.876))], fill="#F4C542")

    f_badge = _load_font(max(18, int(height * 0.036)), bold=True)
    f_title = _load_font(max(26, int(height * 0.055)), bold=True)
    f_sub = _load_font(max(18, int(height * 0.032)), bold=False)
    f_foot = _load_font(max(14, int(height * 0.022)), bold=True)

    # Badge pill
    draw.rectangle([(int(width * 0.06), int(height * 0.18)), (int(width * 0.34), int(height * 0.25))], fill=accent_hex)
    draw.text((int(width * 0.075), int(height * 0.195)), badge[:32], fill="#FFFFFF", font=f_badge)

    # Wrapped headline
    words = headline.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        test = f"{cur} {w}".strip()
        if len(test) > 38 and cur:
            lines.append(cur)
            cur = w
        else:
            cur = test
    if cur:
        lines.append(cur)

    y = int(height * 0.31)
    for line in lines[:4]:
        draw.text((int(width * 0.06), y), line, fill="#FFFFFF", font=f_title)
        y += int(height * 0.085)

    draw.text((int(width * 0.06), min(y + 18, int(height * 0.72))), subline[:95], fill="#E8EDF3", font=f_sub)
    draw.text((int(width * 0.06), int(height * 0.91)), footer[:110], fill="#F4C542", font=f_foot)

    img.save(output_path, "PNG")
    return output_path


def render_lower_third_overlay_png(
    output_path: Path,
    *,
    width: int,
    height: int,
    presenter_name: str,
    presenter_role: str,
    lower_third_title: str,
    ticker_text: str,
    department_label: str,
    accent_hex: str = "#D71920",
) -> Path:
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    f_bug = _load_font(max(14, int(height * 0.024)), bold=True)
    f_name = _load_font(max(16, int(height * 0.028)), bold=True)
    f_sub = _load_font(max(13, int(height * 0.021)), bold=False)
    f_tick = _load_font(max(13, int(height * 0.021)), bold=True)

    # Top-left department bug
    draw.rectangle([(int(width * 0.03), int(height * 0.04)), (int(width * 0.27), int(height * 0.095))], fill=(215, 25, 32, 235))
    draw.text((int(width * 0.04), int(height * 0.052)), f"SOCH TAK | {department_label.upper()[:16]}", fill=(255, 255, 255, 255), font=f_bug)

    # Top-right channel watermark + fiction label
    draw.rectangle([(int(width * 0.70), int(height * 0.04)), (int(width * 0.97), int(height * 0.095))], fill=(16, 27, 43, 230))
    draw.text((int(width * 0.715), int(height * 0.052)), "SOCH TAK • COMEDY", fill=(244, 197, 66, 255), font=f_bug)

    # Lower third presenter + headline card
    lt_top = int(height * 0.77)
    lt_bot = int(height * 0.895)
    draw.rectangle([(int(width * 0.03), lt_top), (int(width * 0.042), lt_bot)], fill=(215, 25, 32, 255))
    draw.rectangle([(int(width * 0.042), lt_top), (int(width * 0.97), int(height * 0.835))], fill=(16, 27, 43, 236))
    draw.rectangle([(int(width * 0.042), int(height * 0.835)), (int(width * 0.97), lt_bot)], fill=(242, 242, 242, 242))

    title_line = f"{presenter_name} — {presenter_role}" if presenter_name else lower_third_title
    draw.text((int(width * 0.055), int(height * 0.785)), title_line[:68], fill=(255, 255, 255, 255), font=f_name)
    draw.text((int(width * 0.055), int(height * 0.848)), (lower_third_title or "SOCH TAK Broadcast Desk")[:82], fill=(17, 17, 17, 255), font=f_sub)

    # Bottom ticker bar
    draw.rectangle([(0, int(height * 0.92)), (int(width * 0.18), height)], fill=(215, 25, 32, 255))
    draw.rectangle([(int(width * 0.18), int(height * 0.92)), (width, height)], fill=(17, 17, 17, 248))
    draw.text((int(width * 0.02), int(height * 0.942)), "BREAKING NEWS", fill=(255, 255, 255, 255), font=f_tick)
    draw.text((int(width * 0.195), int(height * 0.942)), (ticker_text or "SOCH TAK — EVERY FRIEND HAS A STORY. EVERY STORY MAKES HEADLINES.")[:95], fill=(244, 197, 66, 255), font=f_tick)

    img.save(output_path, "PNG")
    return output_path


@dataclass
class SegmentRenderInput:
    segment_id: str
    segment_type: str
    title: str
    duration_sec: int
    layout_mode: str
    presenter_name: str
    presenter_role: str
    lower_third_title: str
    lower_third_subtitle: str
    script_excerpt: str
    recording_path: Path | None = None
    media_insert_path: Path | None = None
    media_insert_type: str | None = None  # image | video


@dataclass
class ProgrammeRenderPlan:
    programme_id: str
    headline: str
    department_label: str
    ticker_text: str
    presenter_credits: list[str]
    target_resolution: str = "1280x720"
    fps: int = 30
    segments: list[SegmentRenderInput] = field(default_factory=list)


def _run_cmd(cmd: list[str]) -> str:
    proc = subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg command failed ({proc.returncode}):\n{' '.join(cmd)}\n{proc.stderr[-1500:]}")
    return proc.stderr


def _has_audio_stream(ffmpeg_exe: str, media_path: Path) -> bool:
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(media_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        check=False,
    )
    return "Audio:" in proc.stderr


def assemble_programme_video(
    plan: ProgrammeRenderPlan,
    output_mp4_path: Path,
    thumbnail_path: Path,
    *,
    ffmpeg_explicit: str = "",
    on_progress: Callable[[int, str], None] | None = None,
) -> dict[str, str | float]:
    ffmpeg = find_ffmpeg_executable(ffmpeg_explicit)
    w_str, h_str = plan.target_resolution.lower().split("x")
    width, height = int(w_str), int(h_str)

    def report(pct: int, msg: str) -> None:
        if on_progress:
            on_progress(pct, msg)

    report(5, "Initializing FFmpeg broadcast assembly pipeline")

    with tempfile.TemporaryDirectory(prefix="fnn_render_") as tmpdir:
        tmp = Path(tmpdir)
        normalized_clips: list[Path] = []
        total = max(1, len(plan.segments))

        for idx, seg in enumerate(plan.segments):
            pct = 10 + int((idx / total) * 70)
            report(pct, f"Rendering segment {idx + 1}/{total}: {seg.title}")
            seg_out = tmp / f"seg_{idx:03d}.mp4"

            overlay_png = tmp / f"overlay_{idx:03d}.png"
            render_lower_third_overlay_png(
                overlay_png,
                width=width,
                height=height,
                presenter_name=seg.presenter_name,
                presenter_role=seg.presenter_role,
                lower_third_title=seg.lower_third_title or seg.title,
                ticker_text=plan.ticker_text,
                department_label=plan.department_label,
            )

            if seg.segment_type in ("channel_opening", "channel_closing"):
                slate_png = tmp / f"slate_{idx:03d}.png"
                is_open = seg.segment_type == "channel_opening"
                render_slate_png(
                    slate_png,
                    width=width,
                    height=height,
                    headline=plan.headline if is_open else "SOCH TAK — ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
                    subline=(
                        f"{plan.department_label.upper()} • LIVE STUDIO EDITION"
                        if is_open
                        else f"Credits: {', '.join(plan.presenter_credits[:5]) or 'SOCH TAK Human Presenters'}"
                    ),
                    badge="SOCH TAK BROADCAST" if is_open else "END CREDITS",
                )
                dur = max(3, min(15, seg.duration_sec))
                # Generate clean graphic slate + soft broadcast chime tone at low gain
                cmd = [
                    ffmpeg, "-y",
                    "-loop", "1", "-t", str(dur), "-i", str(slate_png),
                    "-f", "lavfi", "-t", str(dur), "-i", "sine=frequency=440:sample_rate=48000",
                    "-filter_complex",
                    f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,fps={plan.fps},format=yuv420p[v];"
                    "[1:a]volume=0.03,aformat=channel_layouts=stereo:sample_rates=48000[a]",
                    "-map", "[v]", "-map", "[a]",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                    "-c:a", "aac", "-b:a", "128k", "-shortest",
                    str(seg_out),
                ]
                _run_cmd(cmd)
                normalized_clips.append(seg_out)
                continue

            if seg.segment_type == "media_insert" and seg.media_insert_path and seg.media_insert_path.exists():
                dur = max(3, seg.duration_sec)
                if seg.media_insert_type == "image":
                    cmd = [
                        ffmpeg, "-y",
                        "-loop", "1", "-t", str(dur), "-i", str(seg.media_insert_path),
                        "-i", str(overlay_png),
                        "-f", "lavfi", "-t", str(dur), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
                        "-filter_complex",
                        f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease,"
                        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=#07111F,fps={plan.fps}[base];"
                        f"[base][1:v]overlay=0:0,format=yuv420p[v]",
                        "-map", "[v]", "-map", "2:a",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                        "-c:a", "aac", "-b:a", "128k", "-shortest",
                        str(seg_out),
                    ]
                else:
                    has_audio = _has_audio_stream(ffmpeg, seg.media_insert_path)
                    inputs = ["-i", str(seg.media_insert_path), "-i", str(overlay_png)]
                    if not has_audio:
                        inputs += ["-f", "lavfi", "-t", str(dur), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"]
                        a_map = "2:a"
                        a_filter = "[2:a]aformat=channel_layouts=stereo:sample_rates=48000[a]"
                    else:
                        a_map = "[a]"
                        a_filter = "[0:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[a]"
                    cmd = [
                        ffmpeg, "-y", *inputs,
                        "-filter_complex",
                        f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease,"
                        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=#07111F,fps={plan.fps}[base];"
                        f"[base][1:v]overlay=0:0,format=yuv420p[v];{a_filter}",
                        "-map", "[v]", "-map", a_map if a_map.startswith("[") else "2:a",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                        "-c:a", "aac", "-b:a", "128k", "-shortest",
                        str(seg_out),
                    ]
                _run_cmd(cmd)
                normalized_clips.append(seg_out)
                continue

            if not seg.recording_path or not seg.recording_path.exists():
                raise RuntimeError(f"Missing approved human recording file for segment '{seg.title}'")

            has_audio = _has_audio_stream(ffmpeg, seg.recording_path)
            # Support portrait recordings cleanly inside 16:9 frame via blurred background pillarbox + crisp center video
            # + optional Picture-in-Picture submitted evidence image + lower-third PNG overlay
            use_pip = (
                seg.layout_mode == "pip_media"
                and seg.media_insert_path is not None
                and seg.media_insert_path.exists()
                and seg.media_insert_type == "image"
            )

            inputs = ["-i", str(seg.recording_path), "-i", str(overlay_png)]
            pip_idx = None
            if use_pip:
                inputs += ["-loop", "1", "-i", str(seg.media_insert_path)]
                pip_idx = 2

            audio_input_idx = len(inputs) // 2
            if not has_audio:
                inputs += ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"]

            v_chain = (
                f"[0:v]scale=160:90:force_original_aspect_ratio=increase,"
                f"crop=160:90,boxblur=4:2,scale={width}:{height}[bg];"
                f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease[fg];"
                f"[bg][fg]overlay=(W-w)/2:(H-h)/2,fps={plan.fps}[framed];"
            )

            if use_pip and pip_idx is not None:
                pip_w = max(160, (int(width * 0.28) // 16) * 16)
                pip_h = (pip_w * 9) // 16
                v_chain += (
                    f"[{pip_idx}:v]scale={pip_w}:{pip_h}:force_original_aspect_ratio=decrease,"
                    f"pad=max(iw\\,{pip_w}):max(ih\\,{pip_h}):(ow-iw)/2:(oh-ih)/2:color=#0D1B2A[pip];"
                    f"[framed][pip]overlay=W-w-{int(width*0.04)}:{int(height*0.13)}[withpip];"
                    f"[withpip][1:v]overlay=0:0,format=yuv420p[v]"
                )
            else:
                v_chain += f"[framed][1:v]overlay=0:0,format=yuv420p[v]"

            if has_audio:
                a_chain = ";[0:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[a]"
            else:
                a_chain = f";[{audio_input_idx}:a]aformat=channel_layouts=stereo:sample_rates=48000[a]"

            cmd = [
                ffmpeg, "-y", *inputs,
                "-filter_complex", v_chain + a_chain,
                "-map", "[v]", "-map", "[a]",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                "-c:a", "aac", "-b:a", "128k",
                "-shortest",
                str(seg_out),
            ]
            _run_cmd(cmd)
            normalized_clips.append(seg_out)

        if not normalized_clips:
            raise RuntimeError("No segments available to assemble programme")

        report(85, "Concatenating normalized broadcast segments")
        concat_list = tmp / "concat.txt"
        concat_lines = [f"file '{c.as_posix()}'" for c in normalized_clips]
        concat_list.write_text("\n".join(concat_lines), encoding="utf-8")

        output_mp4_path.parent.mkdir(parents=True, exist_ok=True)
        _run_cmd([
            ffmpeg, "-y",
            "-f", "concat", "-safe", "0", "-i", str(concat_list),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart",
            str(output_mp4_path),
        ])

        report(94, "Extracting broadcast thumbnail and verifying output")
        _run_cmd([
            ffmpeg, "-y",
            "-ss", "00:00:02",
            "-i", str(output_mp4_path),
            "-vframes", "1",
            "-q:v", "2",
            str(thumbnail_path),
        ])

        # Probe final duration from ffmpeg stderr
        probe_proc = subprocess.run(
            [ffmpeg, "-i", str(output_mp4_path)],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            check=False,
        )
        duration_sec = 0.0
        for line in probe_proc.stderr.splitlines():
            if "Duration:" in line:
                raw_dur = line.split("Duration:")[1].split(",")[0].strip()
                parts = raw_dur.split(":")
                if len(parts) == 3:
                    duration_sec = float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2])
                break

        report(100, "Broadcast assembly completed")
        return {
            "duration_sec": round(duration_sec, 2),
            "resolution": f"{width}x{height}",
        }
