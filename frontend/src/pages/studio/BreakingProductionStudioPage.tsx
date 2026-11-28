import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Play,
  Pause,
  RotateCcw,
  Maximize,
  Volume2,
  VolumeX,
  Mic,
  Upload,
  Trash2,
  Film,
  CheckCircle2,
  AlertTriangle,
  Download,
  Radio,
  Video,
  FileAudio,
  RefreshCw,
} from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { BreakingVoiceSegment, NewsStory } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { HumanVoiceStudioPanel } from "../../components/breaking/HumanVoiceStudioPanel";
import { BgmEffectsPanel } from "../../components/breaking/BgmEffectsPanel";

const TEN_PRODUCTION_STATUSES = [
  "SCRIPT_READY",
  "VOICE_RECORDING_PENDING",
  "VOICE_RECORDING_IN_PROGRESS",
  "VOICE_RECORDING_COMPLETED",
  "FOOTAGE_PENDING",
  "FOOTAGE_UPLOADED",
  "READY_FOR_ASSEMBLY",
  "VIDEO_RENDERING",
  "VIDEO_READY_FOR_REVIEW",
  "PUBLISHED",
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export const BreakingProductionStudioPage: React.FC = () => {
  const { storyId = "" } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  // If opened without storyId (/breaking-news/studio), load user's breaking stories and select the newest one
  const { data: studioList = [] } = useQuery({
    queryKey: ["breaking-studio-stories"],
    queryFn: async () => (await api.get<NewsStory[]>("/api/breaking-news/studio/stories")).data,
  });

  const activeStoryId = storyId || studioList[0]?.id || "";

  const { data: story, isLoading, refetch } = useQuery({
    queryKey: ["breaking-story-detail", activeStoryId],
    queryFn: async () => (await api.get<NewsStory>(`/api/breaking-news/stories/${activeStoryId}`)).data,
    enabled: Boolean(activeStoryId),
    refetchInterval: (query) =>
      query.state.data?.breaking_package?.production_status === "VIDEO_RENDERING" ? 2000 : false,
  });

  const pkg = story?.breaking_package;
  const segments = useMemo(() => pkg?.voice_segments || [], [pkg?.voice_segments]);
  const tracks = useMemo(() => pkg?.audio_tracks || [], [pkg?.audio_tracks]);
  const breakdown = pkg?.production_breakdown;

  // UI state
  const [selectedSegmentKey, setSelectedSegmentKey] = useState("anchor_intro");
  const [previewMode, setPreviewMode] = useState<"timeline" | "assembled">("timeline");

  // Editable broadcast graphics metadata
  const [headlineInput, setHeadlineInput] = useState("");
  const [presenterInput, setPresenterInput] = useState("");
  const [reporterInput, setReporterInput] = useState("");
  const [tickerInput, setTickerInput] = useState("");

  // Section 1 & 2 Synced Timeline Preview Player State
  const stageRef = useRef<HTMLDivElement | null>(null);
  const assembledVideoRef = useRef<HTMLVideoElement | null>(null);
  const slotAudioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const cardPreviewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [cardPlayingKey, setCardPlayingKey] = useState<string | null>(null);

  // Section 6 Render Resolution / FPS
  const [exportRes, setExportRes] = useState<"1920x1080" | "1280x720">("1920x1080");
  const [exportFps, setExportFps] = useState<30 | 25>(30);

  useEffect(() => {
    if (!story) return;
    setHeadlineInput(story.latest_script?.headline || pkg?.video_title || story.title || "");
    setPresenterInput(pkg?.presenter_name || pkg?.anchor_name || "Ananya Rao");
    setReporterInput(pkg?.reporter_name || "Kavya Shetty");
    setTickerInput(story.latest_script?.breaking_ticker || "");
  }, [story?.id, story?.latest_script?.headline, pkg?.presenter_name, pkg?.reporter_name]);

  // Build ordered timeline spans (Opening 2.8s + 5 Segments + Closing 2.8s)
  const timelineSpans = useMemo(() => {
    const spans: {
      key: string;
      label: string;
      start: number;
      end: number;
      duration: number;
      seg?: BreakingVoiceSegment;
    }[] = [{ key: "__opening__", label: "Opening", start: 0, end: 2.8, duration: 2.8 }];
    let cursor = 2.8;
    for (const s of segments) {
      const dur = s.effective_duration_sec || s.expected_duration_sec || 6;
      spans.push({
        key: s.segment_key,
        label: s.title.split("–")[-1]?.trim() || s.title,
        start: cursor,
        end: cursor + dur,
        duration: dur,
        seg: s,
      });
      cursor += dur;
    }
    spans.push({ key: "__closing__", label: "Closing", start: cursor, end: cursor + 2.8, duration: 2.8 });
    return { spans, totalDuration: Number((cursor + 2.8).toFixed(2)) };
  }, [segments]);

  const totalDuration =
    previewMode === "assembled" && pkg?.assembled_duration_sec
      ? pkg.assembled_duration_sec
      : timelineSpans.totalDuration;

  const activeSpan = useMemo(
    () =>
      timelineSpans.spans.find((sp) => currentTime >= sp.start && currentTime < sp.end) ||
      timelineSpans.spans[0],
    [timelineSpans.spans, currentTime]
  );

  // Advance Timeline clock smoothly & synchronize genuine segment human audio during Timeline Preview
  const lastAudioSpanRef = useRef<string>("");
  useEffect(() => {
    if (previewMode !== "timeline" || !isPlaying) {
      if (slotAudioPlayerRef.current && !slotAudioPlayerRef.current.paused) {
        slotAudioPlayerRef.current.pause();
      }
      return;
    }

    const tick = setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.1 * speed;
        if (next >= timelineSpans.totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return Number(next.toFixed(2));
      });
    }, 100);

    return () => clearInterval(tick);
  }, [previewMode, isPlaying, speed, timelineSpans.totalDuration]);

  useEffect(() => {
    if (previewMode !== "timeline" || !isPlaying || !activeSpan) return;
    const el = slotAudioPlayerRef.current;
    if (!el) return;

    if (lastAudioSpanRef.current !== activeSpan.key) {
      lastAudioSpanRef.current = activeSpan.key;
      const seg = activeSpan.seg;
      if (seg?.audio_url) {
        el.src = resolveMediaUrl(seg.audio_url);
        el.currentTime = Math.max(0, (seg.trim_start_sec || 0) + Math.max(0, currentTime - activeSpan.start));
        el.volume = muted ? 0 : Math.min(1, volume);
        el.playbackRate = speed;
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    }
  }, [activeSpan?.key, isPlaying, previewMode, volume, muted, speed]);

  const toggleMainPlayback = () => {
    if (previewMode === "assembled" && assembledVideoRef.current) {
      const v = assembledVideoRef.current;
      if (v.paused) {
        v.playbackRate = speed;
        v.volume = muted ? 0 : volume;
        v.play();
        setIsPlaying(true);
      } else {
        v.pause();
        setIsPlaying(false);
      }
      return;
    }
    setIsPlaying((p) => !p);
  };

  const restartPlayback = () => {
    setCurrentTime(0);
    lastAudioSpanRef.current = "";
    if (previewMode === "assembled" && assembledVideoRef.current) {
      assembledVideoRef.current.currentTime = 0;
      assembledVideoRef.current.play();
      setIsPlaying(true);
    } else {
      setIsPlaying(true);
    }
  };

  const seekTo = (sec: number) => {
    setCurrentTime(sec);
    lastAudioSpanRef.current = "";
    if (previewMode === "assembled" && assembledVideoRef.current) {
      assembledVideoRef.current.currentTime = sec;
    }
  };

  // Actions
  const saveMetaMutation = useMutation({
    mutationFn: async () =>
      api.patch(`/api/breaking-news/stories/${activeStoryId}/metadata`, {
        headline: headlineInput,
        presenter_name: presenterInput,
        reporter_name: reporterInput,
        breaking_ticker: tickerInput,
        target_resolution: exportRes,
        target_fps: exportFps,
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Broadcast graphics saved" });
      refetch();
    },
    onError: (err) => pushToast({ type: "error", title: "Save failed", message: extractApiError(err) }),
  });

  const assembleMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/breaking-news/stories/${activeStoryId}/assemble`, {
        target_resolution: exportRes,
        target_fps: exportFps,
      }),
    onSuccess: () => {
      pushToast({ type: "info", title: `Rendering ${exportRes} MP4 started on backend` });
      refetch();
    },
    onError: (err) => pushToast({ type: "error", title: "Cannot assemble video", message: extractApiError(err) }),
  });

  const publishMutation = useMutation({
    mutationFn: async () => api.post(`/api/stories/${activeStoryId}/approve-and-publish`),
    onSuccess: () => {
      pushToast({ type: "success", title: "Published live on SOCH TAK Breaking News!" });
      refetch();
      qc.invalidateQueries({ queryKey: ["public-breaking-videos"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Publish failed", message: extractApiError(err) }),
  });

  const uploadIncidentMedia = async (files: FileList | null) => {
    if (!files || !activeStoryId) return;
    for (const file of Array.from(files)) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("caption", file.name);
        await api.post(`/api/stories/${activeStoryId}/media`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } catch (err) {
        pushToast({ type: "error", title: `Upload failed: ${file.name}`, message: extractApiError(err) });
      }
    }
    pushToast({ type: "success", title: "Incident media uploaded" });
    refetch();
  };

  const quickUploadSegmentAudio = async (seg: BreakingVoiceSegment, file: File) => {
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("source_mode", "uploaded_file");
      fd.append("voice_role", seg.voice_role);
      fd.append("presenter_name", seg.presenter_name);
      await api.post(`/api/breaking-news/stories/${activeStoryId}/segments/${seg.segment_key}/audio`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      pushToast({ type: "success", title: `Uploaded audio for ${seg.title}` });
      refetch();
    } catch (err) {
      pushToast({ type: "error", title: "Upload failed", message: extractApiError(err) });
    }
  };

  const quickUploadSegmentFootage = async (seg: BreakingVoiceSegment, file: File) => {
    try {
      const fd = new FormData();
      fd.append("file", file);
      await api.post(`/api/breaking-news/stories/${activeStoryId}/segments/${seg.segment_key}/footage`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      pushToast({ type: "success", title: `Attached footage to ${seg.title}` });
      refetch();
    } catch (err) {
      pushToast({ type: "error", title: "Footage upload failed", message: extractApiError(err) });
    }
  };

  const deleteSegmentAudio = async (seg: BreakingVoiceSegment) => {
    try {
      await api.delete(`/api/breaking-news/stories/${activeStoryId}/segments/${seg.segment_key}/audio`);
      pushToast({ type: "info", title: `Deleted recording in ${seg.title}` });
      refetch();
    } catch (err) {
      pushToast({ type: "error", title: "Delete failed", message: extractApiError(err) });
    }
  };

  const previewCardAudio = (seg: BreakingVoiceSegment) => {
    if (!seg.audio_url) return;
    if (cardPlayingKey === seg.segment_key && cardPreviewAudioRef.current) {
      cardPreviewAudioRef.current.pause();
      setCardPlayingKey(null);
      return;
    }
    if (!cardPreviewAudioRef.current) cardPreviewAudioRef.current = new Audio();
    cardPreviewAudioRef.current.src = resolveMediaUrl(seg.audio_url);
    cardPreviewAudioRef.current.currentTime = Math.max(0, seg.trim_start_sec || 0);
    cardPreviewAudioRef.current.onended = () => setCardPlayingKey(null);
    cardPreviewAudioRef.current.play();
    setCardPlayingKey(seg.segment_key);
  };

  const openRecorderForSegment = (segKey: string) => {
    setSelectedSegmentKey(segKey);
    document.getElementById("human-voice-studio-section")?.scrollIntoView({ behavior: "smooth" });
  };

  if (!activeStoryId) {
    return (
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-10 text-center space-y-4">
        <Radio className="w-10 h-10 text-[#D71920] mx-auto" />
        <h1 className="text-2xl font-black text-white">No Breaking News Stories Yet</h1>
        <p className="text-sm text-[#E8EDF3]/75 max-w-lg mx-auto">
          Submit a Breaking News incident with photos/videos to launch the 6-section SOCH TAK Production Studio.
        </p>
        <Link
          to="/breaking-news/submit"
          className="inline-flex items-center gap-2 bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-6 py-3"
        >
          <Upload className="w-4 h-4" /> Submit Breaking News
        </Link>
      </div>
    );
  }

  if (isLoading || !story || !pkg) {
    return <div className="p-8 text-sm text-[#E8EDF3]/70">Loading SOCH TAK Breaking News Production Studio...</div>;
  }

  const activeSeg = activeSpan?.seg || segments.find((s) => s.segment_key === selectedSegmentKey);
  const subtitleText =
    activeSeg?.active_language === "kn"
      ? activeSeg.script_kn
      : activeSeg?.active_language === "hi"
      ? activeSeg.script_hi
      : activeSeg?.active_language === "en"
      ? activeSeg.script_en
      : activeSeg?.script_mixed || activeSeg?.script_kn || pkg.short_intro;

  const activeVisualMedia = story.media_items[0] || null;
  const activeSlotFootage = activeSeg?.footage_url
    ? { url: activeSeg.footage_url, media_type: activeSeg.footage_media_type }
    : null;

  return (
    <div className="space-y-8">
      {/* Studio Top Header Bar */}
      <div className="bg-[#081426] border-t-4 border-[#D71920] border border-[#1E324A] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tech text-[#F4C542]">
            <span className="bg-[#D71920] text-white px-2 py-0.5 font-black uppercase">SOCH TAK • STUDIO</span>
            <span>{story.case_code}</span>
            <span>• STATUS: {pkg.production_status}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white mt-1">
            {headlineInput || story.friend_display_name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {studioList.length > 1 && (
            <select
              value={activeStoryId}
              onChange={(e) => navigate(`/breaking-news/studio/${e.target.value}`)}
              className="bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
            >
              {studioList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.case_code} — {s.friend_display_name}
                </option>
              ))}
            </select>
          )}
          <Link
            to="/breaking-news/submit"
            className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-3.5 py-2 font-bold uppercase text-white"
          >
            + New Breaking Report
          </Link>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 1. VIDEO PREVIEW STUDIO                                               */}
      {/* ===================================================================== */}
      <section className="bg-[#081426] border-2 border-[#D71920] p-4 sm:p-5 space-y-4 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
            <Radio className="w-4 h-4 text-[#D71920] fnn-live-dot" /> 1. Video Preview Studio
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setPreviewMode("timeline");
                setIsPlaying(false);
              }}
              className={`px-3 py-1.5 font-bold uppercase border ${
                previewMode === "timeline"
                  ? "bg-[#D71920] border-[#D71920] text-white"
                  : "border-[#243B55] text-[#E8EDF3]/75"
              }`}
            >
              Editing Preview
            </button>
            <button
              type="button"
              disabled={!pkg.assembled_video_url}
              onClick={() => {
                setPreviewMode("assembled");
                setIsPlaying(false);
              }}
              className={`px-3 py-1.5 font-bold uppercase border disabled:opacity-40 ${
                previewMode === "assembled"
                  ? "bg-emerald-700 border-emerald-600 text-white"
                  : "border-[#243B55] text-[#E8EDF3]/75"
              }`}
            >
              Rendered MP4 {pkg.assembled_video_url ? "Ready" : "(Pending Render)"}
            </button>
          </div>
        </div>

        <audio ref={slotAudioPlayerRef} className="hidden" />

        <div ref={stageRef} className="relative aspect-video bg-[#040B16] border border-[#1E324A] overflow-hidden">
          {previewMode === "assembled" && pkg.assembled_video_url ? (
            <video
              ref={assembledVideoRef}
              src={resolveMediaUrl(pkg.assembled_video_url)}
              poster={pkg.assembled_thumbnail_url ? resolveMediaUrl(pkg.assembled_thumbnail_url) : undefined}
              playsInline
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={() => setIsPlaying(false)}
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <div className="w-full h-full flex flex-col justify-between relative">
              {/* Background Visual: Slot Presenter/Reporter Footage or Uploaded Incident Photo/Video */}
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#081426] via-[#0E1E38] to-[#050C17]">
                {activeSlotFootage ? (
                  activeSlotFootage.media_type === "video" ? (
                    <video
                      src={resolveMediaUrl(activeSlotFootage.url)}
                      controls={false}
                      autoPlay={isPlaying}
                      loop
                      muted
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img src={resolveMediaUrl(activeSlotFootage.url)} alt="Presenter footage" className="w-full h-full object-contain" />
                  )
                ) : activeVisualMedia ? (
                  activeVisualMedia.media_type === "video" ? (
                    <video
                      src={resolveMediaUrl(activeVisualMedia.signed_url)}
                      autoPlay={isPlaying}
                      loop
                      muted
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img src={resolveMediaUrl(activeVisualMedia.signed_url)} alt="Incident media" className="w-full h-full object-contain opacity-90" />
                  )
                ) : (
                  <div className="text-center p-6 border-2 border-dashed border-[#D71920]/60 bg-[#081426]/85 max-w-md space-y-1">
                    <div className="text-xs font-black uppercase text-[#D71920]">EDITING PREVIEW PLACEHOLDER</div>
                    <p className="text-xs text-[#E8EDF3]/80">
                      Upload incident photos/videos or reporter footage in Section 6 (placeholders are never placed in final exported MP4).
                    </p>
                  </div>
                )}
              </div>

              {/* Top Red BREAKING NEWS Header Overlay */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#D71920]/95 border-b-2 border-[#F4C542]">
                <div className="flex items-center gap-2.5">
                  <span className="bg-[#081426] text-white font-black text-xs px-2.5 py-1 tracking-wider">
                    SOCH TAK • ಸೋಚ್ ಟಕ್
                  </span>
                  <span className="text-xs font-black uppercase tracking-widest text-white">
                    BREAKING NEWS • ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <span className="bg-[#081426]/90 px-2 py-0.5 text-[#F4C542] uppercase">
                    {story.category_name}
                  </span>
                  <span className="bg-black/60 px-2 py-0.5 text-white">
                    {activeSpan?.label || "Main Anchor"}
                  </span>
                </div>
              </div>

              {/* Editing Voice Missing Warning Badge (Editing Preview ONLY) */}
              {activeSeg && activeSeg.recording_status !== "completed" && (
                <div className="relative z-10 mx-auto my-auto bg-black/80 border border-[#F4C542] px-4 py-2 text-center">
                  <div className="text-[11px] font-black uppercase text-[#F4C542]">
                    {activeSeg.title} — VOICE RECORDING PENDING
                  </div>
                  <div className="text-[11px] text-white/80">
                    Record or upload genuine human audio in Section 4 (placeholder hidden in export).
                  </div>
                </div>
              )}

              {/* Bottom Lower Third, Kannada/English Subtitles & Ticker */}
              <div className="relative z-10 mt-auto">
                {subtitleText && (
                  <div className="px-4 pb-2 text-center">
                    <span className="inline-block bg-black/85 text-white text-xs sm:text-sm font-semibold px-3 py-1.5 border-l-2 border-[#F4C542] max-w-3xl">
                      {subtitleText}
                    </span>
                  </div>
                )}

                <div className="mx-3 mb-2 border-l-4 border-[#D71920] shadow-lg">
                  <div className="bg-[#081426]/95 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-black text-white">{headlineInput}</span>
                    <span className="text-[#F4C542] font-bold">
                      Anchor: {presenterInput} • Reporter: {reporterInput}
                    </span>
                  </div>
                </div>

                <div className="flex items-stretch bg-[#111111]/95 border-t border-white/15 text-[11px] font-bold">
                  <span className="bg-[#D71920] text-white px-3 py-1.5 uppercase shrink-0">BREAKING NEWS</span>
                  <div className="px-3 py-1.5 text-[#F4C542] truncate">{tickerInput}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Inline Lower-Third & Broadcast Graphics Quick Editor */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs pt-1">
          <input
            value={headlineInput}
            onChange={(e) => setHeadlineInput(e.target.value)}
            placeholder="Main Breaking Headline"
            className="md:col-span-2 bg-[#0D1B2A] border border-[#243B55] px-3 py-1.5 text-white"
          />
          <input
            value={presenterInput}
            onChange={(e) => setPresenterInput(e.target.value)}
            placeholder="Anchor Name"
            className="bg-[#0D1B2A] border border-[#243B55] px-3 py-1.5 text-white"
          />
          <div className="flex gap-2">
            <input
              value={reporterInput}
              onChange={(e) => setReporterInput(e.target.value)}
              placeholder="Reporter Name"
              className="flex-1 bg-[#0D1B2A] border border-[#243B55] px-3 py-1.5 text-white"
            />
            <button
              type="button"
              onClick={() => saveMetaMutation.mutate()}
              className="bg-[#D71920] hover:bg-[#A80F17] text-white px-3 py-1.5 font-bold uppercase shrink-0"
            >
              Update GFX
            </button>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. VIDEO TIMELINE AND PLAYBACK CONTROLS                               */}
      {/* ===================================================================== */}
      <section className="bg-[#0D1B2A] border border-[#1E324A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">
            2. Video Timeline &amp; Playback Controls
          </h2>
          <div className="text-xs font-mono-tech text-white">
            Current: <strong className="text-[#F4C542]">{fmtTime(currentTime)}</strong> / Total Duration:{" "}
            <strong>{totalDuration.toFixed(1)}s</strong>
          </div>
        </div>

        {/* Clickable Multi-Segment Visual Timeline */}
        <div className="space-y-1.5">
          <div className="flex w-full h-9 bg-[#050C17] border border-[#243B55] overflow-hidden">
            {timelineSpans.spans.map((sp) => {
              const widthPct = (sp.duration / Math.max(1, timelineSpans.totalDuration)) * 100;
              const isSelected = sp.seg && sp.seg.segment_key === selectedSegmentKey;
              const hasAudio = !sp.seg || sp.seg.recording_status === "completed";
              return (
                <button
                  key={sp.key}
                  type="button"
                  onClick={() => {
                    seekTo(sp.start + 0.05);
                    if (sp.seg) setSelectedSegmentKey(sp.seg.segment_key);
                  }}
                  style={{ width: `${widthPct}%` }}
                  title={`${sp.label} (${sp.duration.toFixed(1)}s)`}
                  className={`h-full px-1.5 text-[10px] font-bold border-r border-[#081426] truncate transition text-left ${
                    isSelected
                      ? "bg-[#D71920] text-white"
                      : hasAudio
                      ? "bg-[#13263B] hover:bg-[#1A334E] text-emerald-300"
                      : "bg-[#0D1B2A] hover:bg-[#13263B] text-amber-300"
                  }`}
                >
                  {sp.label} ({sp.duration.toFixed(1)}s)
                </button>
              );
            })}
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(1, totalDuration)}
            step={0.1}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="w-full accent-[#D71920] cursor-pointer"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleMainPlayback}
              className="bg-[#D71920] hover:bg-[#A80F17] text-white font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
              {isPlaying ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={restartPlayback}
              className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-white font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Restart
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  if (assembledVideoRef.current) assembledVideoRef.current.muted = next;
                  if (slotAudioPlayerRef.current) slotAudioPlayerRef.current.muted = next;
                }}
              >
                {muted || volume === 0 ? <VolumeX className="w-4 h-4 text-[#D71920]" /> : <Volume2 className="w-4 h-4 text-[#F4C542]" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                  if (assembledVideoRef.current) assembledVideoRef.current.volume = v;
                  if (slotAudioPlayerRef.current) slotAudioPlayerRef.current.volume = v;
                }}
                className="w-20 accent-[#F4C542]"
              />
            </div>

            <select
              value={speed}
              onChange={(e) => {
                const s = Number(e.target.value);
                setSpeed(s);
                if (assembledVideoRef.current) assembledVideoRef.current.playbackRate = s;
                if (slotAudioPlayerRef.current) slotAudioPlayerRef.current.playbackRate = s;
              }}
              className="bg-[#07111F] border border-[#243B55] px-2.5 py-1.5 text-white"
            >
              <option value={0.75}>0.75x Speed</option>
              <option value={1}>1.0x Normal</option>
              <option value={1.25}>1.25x Speed</option>
              <option value={1.5}>1.5x Speed</option>
            </select>

            <button
              type="button"
              onClick={() => stageRef.current?.requestFullscreen?.()}
              className="bg-[#13263B] border border-[#243B55] px-3 py-1.5 font-bold uppercase inline-flex items-center gap-1"
            >
              <Maximize className="w-3.5 h-3.5" /> Fullscreen
            </button>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. VOICE SLOTS / SEGMENT RECORDING (5 INDEPENDENT CARDS)              */}
      {/* ===================================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E324A] pb-2">
          <h2 className="text-base font-black uppercase tracking-wider text-[#F4C542]">
            3. Voice Slots — 5 Independent Segments
          </h2>
          <span className="text-xs text-[#E8EDF3]/75">
            Each recording is stored separately. Replacing or deleting one segment never overwrites other slots.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {segments.map((seg) => {
            const isSelected = seg.segment_key === selectedSegmentKey;
            const isDone = seg.recording_status === "completed";
            const scriptPreview =
              seg.active_language === "kn"
                ? seg.script_kn
                : seg.active_language === "hi"
                ? seg.script_hi
                : seg.active_language === "en"
                ? seg.script_en
                : seg.script_mixed;
            return (
              <div
                key={seg.id}
                className={`bg-[#0D1B2A] border-2 p-4 flex flex-col justify-between gap-3 transition ${
                  isSelected ? "border-[#D71920]" : "border-[#1E324A]"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="bg-[#D71920] text-white text-[10px] font-black px-2 py-0.5 uppercase">
                      {seg.time_window_label}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 ${
                        isDone ? "bg-emerald-950 text-emerald-300" : "bg-amber-950 text-amber-300"
                      }`}
                    >
                      {isDone ? "Completed" : "Pending"}
                    </span>
                  </div>

                  <h3 className="text-sm font-black text-white leading-snug">{seg.title}</h3>
                  <div className="text-[11px] text-[#F4C542] font-bold">
                    {seg.presenter_name} • {seg.voice_role}
                  </div>
                  <div className="text-[11px] font-mono-tech text-[#E8EDF3]/65">
                    Target: {seg.expected_duration_sec}s{" "}
                    {seg.raw_duration_sec ? `• Recorded: ${seg.effective_duration_sec}s` : ""}
                  </div>
                  <p className="text-xs text-[#E8EDF3]/80 bg-[#07111F] border border-[#1E324A] p-2 line-clamp-3">
                    {scriptPreview}
                  </p>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => openRecorderForSegment(seg.segment_key)}
                      className="bg-[#D71920] hover:bg-[#A80F17] text-white font-bold uppercase py-1.5 px-2 inline-flex items-center justify-center gap-1"
                    >
                      <Mic className="w-3.5 h-3.5" /> {isDone ? "Replace" : "Record Voice"}
                    </button>

                    <label className="cursor-pointer bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-[#F4C542] font-bold uppercase py-1.5 px-2 inline-flex items-center justify-center gap-1">
                      <Upload className="w-3.5 h-3.5" /> Upload Audio
                      <input
                        type="file"
                        accept=".mp3,.wav,.m4a,.aac,.webm,.ogg"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) quickUploadSegmentAudio(seg, f);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {(seg.segment_key === "field_reporter" || seg.segment_key === "anchor_intro") && (
                    <label className="cursor-pointer w-full bg-[#07111F] hover:bg-[#13263B] border border-[#243B55] text-white font-bold uppercase py-1.5 px-2 flex items-center justify-center gap-1">
                      <Video className="w-3.5 h-3.5 text-[#F4C542]" />
                      {seg.footage_filename ? `Clip: ${seg.footage_filename.slice(0, 14)}` : "Upload Presenter Video"}
                      <input
                        type="file"
                        accept=".mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) quickUploadSegmentFootage(seg, f);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </label>
                  )}

                  {isDone && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => previewCardAudio(seg)}
                        className="bg-emerald-900/50 border border-emerald-600/50 text-emerald-200 font-bold uppercase py-1.5 px-2 inline-flex items-center justify-center gap-1"
                      >
                        {cardPlayingKey === seg.segment_key ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        Preview Audio
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSegmentAudio(seg)}
                        className="bg-red-950/40 border border-red-700/50 text-red-300 font-bold uppercase py-1.5 px-2 inline-flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 4. DEDICATED VOICE RECORDING AND AUDIO STUDIO                         */}
      {/* ===================================================================== */}
      <HumanVoiceStudioPanel
        storyId={activeStoryId}
        segments={segments}
        activeSegmentKey={selectedSegmentKey}
        onSelectSegment={setSelectedSegmentKey}
        onUpdated={() => refetch()}
      />

      {/* ===================================================================== */}
      {/* 5. BACKGROUND MUSIC AND SOUND EFFECTS                                 */}
      {/* ===================================================================== */}
      <BgmEffectsPanel storyId={activeStoryId} tracks={tracks} onUpdated={() => refetch()} />

      {/* ===================================================================== */}
      {/* 6. FINAL VIDEO ASSEMBLY AND EXPORT                                    */}
      {/* ===================================================================== */}
      <section className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E324A] pb-3">
          <div>
            <h2 className="text-base font-black uppercase tracking-wider text-[#F4C542] inline-flex items-center gap-2">
              <Film className="w-4 h-4 text-[#D71920]" /> 6. Final Video Assembly &amp; Export
            </h2>
            <p className="text-xs text-[#E8EDF3]/75 mt-0.5">
              Outputs H.264 1920×1080 Full HD 16:9 MP4 with AAC human voice + attenuated BGM/SFX mix.
            </p>
          </div>
          <span className="bg-[#07111F] border border-[#243B55] px-3 py-1.5 text-xs font-mono-tech text-[#F4C542]">
            {pkg.production_status}
          </span>
        </div>

        {/* All 10 Production States Strip + Missing Checklist */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {TEN_PRODUCTION_STATUSES.map((st) => (
              <span
                key={st}
                className={`text-[10px] font-mono-tech px-2 py-0.5 border ${
                  pkg.production_status === st
                    ? "bg-[#D71920] border-[#D71920] text-white font-black"
                    : "bg-[#07111F] border-[#1E324A] text-[#E8EDF3]/55"
                }`}
              >
                {st}
              </span>
            ))}
          </div>

          {breakdown && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#07111F] border border-[#243B55] p-4 text-xs">
              <div className="space-y-1.5">
                <div className="font-black uppercase text-[#F4C542]">Voice &amp; Footage Checklist</div>
                {breakdown.segment_statuses.map((st) => (
                  <div key={st.segment_key} className="flex items-center justify-between">
                    <span>{st.label}:</span>
                    <span className={st.completed ? "text-emerald-400 font-bold" : "text-amber-300 font-bold"}>
                      {st.status_text}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-[#1E324A] pt-1.5">
                  <span>Incident Footage:</span>
                  <span className={breakdown.footage_status === "FOOTAGE_UPLOADED" ? "text-emerald-400 font-bold" : "text-amber-300 font-bold"}>
                    {breakdown.footage_status}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-black uppercase text-[#F4C542]">Video Status</div>
                {breakdown.missing_requirements.length === 0 ? (
                  <div className="text-emerald-300 font-bold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> All 5 human voice slots and incident media ready for 1080p MP4 assembly!
                  </div>
                ) : (
                  <div className="space-y-1 text-amber-200">
                    {breakdown.missing_requirements.map((m, i) => (
                      <div key={i} className="inline-flex items-center gap-1.5 block">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#F4C542] shrink-0" /> {m}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Uploaded Incident Footage Management inside Studio */}
        <div className="bg-[#07111F] border border-[#243B55] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase text-[#F4C542]">
              Incident Photos &amp; Videos ({story.media_items.length})
            </span>
            <label className="cursor-pointer bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-3 py-1.5 font-bold uppercase text-white inline-flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-[#F4C542]" /> Add Incident Photos/Videos
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm"
                onChange={(e) => {
                  uploadIncidentMedia(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
          </div>
          {story.media_items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {story.media_items.map((m) => (
                <div key={m.id} className="bg-[#0D1B2A] border border-[#1E324A] p-2">
                  {m.media_type === "image" ? (
                    <img src={resolveMediaUrl(m.signed_url)} alt={m.original_filename} className="w-full h-24 object-cover" />
                  ) : (
                    <video controls src={resolveMediaUrl(m.signed_url)} className="w-full h-24 bg-black" />
                  )}
                  <div className="truncate mt-1 text-[10px] text-[#E8EDF3]/75">{m.original_filename}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Render Controls & Live Progress */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#07111F] border border-[#243B55] p-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exportRes}
              onChange={(e) => setExportRes(e.target.value as "1920x1080" | "1280x720")}
              className="bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
            >
              <option value="1920x1080">1920×1080 Full HD (16:9)</option>
              <option value="1280x720">1280×720 HD Preview</option>
            </select>
            <select
              value={exportFps}
              onChange={(e) => setExportFps(Number(e.target.value) as 30 | 25)}
              className="bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
            >
              <option value={30}>30 FPS (H.264 / AAC)</option>
              <option value={25}>25 FPS (PAL Broadcast)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => assembleMutation.mutate()}
              disabled={!breakdown?.has_any_human_voice || assembleMutation.isPending || pkg.production_status === "VIDEO_RENDERING"}
              className="bg-[#D71920] hover:bg-[#A80F17] disabled:opacity-40 text-white font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
            >
              <Film className="w-4 h-4" />
              {pkg.production_status === "VIDEO_RENDERING" ? "Rendering MP4..." : "Assemble & Render Final MP4"}
            </button>

            {hasRole("editor") && story.workflow_stage !== "PUBLISHED" && pkg.assembled_video_url && (
              <button
                type="button"
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
                className="bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase px-5 py-2.5 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> APPROVE &amp; PUBLISH
              </button>
            )}
          </div>
        </div>

        {pkg.production_status === "VIDEO_RENDERING" && (
          <div className="bg-[#07111F] border border-[#F4C542]/60 p-4 space-y-2 text-xs">
            <div className="flex justify-between font-bold">
              <span className="text-[#F4C542]">{pkg.render_current_step || "Rendering broadcast MP4..."}</span>
              <span className="font-mono-tech">{pkg.render_progress_percent || 0}%</span>
            </div>
            <div className="h-2 bg-[#13263B] overflow-hidden">
              <div className="h-full bg-[#D71920] transition-all" style={{ width: `${pkg.render_progress_percent || 5}%` }} />
            </div>
          </div>
        )}

        {pkg.render_error_message && (
          <div className="bg-red-950/50 border border-red-700 p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-red-200">
            <span>Render error: {pkg.render_error_message}</span>
            <button
              type="button"
              onClick={() => assembleMutation.mutate()}
              className="bg-[#D71920] text-white px-3 py-1.5 font-bold uppercase inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry Render
            </button>
          </div>
        )}

        {pkg.assembled_video_url && (
          <div className="bg-black border border-emerald-700/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black uppercase text-emerald-400">
                Final Broadcast MP4 Complete ({pkg.assembled_resolution || exportRes} • {pkg.assembled_duration_sec || 0}s)
              </span>
              <div className="flex flex-wrap gap-2">
                {pkg.assembled_video_download_url && (
                  <a
                    href={resolveMediaUrl(pkg.assembled_video_download_url)}
                    download
                    className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-white font-bold uppercase px-4 py-2 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4 text-[#F4C542]" /> Download Final MP4
                  </a>
                )}
                {story.workflow_stage === "PUBLISHED" && (
                  <Link
                    to={`/breaking-news/${story.id}`}
                    className="bg-emerald-700 text-white font-bold uppercase px-4 py-2"
                  >
                    View Live Broadcast →
                  </Link>
                )}
              </div>
            </div>
            <video controls src={resolveMediaUrl(pkg.assembled_video_url)} className="w-full max-h-[480px] bg-black" />
          </div>
        )}
      </section>
    </div>
  );
};
