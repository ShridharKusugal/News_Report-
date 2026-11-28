import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileAudio, Upload, Check, X } from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { useToast } from "../../hooks/useToast";

interface VoiceItem {
  id: string;
  title: string;
  language: string;
  category: string;
  anchor_name: string;
  original_filename: string;
  duration_sec?: number | null;
  approval_status: string;
  signed_audio_url: string;
}

const CATEGORIES = [
  "welcome",
  "breaking_intro",
  "transition",
  "headline_intro",
  "special_intro",
  "reporter_handover",
  "discussion_intro",
  "closing",
];

export const VoiceLibraryPage: React.FC = () => {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [title, setTitle] = useState("");
  const [anchorName, setAnchorName] = useState("Ananya Rao");
  const [language, setLanguage] = useState("kn-en");
  const [category, setCategory] = useState("breaking_intro");
  const [file, setFile] = useState<File | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["voice-library"],
    queryFn: async () => (await api.get<VoiceItem[]>("/api/breaking-news/voice-library")).data,
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Select an audio file");
      const fd = new FormData();
      fd.append("title", title);
      fd.append("anchor_name", anchorName);
      fd.append("language", language);
      fd.append("category", category);
      fd.append("file", file);
      return api.post("/api/breaking-news/voice-library", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "Female anchor voice clip added to library" });
      setTitle("");
      setFile(null);
      qc.invalidateQueries({ queryKey: ["voice-library"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Upload failed", message: extractApiError(err) }),
  });

  const approvalMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.put(`/api/breaking-news/voice-library/${id}/approval`, { approval_status: status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["voice-library"] }),
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">
          Real Human Female Anchor Audio Assets
        </div>
        <h1 className="text-2xl font-bold text-white mt-1">Female Anchor Voice Library</h1>
        <p className="text-xs text-[#E8EDF3]/75 mt-1">
          Upload genuine human female anchor recordings for reusable welcomes, breaking-news intros, transitions, and closings. Never use synthetic TTS.
        </p>
      </div>

      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
        <h2 className="text-xs font-black uppercase text-[#F4C542]">Upload Reusable Human Anchor Clip</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Clip title (e.g., Kannada Breaking Intro)"
            className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-white"
          />
          <input
            value={anchorName}
            onChange={(e) => setAnchorName(e.target.value)}
            placeholder="Female Anchor Name"
            className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-white"
          />
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
            <option value="kn-en">Kannada + English</option>
            <option value="kn">ಕನ್ನಡ (Kannada)</option>
            <option value="en">English</option>
            <option value="hi">हिंदी (Hindi)</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c.replace(/_/g, " ").toUpperCase()}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".wav,.mp3,.webm,.ogg,.m4a,.aac"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-xs text-[#E8EDF3]"
          />
          <button
            onClick={() => title.trim() && file && uploadMutation.mutate()}
            disabled={!title.trim() || !file || uploadMutation.isPending}
            className="bg-[#D71920] disabled:opacity-40 text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Upload Clip
          </button>
        </div>
      </div>

      <div className="bg-[#0D1B2A] border border-[#1E324A] divide-y divide-[#1A2D42]">
        <div className="px-5 py-3 text-xs font-black uppercase text-[#F4C542]">
          Library Clips ({items.length})
        </div>
        {isLoading ? (
          <div className="p-6 text-xs text-[#E8EDF3]/60">Loading library...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#E8EDF3]/60">
            No reusable clips uploaded yet. Upload your first human female anchor audio clip above.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-white inline-flex items-center gap-1.5">
                  <FileAudio className="w-4 h-4 text-[#F4C542]" /> {item.title}
                </div>
                <div className="text-[#E8EDF3]/70">
                  Anchor: {item.anchor_name} • {item.category.replace(/_/g, " ").toUpperCase()} • {item.language} •{" "}
                  {item.duration_sec ? `${item.duration_sec}s` : "-"} •{" "}
                  <strong className="text-emerald-300 uppercase">{item.approval_status}</strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <audio controls src={resolveMediaUrl(item.signed_audio_url)} className="h-8" />
                <button
                  onClick={() => approvalMutation.mutate({ id: item.id, status: "approved" })}
                  className="bg-emerald-700 px-2.5 py-1.5 text-white font-bold uppercase inline-flex items-center gap-1"
                >
                  <Check className="w-3 h-3" /> Approve
                </button>
                <button
                  onClick={() => approvalMutation.mutate({ id: item.id, status: "rejected" })}
                  className="bg-[#D71920] px-2.5 py-1.5 text-white font-bold uppercase inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
