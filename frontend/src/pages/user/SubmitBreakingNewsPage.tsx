import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Upload, X, FileVideo, Image as ImageIcon, AlertTriangle, Radio, RotateCcw } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { useToast } from "../../hooks/useToast";

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"];

const schema = z.object({
  friend_display_name: z.string().min(1, "Friend's name is required"),
  title: z.string().max(200).optional(),
  incident_description: z.string().min(15, "Please describe the incident (at least 15 characters)"),
  category_slug: z.string().min(1),
  incident_date: z.string().optional(),
  location_description: z.string().optional(),
  preferred_language: z.enum(["kn-en", "kn", "en", "hi"]),
  urgency_level: z.enum(["flash", "urgent", "high", "standard"]),
  additional_context: z.string().optional(),
  media_permission_confirmed: z.literal(true, { errorMap: () => ({ message: "Permission confirmation required" }) }),
  comedy_fiction_acknowledged: z.literal(true, { errorMap: () => ({ message: "Comedy fiction disclosure required" }) }),
  non_defamatory_confirmed: z.literal(true, { errorMap: () => ({ message: "Non-defamatory confirmation required" }) }),
});

type BreakingForm = z.infer<typeof schema>;

interface QueuedMedia {
  id: string;
  file: File;
  previewUrl: string;
  mediaType: "image" | "video";
  progress: number;
  status: "pending" | "uploading" | "done" | "error";
  error?: string;
}

export const SubmitBreakingNewsPage: React.FC = () => {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [files, setFiles] = useState<QueuedMedia[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BreakingForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      category_slug: "breaking-news",
      preferred_language: "kn-en",
      urgency_level: "urgent",
      media_permission_confirmed: false as unknown as true,
      comedy_fiction_acknowledged: false as unknown as true,
      non_defamatory_confirmed: false as unknown as true,
    },
  });

  const addFiles = (list: FileList | File[]) => {
    const next: QueuedMedia[] = [];
    for (const f of Array.from(list)) {
      const lower = f.name.toLowerCase();
      const ext = ALLOWED_EXTS.find((x) => lower.endsWith(x));
      if (!ext) {
        pushToast({ type: "error", title: "Unsupported file format", message: `${f.name} must be JPG, PNG, WebP, MP4, MOV, or WebM.` });
        continue;
      }
      const isImg = [".jpg", ".jpeg", ".png", ".webp"].includes(ext);
      const maxBytes = (isImg ? 15 : 150) * 1024 * 1024;
      if (f.size > maxBytes) {
        pushToast({ type: "error", title: "File exceeds size limit", message: `${f.name} is too large.` });
        continue;
      }
      next.push({
        id: Math.random().toString(36).slice(2),
        file: f,
        previewUrl: URL.createObjectURL(f),
        mediaType: isImg ? "image" : "video",
        progress: 0,
        status: "pending",
      });
    }
    setFiles((prev) => [...prev, ...next]);
  };

  const onSubmit = async (values: BreakingForm) => {
    setSubmitting(true);
    try {
      const res = await api.post<{ id: string; case_code: string }>("/api/breaking-news/submit", values);
      const storyId = res.data.id;

      for (const item of files) {
        setFiles((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: "uploading", progress: 0 } : q)));
        const fd = new FormData();
        fd.append("file", item.file);
        try {
          await api.post(`/api/stories/${storyId}/media`, fd, {
            headers: { "Content-Type": "multipart/form-data" },
            onUploadProgress: (evt) => {
              if (evt.total) {
                const pct = Math.round((evt.loaded / evt.total) * 100);
                setFiles((prev) => prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)));
              }
            },
          });
          setFiles((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: "done", progress: 100 } : q)));
        } catch (err) {
          setFiles((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: "error", error: extractApiError(err) } : q))
          );
        }
      }

      if (files.length > 0) {
        await api.post(`/api/breaking-news/stories/${storyId}/refresh-package`).catch(() => {});
      }

      pushToast({
        type: "success",
        title: `Breaking News ${res.data.case_code} Submitted`,
        message: "Opening the 6-section SOCH TAK Breaking News Production Studio.",
      });
      navigate(`/breaking-news/studio/${storyId}`);
    } catch (err) {
      pushToast({ type: "error", title: "Submission failed", message: extractApiError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-[#101B2B] text-white border-t-4 border-[#D71920] p-6">
        <div className="inline-flex items-center gap-2 bg-[#D71920] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-widest mb-2">
          <Radio className="w-3.5 h-3.5 fnn-live-dot" /> SOCH TAK – ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ
        </div>
        <h1 className="text-2xl sm:text-3xl font-black">Submit Breaking News Video Story</h1>
        <p className="text-xs sm:text-sm text-white/75 mt-1">
          Upload photos and videos of the incident. AI prepares a Kannada/English/Hindi anchor script, and a real human female anchor records the broadcast narration.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#F4C542]">1. Breaking News Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Friend's Name / Display Name *</label>
              <input {...register("friend_display_name")} placeholder="e.g., Kiran" className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              {errors.friend_display_name && <p className="text-xs text-[#D71920] mt-1">{errors.friend_display_name.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">News Headline (Optional)</label>
              <input {...register("title")} placeholder="e.g., Last-Minute Canteen Samosa Sprint" className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">News Category</label>
              <select {...register("category_slug")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white">
                <option value="breaking-news">Breaking News</option>
                <option value="campus-news">Campus News</option>
                <option value="investigation">Investigation</option>
                <option value="sports">Sports</option>
                <option value="entertainment">Entertainment</option>
                <option value="technology">Technology</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Preferred Language</label>
              <select {...register("preferred_language")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white">
                <option value="kn-en">Kannada + English Mix</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
                <option value="en">English</option>
                <option value="hi">हिंदी (Hindi)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Urgency Level</label>
              <select {...register("urgency_level")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white">
                <option value="flash">FLASH (Top Priority)</option>
                <option value="urgent">URGENT</option>
                <option value="high">HIGH</option>
                <option value="standard">STANDARD</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Incident Description *</label>
            <textarea
              rows={4}
              {...register("incident_description")}
              placeholder="Describe strictly what happened. AI will never invent real-world quotes or evidence."
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
            />
            {errors.incident_description && <p className="text-xs text-[#D71920] mt-1">{errors.incident_description.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Incident Date</label>
              <input type="date" {...register("incident_date")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Location Description</label>
              <input {...register("location_description")} placeholder="e.g., Main Campus Gate" className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Additional Information</label>
              <input {...register("additional_context")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
          </div>
        </div>

        {/* Drag & Drop Media Upload + Preview */}
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#F4C542]">
            2. Upload Photos &amp; Videos (Drag &amp; Drop Supported)
          </h2>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
            }}
            className={`border-2 border-dashed p-8 text-center transition ${
              dragActive ? "border-[#F4C542] bg-[#F4C542]/10" : "border-[#243B55] bg-[#07111F]"
            }`}
          >
            <Upload className="w-8 h-8 text-[#D71920] mx-auto mb-2" />
            <p className="text-sm font-bold text-white">Drag &amp; drop multiple photographs and videos here</p>
            <p className="text-xs text-[#E8EDF3]/65 mt-1">
              JPG, JPEG, PNG, WebP (up to 15 MB) • MP4, MOV, WebM (up to 150 MB). No facial recognition is performed.
            </p>
            <label className="mt-4 inline-block cursor-pointer bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-4 py-2 text-xs font-bold uppercase text-[#F4C542]">
              Browse Files
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
          </div>

          {files.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {files.map((f) => (
                <div key={f.id} className="bg-[#07111F] border border-[#243B55] p-3 space-y-2">
                  <div className="aspect-video bg-black overflow-hidden">
                    {f.mediaType === "image" ? (
                      <img src={f.previewUrl} alt={f.file.name} className="w-full h-full object-cover" />
                    ) : (
                      <video controls src={f.previewUrl} className="w-full h-full bg-black" />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold inline-flex items-center gap-1.5">
                      {f.mediaType === "image" ? <ImageIcon className="w-3.5 h-3.5 text-[#F4C542]" /> : <FileVideo className="w-3.5 h-3.5 text-[#D71920]" />}
                      {f.file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}
                      className="text-[#D71920] hover:text-red-400 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {f.status === "uploading" && (
                    <div className="w-full h-1.5 bg-[#13263B]">
                      <div className="h-full bg-[#F4C542]" style={{ width: `${f.progress}%` }} />
                    </div>
                  )}
                  {f.error && <p className="text-xs text-[#D71920]">{f.error}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#0D1B2A] border-l-4 border-[#D71920] border border-[#1E324A] p-6 space-y-3 text-xs">
          <div className="font-black uppercase text-[#F4C542] inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[#D71920]" /> 3. Permission &amp; Comedy Disclosure
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" {...register("media_permission_confirmed")} className="mt-0.5" />
            <span>I confirm I have permission from depicted friends to upload and publish these photos/videos on SOCH TAK.</span>
          </label>
          {errors.media_permission_confirmed && <p className="text-[#D71920]">{errors.media_permission_confirmed.message}</p>}

          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" {...register("comedy_fiction_acknowledged")} className="mt-0.5" />
            <span>I understand this breaking-news broadcast will be clearly labeled as harmless fictional comedy.</span>
          </label>
          {errors.comedy_fiction_acknowledged && <p className="text-[#D71920]">{errors.comedy_fiction_acknowledged.message}</p>}

          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" {...register("non_defamatory_confirmed")} className="mt-0.5" />
            <span>I confirm there is no defamatory, private, or harmful content.</span>
          </label>
          {errors.non_defamatory_confirmed && <p className="text-[#D71920]">{errors.non_defamatory_confirmed.message}</p>}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase tracking-wider px-8 py-3.5 inline-flex items-center gap-2"
          >
            {submitting ? (
              <>
                <RotateCcw className="w-4 h-4 animate-spin" /> Submitting &amp; Preparing AI Package...
              </>
            ) : (
              "Submit Breaking News"
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
