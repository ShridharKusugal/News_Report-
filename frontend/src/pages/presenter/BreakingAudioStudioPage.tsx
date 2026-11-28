import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Pause, Play, Square, RotateCcw, Upload, FileAudio, AlertTriangle, CheckCircle2 } from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { NewsStory } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

interface BreakingDetail extends Omit<NewsStory, "breaking_package"> {
  breaking_package?: {
    id: string;
    preferred_language: string;
    urgency_level: string;
    production_status: string;
    female_anchor_script: string;
    short_intro: string;
    closing_announcement: string;
    anchor_name: string;
    story_audio_url?: string | null;
    story_audio_status: string;
    story_audio_notes?: string | null;
    has_genuine_human_audio?: boolean;
  } | null;
}

export const BreakingAudioStudioPage: React.FC = () => {
  const { storyId = "" } = useParams();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const { data: story, isLoading } = useQuery({
    queryKey: ["breaking-story-detail", storyId],
    queryFn: async () => (await api.get<BreakingDetail>(`/api/breaking-news/stories/${storyId}`)).data,
  });

  const [mode, setMode] = useState<"mic" | "upload">("mic");
  const [anchorName, setAnchorName] = useState(user?.presenter_profile?.display_name || user?.full_name || "Ananya Rao");
  const [fontSize, setFontSize] = useState(28);
  const [prompterRunning, setPrompterRunning] = useState(false);
  const prompterRef = useRef<HTMLDivElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState("");
  const [recState, setRecState] = useState<"idle" | "recording" | "paused" | "recorded">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!prompterRunning) return;
    const t = setInterval(() => {
      if (prompterRef.current) prompterRef.current.scrollTop += 1.5;
    }, 50);
    return () => clearInterval(t);
  }, [prompterRunning]);

  useEffect(() => {
    if (recState !== "recording") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recState]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const initMic = async () => {
    setMicError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      setMicReady(true);
      return stream;
    } catch (err) {
      setMicError(err instanceof Error ? `${err.name}: ${err.message}` : "Microphone permission denied.");
      return null;
    }
  };

  const startRecording = async () => {
    const stream = streamRef.current || (await initMic());
    if (!stream) return;

    chunksRef.current = [];
    setAudioBlob(null);
    setAudioPreviewUrl("");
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
      setAudioBlob(blob);
      setAudioPreviewUrl(URL.createObjectURL(blob));
      setRecState("recorded");
      setPrompterRunning(false);
    };
    recorderRef.current = rec;
    rec.start(400);
    setRecState("recording");
    setPrompterRunning(true);
  };

  const togglePause = () => {
    const r = recorderRef.current;
    if (!r) return;
    if (r.state === "recording") {
      r.pause();
      setRecState("paused");
      setPrompterRunning(false);
    } else if (r.state === "paused") {
      r.resume();
      setRecState("recording");
      setPrompterRunning(true);
    }
  };

  const submitAudio = async (fileOrBlob: File | Blob) => {
    setUploading(true);
    try {
      const fd = new FormData();
      const fname = fileOrBlob instanceof File ? fileOrBlob.name : `female_anchor_${story?.case_code || "story"}.webm`;
      fd.append("file", fileOrBlob, fname);
      fd.append("anchor_name", anchorName);
      await api.post(`/api/breaking-news/stories/${storyId}/audio`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      pushToast({
        type: "success",
        title: "Human Female Anchor Audio Saved",
        message: "Editor notified to review audio and assemble the 6-scene video.",
      });
      setAudioBlob(null);
      setAudioPreviewUrl("");
      setUploadFile(null);
      setRecState("idle");
      qc.invalidateQueries({ queryKey: ["breaking-story-detail", storyId] });
    } catch (err) {
      pushToast({ type: "error", title: "Upload failed", message: extractApiError(err) });
    } finally {
      setUploading(false);
    }
  };

  if (isLoading || !story) {
    return <div className="p-8 text-sm text-[#E8EDF3]/70">Loading Female Anchor Audio Studio...</div>;
  }

  const pkg = story.breaking_package;

  return (
    <div className="space-y-6">
      <div className="bg-[#0A101D] border border-[#24324A] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono-tech text-[#F4C542]">
            {story.case_code} • LANGUAGE: {pkg?.preferred_language?.toUpperCase()} • STATUS: {pkg?.production_status}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white mt-1">
            {story.latest_script?.headline || story.title}
          </h1>
          {pkg?.story_audio_notes && (
            <p className="text-xs text-[#D71920] mt-1">Editor Note: {pkg.story_audio_notes}</p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setMode("mic")}
            className={`px-4 py-2 text-xs font-bold uppercase border ${mode === "mic" ? "bg-[#D71920] border-[#D71920]" : "border-[#24324A]"}`}
          >
            <Mic className="w-3.5 h-3.5 inline mr-1" /> Microphone Booth
          </button>
          <button
            onClick={() => setMode("upload")}
            className={`px-4 py-2 text-xs font-bold uppercase border ${mode === "upload" ? "bg-[#D71920] border-[#D71920]" : "border-[#24324A]"}`}
          >
            <FileAudio className="w-3.5 h-3.5 inline mr-1" /> Upload Audio File
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Genuine Human Voice Recorder / Uploader */}
        <div className="xl:col-span-5 bg-[#0A101D] border border-[#24324A] p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Female Anchor Name</label>
            <input
              value={anchorName}
              onChange={(e) => setAnchorName(e.target.value)}
              className="w-full bg-[#05080F] border border-[#24324A] px-3 py-2 text-sm text-white"
            />
          </div>

          {mode === "mic" ? (
            <div className="space-y-4">
              {micError && (
                <div className="bg-[#D71920]/15 border border-[#D71920] p-3 text-xs text-red-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {micError}
                </div>
              )}

              <div className="bg-[#05080F] border border-[#24324A] p-6 text-center space-y-3">
                <div className="text-4xl font-black font-mono-tech text-[#F4C542]">
                  {String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:{String(elapsedSec % 60).padStart(2, "0")}
                </div>
                <div className="text-xs uppercase tracking-wider text-[#E8EDF3]/70">
                  {recState === "recording"
                    ? "RECORDING GENUINE HUMAN VOICE..."
                    : recState === "paused"
                    ? "PAUSED"
                    : recState === "recorded"
                    ? "PREVIEW READY"
                    : micReady
                    ? "MICROPHONE READY"
                    : "CLICK START TO ENABLE MICROPHONE"}
                </div>

                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {recState === "idle" && (
                    <button
                      onClick={startRecording}
                      className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
                    >
                      <Mic className="w-4 h-4" /> Start Recording
                    </button>
                  )}
                  {(recState === "recording" || recState === "paused") && (
                    <>
                      <button onClick={togglePause} className="bg-[#13263B] border border-[#24324A] px-4 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5">
                        {recState === "recording" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        {recState === "recording" ? "Pause" : "Resume"}
                      </button>
                      <button onClick={() => recorderRef.current?.stop()} className="bg-[#D71920] px-4 py-2 text-xs font-black uppercase inline-flex items-center gap-1.5">
                        <Square className="w-4 h-4 fill-white" /> Stop
                      </button>
                    </>
                  )}
                  {recState === "recorded" && audioBlob && (
                    <>
                      <button
                        onClick={() => {
                          setAudioBlob(null);
                          setAudioPreviewUrl("");
                          setRecState("idle");
                        }}
                        className="border border-white/20 px-4 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-4 h-4" /> Retake
                      </button>
                      <button
                        onClick={() => submitAudio(audioBlob)}
                        disabled={uploading}
                        className="bg-emerald-700 hover:bg-emerald-600 text-white px-5 py-2 text-xs font-black uppercase inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" /> {uploading ? "Saving..." : "Save & Submit Audio"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {audioPreviewUrl && (
                <div className="bg-[#05080F] border border-[#24324A] p-3">
                  <div className="text-xs font-bold text-[#F4C542] mb-2">Playback Preview</div>
                  <audio controls src={audioPreviewUrl} className="w-full" />
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#05080F] border border-[#24324A] p-5 space-y-3 text-xs">
              <p className="text-[#E8EDF3]/80">Upload a genuine human female anchor recording (WAV, MP3, WebM, OGG, M4A, AAC).</p>
              <input
                type="file"
                accept=".wav,.mp3,.webm,.ogg,.m4a,.aac"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="block w-full text-xs file:mr-4 file:py-2 file:px-4 file:border-0 file:bg-[#13263B] file:text-white file:font-bold"
              />
              {uploadFile && (
                <button
                  onClick={() => submitAudio(uploadFile)}
                  disabled={uploading}
                  className="bg-emerald-700 text-white font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" /> {uploading ? "Uploading..." : "Upload Audio Recording"}
                </button>
              )}
            </div>
          )}

          {pkg?.story_audio_url && (
            <div className="bg-[#05080F] border border-emerald-700/60 p-4 space-y-2">
              <div className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Current Saved Recording ({pkg.story_audio_status.toUpperCase()})
              </div>
              <audio controls src={resolveMediaUrl(pkg.story_audio_url)} className="w-full" />
            </div>
          )}
        </div>

        {/* Right: Female Anchor Script Teleprompter */}
        <div className="xl:col-span-7 bg-[#0A101D] border border-[#24324A] p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24324A] pb-3 mb-3">
            <span className="text-xs font-black uppercase tracking-widest text-[#F4C542]">
              Female Anchor Script Teleprompter
            </span>
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2">
                Size: {fontSize}px
                <input type="range" min={20} max={44} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} />
              </label>
              <button
                onClick={() => setPrompterRunning((r) => !r)}
                className="bg-[#13263B] border border-[#24324A] px-3 py-1 font-bold uppercase"
              >
                {prompterRunning ? "Pause" : "Scroll"}
              </button>
            </div>
          </div>

          <div
            ref={prompterRef}
            className="flex-1 min-h-[340px] max-h-[460px] overflow-y-auto bg-black border border-[#24324A] p-6 space-y-5 leading-relaxed"
            style={{ fontSize: `${fontSize}px` }}
          >
            <p className="text-[#F4C542] font-bold">{pkg?.female_anchor_script}</p>
            <p className="text-white/85 border-t border-white/15 pt-4">{pkg?.closing_announcement}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
