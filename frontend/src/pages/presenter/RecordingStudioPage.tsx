import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Mic,
  Play,
  Pause,
  Square,
  RotateCcw,
  Upload,
  Lock,
  CheckCircle2,
  AlertTriangle,
  FileVideo,
} from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { PresenterAssignment } from "../../types";
import { useToast } from "../../hooks/useToast";

function pickSupportedMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

export const RecordingStudioPage: React.FC = () => {
  const { assignmentId = "" } = useParams();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const { data: assignment, isLoading } = useQuery({
    queryKey: ["assignment", assignmentId],
    queryFn: async () => (await api.get<PresenterAssignment>(`/api/presenters/assignments/${assignmentId}`)).data,
  });

  // Studio Tab: camera | upload
  const [mode, setMode] = useState<"camera" | "upload">("camera");

  // Teleprompter state
  const [fontSize, setFontSize] = useState(30);
  const [scrollSpeed, setScrollSpeed] = useState(32);
  const [prompterRunning, setPrompterRunning] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const prompterRef = useRef<HTMLDivElement | null>(null);

  // Camera & MediaRecorder state
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [permissionState, setPermissionState] = useState<"idle" | "granted" | "denied">("idle");
  const [permissionError, setPermissionError] = useState("");
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [selectedAudioId, setSelectedAudioId] = useState("");
  const [detectedResolution, setDetectedResolution] = useState("Not initialized");
  const [supportedMime] = useState(() => pickSupportedMimeType());

  const [countdown, setCountdown] = useState<number | null>(null);
  const [recState, setRecState] = useState<"idle" | "recording" | "paused" | "recorded">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string>("");

  // Upload state (both camera blob and prerecorded file)
  const [prerecordedFile, setPrerecordedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  const scriptSentences = useMemo(() => {
    const raw = assignment?.script_text || "";
    return raw
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [assignment?.script_text]);

  // Auto-scroll teleprompter when active
  useEffect(() => {
    if (!prompterRunning) return;
    const interval = setInterval(() => {
      if (prompterRef.current) {
        prompterRef.current.scrollTop += scrollSpeed / 20;
      }
    }, 50);
    return () => clearInterval(interval);
  }, [prompterRunning, scrollSpeed]);

  // Recording elapsed timer
  useEffect(() => {
    if (recState !== "recording") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recState]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const initCameraAndMic = async (camId?: string, micId?: string) => {
    setPermissionError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionState("denied");
      setPermissionError("Browser MediaDevices API is unavailable. Use HTTPS/localhost or upload a prerecorded video.");
      return;
    }

    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());

      const constraints: MediaStreamConstraints = {
        video: {
          deviceId: camId ? { exact: camId } : undefined,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          aspectRatio: { ideal: 16 / 9 },
        },
        audio: {
          deviceId: micId ? { exact: micId } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      setPermissionState("granted");

      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
      }

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        const s = vTrack.getSettings();
        setDetectedResolution(`${s.width || "?"}×${s.height || "?"} @ ${Math.round(s.frameRate || 30)}fps`);
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === "videoinput");
      const mics = devices.filter((d) => d.kind === "audioinput");
      setVideoDevices(cams);
      setAudioDevices(mics);
      if (!camId && cams[0]) setSelectedVideoId(cams[0].deviceId);
      if (!micId && mics[0]) setSelectedAudioId(mics[0].deviceId);
    } catch (err) {
      setPermissionState("denied");
      setPermissionError(
        err instanceof Error
          ? `${err.name}: ${err.message}. Check camera/mic permissions or switch to Prerecorded Upload.`
          : "Camera/microphone permission denied."
      );
    }
  };

  const beginRecordingNow = async () => {
    if (!streamRef.current) {
      await initCameraAndMic(selectedVideoId, selectedAudioId);
    }
    if (!streamRef.current) return;

    await api.post(`/api/presenters/assignments/${assignmentId}/start`).catch(() => {});

    chunksRef.current = [];
    setRecordedBlob(null);
    setRecordedPreviewUrl("");
    setElapsedSec(0);

    const options: MediaRecorderOptions = supportedMime ? { mimeType: supportedMime } : {};
    const recorder = new MediaRecorder(streamRef.current, options);
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const mime = recorder.mimeType || "video/webm";
      const blob = new Blob(chunksRef.current, { type: mime });
      setRecordedBlob(blob);
      setRecordedPreviewUrl(URL.createObjectURL(blob));
      setRecState("recorded");
      setPrompterRunning(false);
    };

    recorderRef.current = recorder;
    recorder.start(500);
    setRecState("recording");
    setPrompterRunning(true);
  };

  const handleStartWithCountdown = () => {
    if (assignment?.is_locked) return;
    setCountdown(3);
    let current = 3;
    const timer = setInterval(() => {
      current -= 1;
      if (current <= 0) {
        clearInterval(timer);
        setCountdown(null);
        beginRecordingNow();
      } else {
        setCountdown(current);
      }
    }, 1000);
  };

  const handlePauseResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === "recording") {
      rec.pause();
      setRecState("paused");
      setPrompterRunning(false);
    } else if (rec.state === "paused") {
      rec.resume();
      setRecState("recording");
      setPrompterRunning(true);
    }
  };

  const handleStopRecording = () => {
    recorderRef.current?.stop();
  };

  const handleRetake = () => {
    setRecordedBlob(null);
    setRecordedPreviewUrl("");
    setRecState("idle");
    setElapsedSec(0);
    if (prompterRef.current) prompterRef.current.scrollTop = 0;
  };

  const uploadRecordingFile = async (fileOrBlob: File | Blob, sourceMode: "browser_camera" | "prerecorded_upload") => {
    setUploading(true);
    setUploadProgress(0);
    try {
      const formData = new FormData();
      const filename =
        fileOrBlob instanceof File
          ? fileOrBlob.name
          : `fnn_studio_take_${Date.now()}.${fileOrBlob.type.includes("mp4") ? "mp4" : "webm"}`;
      formData.append("file", fileOrBlob, filename);
      formData.append("source_mode", sourceMode);
      if (elapsedSec > 0) formData.append("duration_sec", String(elapsedSec));

      await api.post(`/api/presenters/assignments/${assignmentId}/recordings`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        },
      });

      pushToast({
        type: "success",
        title: "Recording submitted to Newsroom",
        message: "Editors have been notified to review your take.",
      });
      setRecordedBlob(null);
      setRecordedPreviewUrl("");
      setPrerecordedFile(null);
      setRecState("idle");
      qc.invalidateQueries({ queryKey: ["assignment", assignmentId] });
    } catch (err) {
      pushToast({ type: "error", title: "Upload failed", message: extractApiError(err) });
    } finally {
      setUploading(false);
    }
  };

  if (isLoading || !assignment) {
    return <div className="p-8 text-sm text-[#E8EDF3]/70">Loading Studio A assignment...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Studio Assignment Header */}
      <div className="bg-[#0A101D] border border-[#24324A] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tech">
            <span className="bg-[#D71920] text-white px-2 py-0.5 font-black uppercase">{assignment.role_name}</span>
            <span className="text-[#F4C542] uppercase">{assignment.segment_title}</span>
            <span className="text-[#E8EDF3]/60">• Expected ~{assignment.expected_duration_sec}s</span>
            <span className="text-[#E8EDF3]/60">• Status: {assignment.status.replace(/_/g, " ").toUpperCase()}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">{assignment.programme_title}</h1>
          {assignment.recording_instructions && (
            <p className="text-xs text-[#E8EDF3]/80">
              <strong className="text-[#F4C542]">Director Note:</strong> {assignment.recording_instructions}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMode("camera")}
            className={`px-4 py-2 text-xs font-bold uppercase border ${
              mode === "camera" ? "bg-[#D71920] border-[#D71920] text-white" : "border-[#24324A] text-[#E8EDF3]/80"
            }`}
          >
            <Camera className="w-3.5 h-3.5 inline mr-1.5" /> Browser Camera
          </button>
          <button
            onClick={() => setMode("upload")}
            className={`px-4 py-2 text-xs font-bold uppercase border ${
              mode === "upload" ? "bg-[#D71920] border-[#D71920] text-white" : "border-[#24324A] text-[#E8EDF3]/80"
            }`}
          >
            <FileVideo className="w-3.5 h-3.5 inline mr-1.5" /> Prerecorded Upload
          </button>
        </div>
      </div>

      {assignment.is_locked && (
        <div className="bg-emerald-950/50 border border-emerald-600 p-4 flex items-center gap-3 text-sm text-emerald-200">
          <Lock className="w-5 h-5 shrink-0" />
          <span>
            This assignment has an <strong>approved recording</strong> and is locked against accidental replacement. An editor must reopen it before a new take can be uploaded.
          </span>
        </div>
      )}

      {/* Main Studio Workspace: Camera/Upload + Teleprompter */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Camera / Video Recorder or Prerecorded Upload */}
        <div className="xl:col-span-7 bg-[#0A101D] border border-[#24324A] p-5 space-y-4">
          {mode === "camera" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-mono-tech text-[#E8EDF3]/80">
                  16:9 Studio Feed • Detected: <span className="text-[#F4C542]">{detectedResolution}</span>
                  {supportedMime && <span className="ml-2 text-[#E8EDF3]/50">({supportedMime})</span>}
                </div>
                {permissionState !== "granted" && (
                  <button
                    onClick={() => initCameraAndMic()}
                    disabled={assignment.is_locked}
                    className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/60 text-[#F4C542] font-bold uppercase px-3 py-1.5"
                  >
                    Enable Camera & Mic
                  </button>
                )}
              </div>

              {permissionError && (
                <div className="bg-[#D71920]/15 border border-[#D71920] p-3 text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{permissionError}</span>
                </div>
              )}

              {/* Device selectors */}
              {permissionState === "granted" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[#E8EDF3]/60 mb-1">
                      <Camera className="w-3 h-3 inline mr-1" /> Camera
                    </label>
                    <select
                      value={selectedVideoId}
                      onChange={(e) => {
                        setSelectedVideoId(e.target.value);
                        initCameraAndMic(e.target.value, selectedAudioId);
                      }}
                      className="w-full bg-[#05080F] border border-[#24324A] px-2.5 py-1.5 text-white"
                    >
                      {videoDevices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8EDF3]/60 mb-1">
                      <Mic className="w-3 h-3 inline mr-1" /> Microphone
                    </label>
                    <select
                      value={selectedAudioId}
                      onChange={(e) => {
                        setSelectedAudioId(e.target.value);
                        initCameraAndMic(selectedVideoId, e.target.value);
                      }}
                      className="w-full bg-[#05080F] border border-[#24324A] px-2.5 py-1.5 text-white"
                    >
                      {audioDevices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Microphone ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* 16:9 Viewport */}
              <div className="relative aspect-video bg-black border border-[#24324A] overflow-hidden">
                {recState === "recorded" && recordedPreviewUrl ? (
                  <video controls src={recordedPreviewUrl} className="w-full h-full object-contain bg-black" />
                ) : (
                  <video ref={liveVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                )}

                {/* 16:9 Broadcast Framing Guide */}
                {recState !== "recorded" && (
                  <div className="pointer-events-none absolute inset-4 border border-dashed border-white/25">
                    <div className="absolute top-2 left-2 bg-black/70 text-[10px] font-mono-tech px-2 py-0.5 text-[#F4C542]">
                      16:9 HORIZONTAL SAFE FRAME
                    </div>
                  </div>
                )}

                {recState === "recording" && (
                  <div className="absolute top-3 right-3 bg-[#D71920] text-white text-xs font-mono-tech font-bold px-2.5 py-1 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-white fnn-live-dot" /> REC {elapsedSec}s
                  </div>
                )}

                {countdown !== null && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                    <span className="text-7xl font-black font-mono-tech text-[#F4C542]">{countdown}</span>
                  </div>
                )}
              </div>

              {/* Recorder Transport Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {recState === "idle" && (
                    <button
                      onClick={handleStartWithCountdown}
                      disabled={assignment.is_locked || countdown !== null}
                      className="bg-[#D71920] hover:bg-[#b5141a] disabled:opacity-40 text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
                    >
                      <Camera className="w-4 h-4" /> Start Recording (3s Countdown)
                    </button>
                  )}

                  {(recState === "recording" || recState === "paused") && (
                    <>
                      <button
                        onClick={handlePauseResume}
                        className="bg-[#13263B] border border-[#24324A] text-white text-xs font-bold uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                      >
                        {recState === "recording" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        {recState === "recording" ? "Pause" : "Resume"}
                      </button>
                      <button
                        onClick={handleStopRecording}
                        className="bg-[#D71920] text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <Square className="w-4 h-4 fill-white" /> Stop Recording
                      </button>
                    </>
                  )}

                  {recState === "recorded" && recordedBlob && (
                    <>
                      <button
                        onClick={handleRetake}
                        className="border border-white/20 text-white text-xs font-bold uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-4 h-4" /> Retake
                      </button>
                      <button
                        onClick={() => uploadRecordingFile(recordedBlob, "browser_camera")}
                        disabled={uploading}
                        className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" /> {uploading ? `Uploading ${uploadProgress}%` : "Submit Recording"}
                      </button>
                    </>
                  )}
                </div>

                {uploading && (
                  <div className="w-full h-2 bg-[#05080F] mt-2">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4 py-4">
              <h3 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">
                Upload Prerecorded Presenter Video
              </h3>
              <p className="text-xs text-[#E8EDF3]/75">
                Record on your phone or DSLR in horizontal 16:9 framing, then upload MP4, MOV, or WebM (up to 250 MB).
              </p>
              <input
                type="file"
                disabled={assignment.is_locked}
                accept=".mp4,.mov,.webm"
                onChange={(e) => setPrerecordedFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-[#E8EDF3] file:mr-4 file:py-2 file:px-4 file:border-0 file:bg-[#13263B] file:text-white file:font-bold"
              />
              {prerecordedFile && (
                <div className="bg-[#05080F] border border-[#24324A] p-3 text-xs space-y-2">
                  <div>Selected: <strong>{prerecordedFile.name}</strong> ({(prerecordedFile.size / (1024 * 1024)).toFixed(2)} MB)</div>
                  <button
                    onClick={() => uploadRecordingFile(prerecordedFile, "prerecorded_upload")}
                    disabled={uploading || assignment.is_locked}
                    className="bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" /> {uploading ? `Uploading ${uploadProgress}%` : "Upload Prerecorded Take"}
                  </button>
                  {uploading && (
                    <div className="w-full h-2 bg-[#13263B]">
                      <div className="h-full bg-emerald-500" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Teleprompter */}
        <div className="xl:col-span-5 bg-[#0A101D] border border-[#24324A] p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24324A] pb-3 mb-3">
            <span className="text-xs font-black uppercase tracking-widest text-[#F4C542]">Studio Teleprompter</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPrompterRunning((r) => !r)}
                className="bg-[#13263B] border border-[#24324A] px-3 py-1 text-xs font-bold uppercase inline-flex items-center gap-1"
              >
                {prompterRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {prompterRunning ? "Pause" : "Start"}
              </button>
              <button
                onClick={() => {
                  setPrompterRunning(false);
                  setActiveLineIdx(0);
                  if (prompterRef.current) prompterRef.current.scrollTop = 0;
                }}
                className="border border-[#24324A] px-2.5 py-1 text-xs uppercase"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#E8EDF3]/70">Font Size: {fontSize}px</span>
              <input
                type="range"
                min={20}
                max={48}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#E8EDF3]/70">Scroll Speed: {scrollSpeed}</span>
              <input
                type="range"
                min={10}
                max={100}
                value={scrollSpeed}
                onChange={(e) => setScrollSpeed(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          <div
            ref={prompterRef}
            className="flex-1 min-h-[340px] max-h-[480px] overflow-y-auto bg-black border border-[#24324A] p-6 space-y-5 leading-snug"
            style={{ fontSize: `${fontSize}px` }}
          >
            {scriptSentences.map((line, idx) => (
              <p
                key={idx}
                onClick={() => setActiveLineIdx(idx)}
                className={`cursor-pointer transition ${
                  idx === activeLineIdx
                    ? "text-[#F4C542] font-bold border-l-4 border-[#D71920] pl-3"
                    : "text-white/80 hover:text-white"
                }`}
              >
                {line}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Previous Takes & Editor Reviews */}
      <div className="bg-[#0A101D] border border-[#24324A] p-5 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-white">
          Submitted Takes ({assignment.recordings.length})
        </h2>
        {assignment.recordings.length === 0 ? (
          <p className="text-xs text-[#E8EDF3]/60">No takes uploaded yet for this assignment.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assignment.recordings.map((rec) => (
              <div key={rec.id} className="bg-[#05080F] border border-[#24324A] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tech font-bold text-[#F4C542]">
                    TAKE v{rec.version_number} • {rec.source_mode.replace(/_/g, " ").toUpperCase()}
                  </span>
                  <span
                    className={`px-2 py-0.5 font-bold uppercase ${
                      rec.status === "approved"
                        ? "bg-emerald-950 text-emerald-300"
                        : rec.status === "revision_requested"
                        ? "bg-[#D71920] text-white"
                        : "bg-[#13263B] text-white"
                    }`}
                  >
                    {rec.status === "approved" && <CheckCircle2 className="w-3 h-3 inline mr-1" />}
                    {rec.status.replace(/_/g, " ")}
                  </span>
                </div>
                <video controls src={resolveMediaUrl(rec.signed_url)} className="w-full aspect-video bg-black" />
                {rec.reviews.length > 0 && (
                  <div className="text-xs bg-[#0A101D] border-l-2 border-[#F4C542] p-2.5 space-y-1">
                    {rec.reviews.map((rev) => (
                      <div key={rev.id}>
                        <strong className="uppercase text-[#F4C542]">{rev.decision.replace(/_/g, " ")}:</strong>{" "}
                        {rev.notes || "No additional notes."}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
