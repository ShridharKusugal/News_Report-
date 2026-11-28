import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { Upload, X, RotateCcw, FileVideo, Image as ImageIcon, CheckCircle2, AlertTriangle } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { NewsCategory, NewsStory } from "../../types";
import { useToast } from "../../hooks/useToast";

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"];
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 150 * 1024 * 1024;

const storySchema = z.object({
  title: z.string().max(200).optional(),
  friend_display_name: z.string().min(1, "Friend's display name is required"),
  incident_description: z.string().min(15, "Please describe the incident in at least 15 characters"),
  department: z.string().min(1),
  broadcast_format: z.string().min(1),
  incident_date: z.string().optional(),
  location_description: z.string().optional(),
  additional_context: z.string().optional(),
  preferred_duration_sec: z.coerce.number().min(30).max(900),
  presenter_preferences: z.string().optional(),
  media_permission_confirmed: z.literal(true, { errorMap: () => ({ message: "Permission confirmation required" }) }),
  comedy_fiction_acknowledged: z.literal(true, { errorMap: () => ({ message: "Fiction disclosure confirmation required" }) }),
  non_defamatory_confirmed: z.literal(true, { errorMap: () => ({ message: "Non-defamatory guideline confirmation required" }) }),
});

type StoryForm = z.infer<typeof storySchema>;

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
  mediaType: "image" | "video";
  progress: number;
  status: "pending" | "uploading" | "done" | "error" | "cancelled";
  error?: string;
  controller?: AbortController;
}

export const SubmitStoryPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ["public-categories"],
    queryFn: async () => (await api.get<NewsCategory[]>("/api/public/categories")).data,
  });

  const initialDept = searchParams.get("department") || "breaking_news";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StoryForm>({
    resolver: zodResolver(storySchema),
    defaultValues: {
      department: initialDept,
      broadcast_format: "full_bulletin",
      preferred_duration_sec: 120,
      media_permission_confirmed: false as unknown as true,
      comedy_fiction_acknowledged: false as unknown as true,
      non_defamatory_confirmed: false as unknown as true,
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const additions: QueuedFile[] = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const ext = ALLOWED_EXTS.find((x) => lower.endsWith(x));
      if (!ext) {
        pushToast({ type: "error", title: "Unsupported file type", message: `${file.name} is not JPG, PNG, WebP, MP4, MOV, or WebM.` });
        continue;
      }
      const isImage = [".jpg", ".jpeg", ".png", ".webp"].includes(ext);
      const maxBytes = isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
      if (file.size > maxBytes) {
        pushToast({
          type: "error",
          title: "File too large",
          message: `${file.name} exceeds ${isImage ? "15 MB" : "150 MB"} limit.`,
        });
        continue;
      }
      additions.push({
        id: Math.random().toString(36).slice(2),
        file,
        previewUrl: URL.createObjectURL(file),
        mediaType: isImage ? "image" : "video",
        progress: 0,
        status: "pending",
      });
    }

    setQueuedFiles((prev) => [...prev, ...additions]);
    e.target.value = "";
  };

  const uploadSingleFile = async (storyId: string, item: QueuedFile) => {
    const controller = new AbortController();
    setQueuedFiles((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: "uploading", progress: 0, error: undefined, controller } : q))
    );
    const formData = new FormData();
    formData.append("file", item.file);

    try {
      await api.post(`/api/stories/${storyId}/media`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        signal: controller.signal,
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.round((evt.loaded / evt.total) * 100);
            setQueuedFiles((prev) => prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)));
          }
        },
      });
      setQueuedFiles((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: "done", progress: 100 } : q)));
      return true;
    } catch (err: unknown) {
      const isCanceled = (err as { name?: string })?.name === "CanceledError";
      setQueuedFiles((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: isCanceled ? "cancelled" : "error", error: isCanceled ? "Upload cancelled" : extractApiError(err) }
            : q
        )
      );
      return false;
    }
  };

  const onSubmit = async (values: StoryForm) => {
    setSubmitting(true);
    try {
      const matchedCat = categories.find((c) => c.department_code === values.department) || categories[0];
      const resp = await api.post<NewsStory>("/api/stories", {
        ...values,
        category_slug: matchedCat?.slug || "breaking-news",
      });
      const story = resp.data;

      for (const item of queuedFiles) {
        if (item.status === "pending" || item.status === "error" || item.status === "cancelled") {
          await uploadSingleFile(story.id, item);
        }
      }

      pushToast({
        type: "success",
        title: `Story ${story.case_code} Ready for Editor Review`,
        message: "AI prepared the full news package. Senior Editor can now Approve & Publish in one click.",
      });
      navigate(`/dashboard/stories/${story.id}`);
    } catch (err) {
      pushToast({ type: "error", title: "Submission failed", message: extractApiError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-[#1E324A] pb-4">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">FNN 24×7 Story Intake</div>
        <h1 className="text-3xl font-bold text-white mt-1">Submit a Friendship Incident</h1>
        <p className="text-sm text-[#E8EDF3]/75 mt-1">
          Your description is the primary factual source. Our AI desk drafts a satirical script, then real human presenters record the broadcast.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
          <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">1. Incident Briefing</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Friend's Display Name *</label>
              <input
                {...register("friend_display_name")}
                placeholder="e.g., Rahul"
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
              {errors.friend_display_name && <p className="text-xs text-[#D71920] mt-1">{errors.friend_display_name.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">News Title (Optional)</label>
              <input
                {...register("title")}
                placeholder="e.g., Five Minutes Turns Into Three Hours"
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">News Department *</label>
              <select {...register("department")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white">
                <option value="breaking_news">Breaking News</option>
                <option value="campus_news">Campus News</option>
                <option value="investigation">Investigation Department</option>
                <option value="sports">Sports Department</option>
                <option value="entertainment">Entertainment Department</option>
                <option value="technology">Technology</option>
                <option value="weather">Friendship Weather</option>
                <option value="debate">Debate &amp; Discussion</option>
                <option value="special_reports">Special Reports</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Broadcast Format *</label>
              <select {...register("broadcast_format")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white">
                <option value="full_bulletin">Full News Bulletin</option>
                <option value="urgent_flash">Urgent Breaking Flash</option>
                <option value="investigative_special">Investigative Dossier</option>
                <option value="sports_highlight">Sports Championship Desk</option>
                <option value="panel_debate">Newsroom Debate Panel</option>
                <option value="documentary_report">Special Report</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Target Duration (sec)</label>
              <input
                type="number"
                {...register("preferred_duration_sec")}
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Incident Description *</label>
            <textarea
              rows={4}
              {...register("incident_description")}
              placeholder="Describe strictly what happened. The editorial engine will never fabricate real-world evidence."
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
            />
            {errors.incident_description && <p className="text-xs text-[#D71920] mt-1">{errors.incident_description.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Date of Incident (Optional)</label>
              <input type="date" {...register("incident_date")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Location Description (Optional)</label>
              <input
                {...register("location_description")}
                placeholder="e.g., Campus Coffee Stand"
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Additional Context (Optional)</label>
              <input {...register("additional_context")} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Presenter Preferences (Optional)</label>
              <input
                {...register("presenter_preferences")}
                placeholder="e.g., Serious deadpan anchor"
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        </div>

        {/* Media Upload Queue */}
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">2. Supporting Photos & Videos</h2>
              <p className="text-xs text-[#E8EDF3]/70 mt-0.5">
                Supported: JPG, PNG, WebP (up to 15 MB) • MP4, MOV, WebM (up to 150 MB). Uploaded media is never used for facial recognition.
              </p>
            </div>
            <label className="cursor-pointer bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-xs font-bold uppercase px-4 py-2.5 inline-flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#F4C542]" /> Add Media Files
              <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm" onChange={handleFileSelect} className="hidden" />
            </label>
          </div>

          {queuedFiles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {queuedFiles.map((item) => (
                <div key={item.id} className="bg-[#07111F] border border-[#243B55] p-3 flex gap-3 items-center">
                  <div className="w-16 h-12 bg-black shrink-0 overflow-hidden flex items-center justify-center border border-white/10">
                    {item.mediaType === "image" ? (
                      <img src={item.previewUrl} alt={item.file.name} className="w-full h-full object-cover" />
                    ) : (
                      <FileVideo className="w-6 h-6 text-[#F4C542]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                      {item.mediaType === "image" ? <ImageIcon className="w-3 h-3 shrink-0" /> : <FileVideo className="w-3 h-3 shrink-0" />}
                      {item.file.name}
                    </div>
                    <div className="text-[11px] text-[#E8EDF3]/60 mt-0.5">
                      {(item.file.size / (1024 * 1024)).toFixed(2)} MB • {item.status.toUpperCase()}
                    </div>
                    {item.status === "uploading" && (
                      <div className="w-full h-1.5 bg-[#13263B] mt-1.5">
                        <div className="h-full bg-[#F4C542]" style={{ width: `${item.progress}%` }} />
                      </div>
                    )}
                    {item.error && <div className="text-[11px] text-[#D71920] mt-0.5">{item.error}</div>}
                  </div>
                  <div className="flex items-center gap-1">
                    {item.status === "uploading" && (
                      <button
                        type="button"
                        onClick={() => item.controller?.abort()}
                        className="p-1.5 text-xs text-[#D71920] hover:bg-white/10"
                        title="Cancel upload"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    {item.status === "done" && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    {item.status !== "uploading" && (
                      <button
                        type="button"
                        onClick={() => setQueuedFiles((prev) => prev.filter((q) => q.id !== item.id))}
                        className="p-1.5 text-[#E8EDF3]/60 hover:text-white"
                        title="Remove file"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Consent & Safety Confirmation */}
        <div className="bg-[#0D1B2A] border-l-4 border-[#D71920] border border-[#1E324A] p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#F4C542]">
            <AlertTriangle className="w-4 h-4 text-[#D71920]" /> 3. Mandatory Consent & Editorial Standards
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#E8EDF3] cursor-pointer">
            <input type="checkbox" {...register("media_permission_confirmed")} className="mt-0.5" />
            <span>I confirm I have permission from any depicted friends to submit these photos/videos for private or shared comedy news production.</span>
          </label>
          {errors.media_permission_confirmed && <p className="text-xs text-[#D71920]">{errors.media_permission_confirmed.message}</p>}

          <label className="flex items-start gap-2.5 text-xs text-[#E8EDF3] cursor-pointer">
            <input type="checkbox" {...register("comedy_fiction_acknowledged")} className="mt-0.5" />
            <span>I understand the resulting FNN 24×7 programme will be clearly labeled as fictional comedy and will never pose as a genuine emergency or factual allegation.</span>
          </label>
          {errors.comedy_fiction_acknowledged && <p className="text-xs text-[#D71920]">{errors.comedy_fiction_acknowledged.message}</p>}

          <label className="flex items-start gap-2.5 text-xs text-[#E8EDF3] cursor-pointer">
            <input type="checkbox" {...register("non_defamatory_confirmed")} className="mt-0.5" />
            <span>I confirm this submission contains no defamatory, harassing, or private sensitive material.</span>
          </label>
          {errors.non_defamatory_confirmed && <p className="text-xs text-[#D71920]">{errors.non_defamatory_confirmed.message}</p>}
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase tracking-wider px-8 py-3.5 inline-flex items-center gap-2"
          >
            {submitting ? (
              <>
                <RotateCcw className="w-4 h-4 animate-spin" /> Submitting & Generating Script...
              </>
            ) : (
              "Submit Story to Newsroom"
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
