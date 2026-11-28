import React, { useRef, useState } from "react";
import { Music, Upload, Play, Pause, Trash2, Volume2, Save, Sparkles } from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { BreakingAudioTrack } from "../../types";
import { useToast } from "../../hooks/useToast";

const TRACK_TYPES = [
  { value: "breaking_alert", label: "Breaking-news alert" },
  { value: "intro_music", label: "Short intro music" },
  { value: "dramatic_bgm", label: "Dramatic background music" },
  { value: "transition_sfx", label: "Transition sounds" },
  { value: "funny_sfx", label: "Funny sound effects" },
  { value: "closing_music", label: "Closing music" },
];

interface Props {
  storyId: string;
  tracks: BreakingAudioTrack[];
  onUpdated: () => void;
}

export const BgmEffectsPanel: React.FC<Props> = ({ storyId, tracks, onUpdated }) => {
  const { pushToast } = useToast();
  const [trackType, setTrackType] = useState("breaking_alert");
  const [title, setTitle] = useState("");
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState("");
  const [volume, setVolume] = useState(0.18);
  const [fadeIn, setFadeIn] = useState(0.35);
  const [fadeOut, setFadeOut] = useState(0.6);
  const [busy, setBusy] = useState(false);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const [edits, setEdits] = useState<Record<string, Partial<BreakingAudioTrack>>>({});

  const addPreset = async () => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("track_type", trackType);
      if (title.trim()) fd.append("title", title.trim());
      fd.append("volume", String(Math.min(0.32, volume)));
      fd.append("start_time_sec", String(startSec));
      if (endSec.trim()) fd.append("end_time_sec", endSec.trim());
      fd.append("fade_in_sec", String(fadeIn));
      fd.append("fade_out_sec", String(fadeOut));
      fd.append("use_preset", "true");
      await api.post(`/api/breaking-news/stories/${storyId}/audio-tracks`, fd);
      pushToast({ type: "success", title: "Background track added" });
      setTitle("");
      onUpdated();
    } catch (err) {
      pushToast({ type: "error", title: "Failed to add track", message: extractApiError(err) });
    } finally {
      setBusy(false);
    }
  };

  const uploadCustomTrack = async (file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("track_type", trackType);
      fd.append("title", title.trim() || file.name);
      fd.append("volume", String(Math.min(0.32, volume)));
      fd.append("start_time_sec", String(startSec));
      if (endSec.trim()) fd.append("end_time_sec", endSec.trim());
      fd.append("fade_in_sec", String(fadeIn));
      fd.append("fade_out_sec", String(fadeOut));
      fd.append("use_preset", "false");
      fd.append("file", file);
      await api.post(`/api/breaking-news/stories/${storyId}/audio-tracks`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      pushToast({ type: "success", title: "Uploaded licensed audio track" });
      setTitle("");
      onUpdated();
    } catch (err) {
      pushToast({ type: "error", title: "Upload failed", message: extractApiError(err) });
    } finally {
      setBusy(false);
    }
  };

  const saveTrack = async (tr: BreakingAudioTrack) => {
    const patch = edits[tr.id] || {};
    try {
      await api.put(`/api/breaking-news/stories/${storyId}/audio-tracks/${tr.id}`, {
        volume: Math.min(0.32, patch.volume ?? tr.volume),
        start_time_sec: patch.start_time_sec ?? tr.start_time_sec,
        end_time_sec: patch.end_time_sec ?? tr.end_time_sec,
        fade_in_sec: patch.fade_in_sec ?? tr.fade_in_sec,
        fade_out_sec: patch.fade_out_sec ?? tr.fade_out_sec,
        is_enabled: patch.is_enabled ?? tr.is_enabled,
      });
      pushToast({ type: "success", title: "Track mix timing saved" });
      onUpdated();
    } catch (err) {
      pushToast({ type: "error", title: "Update failed", message: extractApiError(err) });
    }
  };

  const removeTrack = async (id: string) => {
    try {
      await api.delete(`/api/breaking-news/stories/${storyId}/audio-tracks/${id}`);
      pushToast({ type: "info", title: "Track removed" });
      onUpdated();
    } catch (err) {
      pushToast({ type: "error", title: "Delete failed", message: extractApiError(err) });
    }
  };

  const togglePlay = (tr: BreakingAudioTrack) => {
    const url = resolveMediaUrl(tr.audio_url);
    if (playingId === tr.id && audioElRef.current) {
      audioElRef.current.pause();
      setPlayingId(null);
      return;
    }
    if (!audioElRef.current) audioElRef.current = new Audio();
    audioElRef.current.src = url;
    audioElRef.current.volume = Math.min(0.32, (edits[tr.id]?.volume ?? tr.volume) * 2.2);
    audioElRef.current.onended = () => setPlayingId(null);
    audioElRef.current.play();
    setPlayingId(tr.id);
  };

  return (
    <section className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E324A] pb-3">
        <div>
          <h2 className="text-base font-black uppercase tracking-wider text-[#F4C542] inline-flex items-center gap-2">
            <Music className="w-4 h-4 text-[#D71920]" /> 5. Background Music &amp; Sound Effects
          </h2>
          <p className="text-xs text-[#E8EDF3]/75 mt-0.5">
            Upload original/licensed audio or add studio instrumental stingers. Volume is strictly capped below human anchor narration (max 32%).
          </p>
        </div>
      </div>

      <div className="bg-[#07111F] border border-[#243B55] p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end text-xs">
        <div className="md:col-span-2">
          <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Track Category</label>
          <select
            value={trackType}
            onChange={(e) => setTrackType(e.target.value)}
            className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
          >
            {TRACK_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Start Time (s)</label>
          <input
            type="number"
            min={0}
            step={0.5}
            value={startSec}
            onChange={(e) => setStartSec(Number(e.target.value))}
            className="w-full bg-[#0D1B2A] border border-[#243B55] px-2.5 py-2 text-white"
          />
        </div>
        <div>
          <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">End Time (opt s)</label>
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={endSec}
            onChange={(e) => setEndSec(e.target.value)}
            placeholder="Auto"
            className="w-full bg-[#0D1B2A] border border-[#243B55] px-2.5 py-2 text-white"
          />
        </div>
        <div>
          <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">
            Level ({Math.round(volume * 100)}%)
          </label>
          <input
            type="range"
            min={0.03}
            max={0.32}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-full accent-[#F4C542]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={addPreset}
            disabled={busy}
            className="flex-1 bg-[#D71920] hover:bg-[#A80F17] text-white font-black uppercase px-3 py-2 inline-flex items-center justify-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" /> Add Preset
          </button>
          <label className="cursor-pointer bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-[#F4C542] font-bold uppercase px-3 py-2 inline-flex items-center gap-1">
            <Upload className="w-3.5 h-3.5" /> Upload
            <input
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.webm,.ogg"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadCustomTrack(f);
                e.target.value = "";
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {tracks.length === 0 ? (
        <div className="text-xs text-[#E8EDF3]/60 bg-[#07111F] border border-[#1E324A] p-4">
          No background music or sound effects added yet. Human narration always remains clear above any BGM.
        </div>
      ) : (
        <div className="space-y-2.5">
          {tracks.map((tr) => {
            const p = edits[tr.id] || {};
            const vol = p.volume ?? tr.volume;
            const st = p.start_time_sec ?? tr.start_time_sec;
            const en = p.end_time_sec ?? tr.end_time_sec ?? "";
            const fi = p.fade_in_sec ?? tr.fade_in_sec;
            const fo = p.fade_out_sec ?? tr.fade_out_sec;
            return (
              <div
                key={tr.id}
                className="bg-[#07111F] border border-[#243B55] p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center text-xs"
              >
                <div className="lg:col-span-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlay(tr)}
                    className="bg-[#D71920] p-2 text-white shrink-0"
                    aria-label="Play or pause track"
                  >
                    {playingId === tr.id ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  </button>
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{tr.title}</div>
                    <div className="text-[11px] font-mono-tech text-[#E8EDF3]/65">
                      {tr.track_type} • {tr.duration_sec}s
                    </div>
                  </div>
                </div>

                <label className="lg:col-span-2 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#F4C542]" />
                  <input
                    type="range"
                    min={0.02}
                    max={0.32}
                    step={0.01}
                    value={vol}
                    onChange={(e) =>
                      setEdits((prev) => ({ ...prev, [tr.id]: { ...prev[tr.id], volume: Number(e.target.value) } }))
                    }
                    className="w-20 accent-[#F4C542]"
                  />
                  <span>{Math.round(vol * 100)}%</span>
                </label>

                <label className="lg:col-span-1">
                  <span className="text-[10px] text-[#E8EDF3]/60 block">Start</span>
                  <input
                    type="number"
                    step={0.5}
                    value={st}
                    onChange={(e) =>
                      setEdits((prev) => ({ ...prev, [tr.id]: { ...prev[tr.id], start_time_sec: Number(e.target.value) } }))
                    }
                    className="w-full bg-[#0D1B2A] border border-[#243B55] px-1.5 py-1 text-white"
                  />
                </label>

                <label className="lg:col-span-1">
                  <span className="text-[10px] text-[#E8EDF3]/60 block">End</span>
                  <input
                    type="number"
                    step={0.5}
                    value={en}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [tr.id]: { ...prev[tr.id], end_time_sec: e.target.value ? Number(e.target.value) : null },
                      }))
                    }
                    placeholder="End"
                    className="w-full bg-[#0D1B2A] border border-[#243B55] px-1.5 py-1 text-white"
                  />
                </label>

                <label className="lg:col-span-1">
                  <span className="text-[10px] text-[#E8EDF3]/60 block">Fade In/Out</span>
                  <input
                    type="number"
                    step={0.1}
                    value={fi}
                    onChange={(e) =>
                      setEdits((prev) => ({ ...prev, [tr.id]: { ...prev[tr.id], fade_in_sec: Number(e.target.value) } }))
                    }
                    title={`Fade Out: ${fo}s`}
                    className="w-full bg-[#0D1B2A] border border-[#243B55] px-1.5 py-1 text-white"
                  />
                </label>

                <div className="lg:col-span-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => saveTrack(tr)}
                    className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-2.5 py-1.5 font-bold uppercase inline-flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5 text-[#F4C542]" /> Save
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTrack(tr.id)}
                    className="text-[#D71920] hover:bg-[#D71920]/10 border border-[#243B55] px-2.5 py-1.5 font-bold uppercase inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
