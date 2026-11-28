import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  Pause,
  Play,
  Square,
  RotateCcw,
  Upload,
  FileAudio,
  AlertTriangle,
  CheckCircle2,
  Scissors,
  Trash2,
  Volume2,
  Save,
} from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { BreakingVoiceSegment } from "../../types";
import { useToast } from "../../hooks/useToast";

const ALLOWED_AUDIO_EXTS = [".mp3", ".wav", ".m4a", ".aac", ".webm", ".ogg"];
const VOICE_ROLES = [
  "Main Female Anchor",
  "Co-Anchor",
  "Field Reporter",
  "News Presenter",
  "Panel Discussion Moderator",
  "Guest Presenter",
  "Final Voice-over Artist",
];

interface Props {
  storyId: string;
  segments: BreakingVoiceSegment[];
  activeSegmentKey: string;
  onSelectSegment: (key: string) => void;
  onUpdated: () => void;
}

export const HumanVoiceStudioPanel: React.FC<Props> = ({
  storyId,
  segments,
  activeSegmentKey,
  onSelectSegment,
  onUpdated,
}) => {
  const { pushToast } = useToast();
  const seg = segments.find((s) => s.segment_key === activeSegmentKey) || segments[0];

  // Role & script state synced to selected segment
  const [voiceRole, setVoiceRole] = useState(seg?.voice_role || "Main Female Anchor");
  const [presenterName, setPresenterName] = useState(seg?.presenter_name || "Ananya Rao");
  const [scriptLang, setScriptLang] = useState<"kn-en" | "kn" | "en" | "hi">(
    (seg?.active_language as "kn-en" | "kn" | "en" | "hi") || "kn-en"
  );
  const [scriptKn, setScriptKn] = useState(seg?.script_kn || "");
  const [scriptEn, setScriptEn] = useState(seg?.script_en || "");
  const [scriptHi, setScriptHi] = useState(seg?.script_hi || "");
  const [scriptMixed, setScriptMixed] = useState(seg?.script_mixed || "");

  // Trim & preview controls
  const [trimStart, setTrimStart] = useState(seg?.trim_start_sec || 0);
  const [trimEnd, setTrimEnd] = useState(seg?.trim_end_sec ?? seg?.raw_duration_sec ?? 0);
  const [previewVol, setPreviewVol] = useState(seg?.volume_gain || 1.0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewPos, setPreviewPos] = useState(0);
  const [previewDur, setPreviewDur] = useState(seg?.raw_duration_sec || 0);

  // Mic & MediaRecorder state
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [micPermission, setMicPermission] = useState<"unknown" | "granted" | "denied">("unknown");
  const [micError, setMicError] = useState("");
  const [recState, setRecState] = useState<"idle" | "recording" | "paused" | "recorded">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState("");

  // Upload state
  const [dragActive, setDragActive] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [saving, setSaving] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const levelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const animRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!seg) return;
    setVoiceRole(seg.voice_role);
    setPresenterName(seg.presenter_name);
    setScriptLang((seg.active_language as "kn-en" | "kn" | "en" | "hi") || "kn-en");
    setScriptKn(seg.script_kn);
    setScriptEn(seg.script_en);
    setScriptHi(seg.script_hi);
    setScriptMixed(seg.script_mixed);
    setTrimStart(seg.trim_start_sec || 0);
    setTrimEnd(seg.trim_end_sec ?? seg.raw_duration_sec ?? 0);
    setPreviewVol(seg.volume_gain || 1.0);
    setPreviewPlaying(false);
    setPreviewPos(0);
  }, [seg?.id, seg?.audio_filename, seg?.raw_duration_sec]);

  useEffect(() => {
    if (recState !== "recording") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recState]);

  useEffect(() => {
    return () => {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  // Draw waveform for active segment audio (saved or freshly recorded)
  const activePreviewSrc = recordedPreviewUrl || (seg?.audio_url ? resolveMediaUrl(seg.audio_url) : "");
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas || !activePreviewSrc) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(activePreviewSrc);
        const buf = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(buf);
        if (cancelled) {
          ctx.close().catch(() => {});
          return;
        }
        setPreviewDur(Number(decoded.duration.toFixed(2)));
        if (!trimEnd) setTrimEnd(Number(decoded.duration.toFixed(2)));
        const data = decoded.getChannelData(0);
        const c2d = canvas.getContext("2d");
        if (c2d) {
          const w = canvas.width;
          const h = canvas.height;
          c2d.fillStyle = "#060D1A";
          c2d.fillRect(0, 0, w, h);
          c2d.fillStyle = "#F4C542";
          const step = Math.max(1, Math.floor(data.length / w));
          for (let i = 0; i < w; i++) {
            let maxAmp = 0;
            for (let j = 0; j < step; j++) {
              const v = Math.abs(data[i * step + j] || 0);
              if (v > maxAmp) maxAmp = v;
            }
            const barH = Math.max(2, maxAmp * h * 0.9);
            c2d.fillRect(i, (h - barH) / 2, 1.5, barH);
          }
        }
        ctx.close().catch(() => {});
      } catch {
        // Ignore waveform decode errors on unsupported codec containers; <audio> preview still works
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activePreviewSrc]);

  const startMeterLoop = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const arr = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        const canvas = levelCanvasRef.current;
        if (!canvas || !stream.active) {
          ctx.close().catch(() => {});
          return;
        }
        analyser.getByteFrequencyData(arr);
        const avg = arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
        const c2d = canvas.getContext("2d");
        if (c2d) {
          c2d.fillStyle = "#060D1A";
          c2d.fillRect(0, 0, canvas.width, canvas.height);
          const pct = Math.min(1, avg / 90);
          c2d.fillStyle = pct > 0.78 ? "#D71920" : pct > 0.4 ? "#F4C542" : "#10B981";
          c2d.fillRect(0, 0, canvas.width * pct, canvas.height);
        }
        animRafRef.current = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      // Optional meter
    }
  };

  const requestMicrophone = async (): Promise<MediaStream | null> => {
    setMicError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPermission("denied");
      setMicError("Browser microphone capture (getUserMedia) is unavailable here. Use Audio Upload instead.");
      return null;
    }
    try {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      const constraints: MediaStreamConstraints = {
        audio: selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, echoCancellation: true, noiseSuppression: true }
          : { echoCancellation: true, noiseSuppression: true },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      setMicPermission("granted");
      startMeterLoop(stream);
      const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setDevices(list.filter((d) => d.kind === "audioinput"));
      return stream;
    } catch (err) {
      setMicPermission("denied");
      setMicError(
        err instanceof Error
          ? `Microphone access denied (${err.message}). Allow microphone permission or upload a real audio file below.`
          : "Microphone access denied."
      );
      return null;
    }
  };

  const startRecording = async () => {
    const stream = streamRef.current?.active ? streamRef.current : await requestMicrophone();
    if (!stream) return;

    chunksRef.current = [];
    setRecordedBlob(null);
    setRecordedPreviewUrl("");
    setElapsedSec(0);

    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
      setRecordedBlob(blob);
      setRecordedPreviewUrl(URL.createObjectURL(blob));
      setRecState("recorded");
    };
    recorderRef.current = rec;
    rec.start(350);
    setRecState("recording");
  };

  const togglePause = () => {
    const r = recorderRef.current;
    if (!r) return;
    if (r.state === "recording") {
      r.pause();
      setRecState("paused");
    } else if (r.state === "paused") {
      r.resume();
      setRecState("recording");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const saveSegmentMetadata = async () => {
    if (!seg) return;
    setSaving(true);
    try {
      await api.put(`/api/breaking-news/stories/${storyId}/segments/${seg.segment_key}`, {
        voice_role: voiceRole,
        presenter_name: presenterName,
        active_language: scriptLang,
        script_kn: scriptKn,
        script_en: scriptEn,
        script_hi: scriptHi,
        script_mixed: scriptMixed,
        trim_start_sec: trimStart,
        trim_end_sec: trimEnd > trimStart ? trimEnd : null,
        volume_gain: previewVol,
      });
      pushToast({ type: "success", title: "Segment script, role & trim saved" });
      onUpdated();
    } catch (err) {
      pushToast({ type: "error", title: "Save failed", message: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const uploadAudioToSlot = async (fileOrBlob: File | Blob, mode: "mic_recording" | "uploaded_file") => {
    if (!seg) return;
    const rawName = fileOrBlob instanceof File ? fileOrBlob.name : `${seg.segment_key}_human.webm`;
    const dot = rawName.lastIndexOf(".");
    const ext = dot >= 0 ? rawName.slice(dot).toLowerCase() : ".webm";
    if (!ALLOWED_AUDIO_EXTS.includes(ext)) {
      pushToast({ type: "error", title: "Invalid audio format", message: `Allowed: ${ALLOWED_AUDIO_EXTS.join(", ")}` });
      return;
    }

    setSaving(true);
    setUploadPct(10);
    try {
      const fd = new FormData();
      fd.append("file", fileOrBlob, rawName);
      fd.append("source_mode", mode);
      fd.append("voice_role", voiceRole);
      fd.append("presenter_name", presenterName);
      fd.append("trim_start_sec", String(trimStart || 0));
      if (trimEnd > trimStart) fd.append("trim_end_sec", String(trimEnd));

      await api.post(`/api/breaking-news/stories/${storyId}/segments/${seg.segment_key}/audio`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (ev) => {
          if (ev.total) setUploadPct(Math.round((ev.loaded / ev.total) * 100));
        },
      });
      pushToast({
        type: "success",
        title: `Human voice attached to ${seg.title}`,
        message: "Other voice slots remain untouched.",
      });
      setRecordedBlob(null);
      setRecordedPreviewUrl("");
      setRecState("idle");
      setUploadPct(0);
      onUpdated();
    } catch (err) {
      setUploadPct(0);
      pushToast({ type: "error", title: "Audio upload failed", message: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const deleteSlotAudio = async () => {
    if (!seg) return;
    try {
      await api.delete(`/api/breaking-news/stories/${storyId}/segments/${seg.segment_key}/audio`);
      pushToast({ type: "info", title: `Cleared recording for ${seg.title}` });
      setRecordedBlob(null);
      setRecordedPreviewUrl("");
      onUpdated();
    } catch (err) {
      pushToast({ type: "error", title: "Delete failed", message: extractApiError(err) });
    }
  };

  if (!seg) return null;

  const activeScriptValue =
    scriptLang === "kn" ? scriptKn : scriptLang === "en" ? scriptEn : scriptLang === "hi" ? scriptHi : scriptMixed;

  return (
    <section id="human-voice-studio-section" className="bg-[#0D1B2A] border-2 border-[#D71920] p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E324A] pb-4">
        <div>
          <div className="text-[11px] font-black uppercase tracking-widest text-[#D71920]">
            Real Human Voice Only • Zero AI Voices
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
            HUMAN VOICE RECORDING &amp; AUDIO STUDIO
          </h2>
          <p className="text-xs text-[#E8EDF3]/75 mt-1">
            Record genuine human narration for your SOCH TAK news broadcast.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold uppercase text-[#F4C542]">Active Slot:</span>
          <select
            value={seg.segment_key}
            onChange={(e) => onSelectSegment(e.target.value)}
            className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-white font-bold"
          >
            {segments.map((s) => (
              <option key={s.segment_key} value={s.segment_key}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* A. Role Assignment & Script Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#07111F] border border-[#243B55] p-4 space-y-3 text-xs">
          <div className="font-black uppercase text-[#F4C542]">A. Select Voice Role &amp; Presenter</div>
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Voice Role</label>
            <select
              value={voiceRole}
              onChange={(e) => setVoiceRole(e.target.value)}
              className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
            >
              {VOICE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Assigned Human Presenter Name</label>
            <input
              value={presenterName}
              onChange={(e) => setPresenterName(e.target.value)}
              placeholder="e.g., Ananya Rao / Kavya Shetty"
              className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
            />
          </div>
          <div className="bg-[#0D1B2A] border border-[#1E324A] p-2.5 flex items-center justify-between">
            <span>
              Assigned: <strong className="text-white">{presenterName}</strong> ({voiceRole})
            </span>
            <button
              type="button"
              onClick={saveSegmentMetadata}
              disabled={saving}
              className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/50 text-[#F4C542] px-3 py-1.5 font-bold uppercase inline-flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" /> Save Slot
            </button>
          </div>
        </div>

        {/* Script Language Sync */}
        <div className="lg:col-span-7 bg-[#07111F] border border-[#243B55] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase text-[#F4C542]">Synchronized Teleprompter Script</span>
            <div className="flex flex-wrap gap-1">
              {(["kn-en", "kn", "en", "hi"] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setScriptLang(lng)}
                  className={`px-2.5 py-1 font-bold uppercase border ${
                    scriptLang === lng
                      ? "bg-[#D71920] border-[#D71920] text-white"
                      : "border-[#243B55] text-[#E8EDF3]/75"
                  }`}
                >
                  {lng === "kn-en" ? "Mixed" : lng === "kn" ? "ಕನ್ನಡ" : lng === "hi" ? "हिंदी" : "English"}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={4}
            value={activeScriptValue}
            onChange={(e) => {
              const v = e.target.value;
              if (scriptLang === "kn") setScriptKn(v);
              else if (scriptLang === "en") setScriptEn(v);
              else if (scriptLang === "hi") setScriptHi(v);
              else setScriptMixed(v);
            }}
            className="w-full bg-[#050C17] border border-[#243B55] p-3 text-sm sm:text-base text-[#F4C542] leading-relaxed"
          />
        </div>
      </div>

      {/* B. Microphone Recording Studio + C. Audio Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-[#07111F] border border-[#243B55] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-black uppercase text-[#F4C542]">B. Microphone Recording Studio</span>
            <button
              type="button"
              onClick={requestMicrophone}
              className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-3 py-1.5 font-bold uppercase text-white"
            >
              {micPermission === "granted" ? "Mic Connected" : "Enable Microphone Permission"}
            </button>
          </div>

          {devices.length > 0 && (
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-xs text-white"
            >
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Microphone Input ${i + 1}`}
                </option>
              ))}
            </select>
          )}

          {micError && (
            <div className="bg-[#D71920]/15 border border-[#D71920] p-3 text-xs text-red-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {micError}
            </div>
          )}

          <div className="bg-[#050C17] border border-[#1E324A] p-4 space-y-3 text-center">
            <div className="text-3xl font-black font-mono-tech text-[#F4C542]">
              {String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:{String(elapsedSec % 60).padStart(2, "0")}
            </div>
            <div className="text-[11px] uppercase tracking-wider text-[#E8EDF3]/75">
              Input Level Monitor
            </div>
            <canvas ref={levelCanvasRef} width={360} height={14} className="w-full h-3.5 border border-[#1E324A]" />

            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {recState === "idle" && (
                <button
                  type="button"
                  onClick={startRecording}
                  className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                >
                  <Mic className="w-4 h-4" /> Start Recording
                </button>
              )}
              {(recState === "recording" || recState === "paused") && (
                <>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="bg-[#13263B] border border-[#243B55] px-4 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5"
                  >
                    {recState === "recording" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {recState === "recording" ? "Pause Recording" : "Resume Recording"}
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="bg-[#D71920] px-4 py-2 text-xs font-black uppercase inline-flex items-center gap-1.5"
                  >
                    <Square className="w-4 h-4 fill-white" /> Stop Recording
                  </button>
                </>
              )}
              {recState === "recorded" && recordedBlob && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRecordedBlob(null);
                      setRecordedPreviewUrl("");
                      setRecState("idle");
                    }}
                    className="border border-white/25 px-3.5 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" /> Retake Recording
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadAudioToSlot(recordedBlob, "mic_recording")}
                    disabled={saving}
                    className="bg-emerald-700 hover:bg-emerald-600 text-white px-4 py-2 text-xs font-black uppercase inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-4 h-4" /> {saving ? "Saving..." : "Save Recording to Slot"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* C. Drag & Drop Audio Upload */}
        <div className="lg:col-span-6 bg-[#07111F] border border-[#243B55] p-4 space-y-4">
          <div className="font-black uppercase text-xs text-[#F4C542]">
            C. Upload Real Human Audio (MP3, WAV, M4A, AAC, WebM, OGG)
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) uploadAudioToSlot(f, "uploaded_file");
            }}
            className={`border-2 border-dashed p-6 text-center transition ${
              dragActive ? "border-[#F4C542] bg-[#F4C542]/10" : "border-[#243B55] bg-[#050C17]"
            }`}
          >
            <FileAudio className="w-7 h-7 text-[#D71920] mx-auto mb-2" />
            <p className="text-xs font-bold text-white">Drag &amp; drop a genuine human voice file here</p>
            <p className="text-[11px] text-[#E8EDF3]/65 mt-1">
              Supported: MP3, WAV, M4A, AAC, WebM audio, OGG (up to 100 MB). Pitch is never altered.
            </p>
            <label className="mt-3 inline-block cursor-pointer bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-4 py-2 text-xs font-bold uppercase text-[#F4C542]">
              Select Audio File
              <input
                type="file"
                accept=".mp3,.wav,.m4a,.aac,.webm,.ogg"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadAudioToSlot(f, "uploaded_file");
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
            {uploadPct > 0 && (
              <div className="mt-3 h-1.5 bg-[#13263B]">
                <div className="h-full bg-[#F4C542]" style={{ width: `${uploadPct}%` }} />
              </div>
            )}
          </div>

          {seg.audio_filename ? (
            <div className="bg-[#0D1B2A] border border-emerald-700/60 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Attached: {seg.audio_filename}
                </span>
                <button
                  type="button"
                  onClick={deleteSlotAudio}
                  className="text-[#D71920] hover:underline font-bold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
              <div className="text-[#E8EDF3]/75 font-mono-tech">
                Duration: {seg.raw_duration_sec || seg.effective_duration_sec}s • Size:{" "}
                {(seg.file_size_bytes / 1024).toFixed(1)} KB • Mode: {seg.source_mode}
              </div>
            </div>
          ) : (
            <div className="bg-amber-950/30 border border-amber-700/50 p-3 text-xs text-amber-200 font-bold">
              VOICE RECORDING PENDING – Please record or upload genuine human narration.
            </div>
          )}
        </div>
      </div>

      {/* D. Audio Preview, Waveform & Trim Controls */}
      {activePreviewSrc && (
        <div className="bg-[#07111F] border border-[#243B55] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase text-[#F4C542] inline-flex items-center gap-1.5">
              <Scissors className="w-4 h-4" /> D. Waveform Preview &amp; Silence Trimming (Natural Voice Pitch Preserved)
            </span>
            <span className="font-mono-tech text-[#E8EDF3]/80">
              Pos: {previewPos.toFixed(1)}s / {(previewDur || seg.raw_duration_sec || 0).toFixed(1)}s
            </span>
          </div>

          <canvas ref={waveCanvasRef} width={900} height={64} className="w-full h-16 border border-[#1E324A]" />

          <audio
            ref={audioPreviewRef}
            src={activePreviewSrc}
            onTimeUpdate={(e) => setPreviewPos(e.currentTarget.currentTime)}
            onEnded={() => setPreviewPlaying(false)}
            className="hidden"
          />

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <button
              type="button"
              onClick={() => {
                const el = audioPreviewRef.current;
                if (!el) return;
                if (el.paused) {
                  el.currentTime = Math.max(0, trimStart);
                  el.volume = Math.min(1, previewVol);
                  el.play();
                  setPreviewPlaying(true);
                } else {
                  el.pause();
                  setPreviewPlaying(false);
                }
              }}
              className="bg-[#D71920] hover:bg-[#A80F17] text-white font-black uppercase py-2 px-4 inline-flex items-center justify-center gap-1.5"
            >
              {previewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
              {previewPlaying ? "Pause Audio" : "Playback"}
            </button>

            <label className="space-y-1">
              <span className="block font-bold uppercase text-[#E8EDF3]/75">Trim Start (s)</span>
              <input
                type="number"
                step={0.1}
                min={0}
                max={Math.max(0, (previewDur || 30) - 0.5)}
                value={trimStart}
                onChange={(e) => setTrimStart(Number(e.target.value))}
                className="w-full bg-[#0D1B2A] border border-[#243B55] px-2.5 py-1.5 text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="block font-bold uppercase text-[#E8EDF3]/75">Trim End (s)</span>
              <input
                type="number"
                step={0.1}
                min={0.5}
                max={previewDur || 120}
                value={trimEnd || previewDur || 6}
                onChange={(e) => setTrimEnd(Number(e.target.value))}
                className="w-full bg-[#0D1B2A] border border-[#243B55] px-2.5 py-1.5 text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold uppercase text-[#E8EDF3]/75 inline-flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5" /> Gain ({previewVol.toFixed(1)}x)
              </span>
              <input
                type="range"
                min={0.4}
                max={1.5}
                step={0.1}
                value={previewVol}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setPreviewVol(v);
                  if (audioPreviewRef.current) audioPreviewRef.current.volume = Math.min(1, v);
                }}
                className="w-full accent-[#F4C542]"
              />
            </label>

            <button
              type="button"
              onClick={saveSegmentMetadata}
              disabled={saving}
              className="bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase py-2 px-3 inline-flex items-center justify-center gap-1.5"
            >
              <Scissors className="w-3.5 h-3.5" /> Apply Trim
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
