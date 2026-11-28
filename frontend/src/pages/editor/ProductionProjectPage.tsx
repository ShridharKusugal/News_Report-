import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  UserPlus,
  Play,
  Film,
  Sparkles,
  Save,
  RotateCcw,
  Lock,
  Unlock,
  AlertTriangle,
  ExternalLink,
  MessageSquare,
  Mic,
  FileAudio,
  Radio,
} from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { NewsStory, PresenterProfile, Programme, ProgrammeSegment } from "../../types";
import { StageTimeline } from "../../components/StageTimeline";
import { useToast } from "../../hooks/useToast";

export const EditorStoryReviewPage: React.FC = () => {
  const { storyId = "" } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const { data: story, isLoading } = useQuery({
    queryKey: ["editor-story", storyId],
    queryFn: async () => (await api.get<NewsStory>(`/api/stories/${storyId}`)).data,
    refetchInterval: (query) =>
      query.state.data?.breaking_package?.production_status === "VIDEO_RENDERING" ? 2000 : false,
  });

  const { data: breakingDetail } = useQuery({
    queryKey: ["breaking-story-detail", storyId],
    queryFn: async () =>
      (
        await api.get<{
          breaking_package: {
            id: string;
            preferred_language: string;
            urgency_level: string;
            production_status: string;
            anchor_name: string;
            female_anchor_script: string;
            story_audio_url?: string | null;
            story_audio_status: string;
            story_audio_notes?: string | null;
            has_genuine_human_audio: boolean;
            intro_library_audio_id?: string | null;
            closing_library_audio_id?: string | null;
            assembled_video_url?: string | null;
            assembled_thumbnail_url?: string | null;
            assembled_duration_sec?: number | null;
            render_progress_percent?: number;
            render_current_step?: string | null;
            render_error_message?: string | null;
          } | null;
        }>(`/api/breaking-news/stories/${storyId}`)
      ).data,
    enabled: Boolean(
      story?.breaking_package ||
        story?.department === "breaking_news" ||
        story?.category_slug === "breaking-news"
    ),
    refetchInterval: (query) =>
      query.state.data?.breaking_package?.production_status === "VIDEO_RENDERING" ? 2000 : false,
  });

  const { data: voiceLibrary = [] } = useQuery({
    queryKey: ["breaking-voice-library-approved"],
    queryFn: async () =>
      (
        await api.get<{ id: string; title: string; language: string; category: string; anchor_name: string }[]>(
          "/api/breaking-news/voice-library?approved_only=true"
        )
      ).data,
    enabled: Boolean(story?.breaking_package),
  });

  const [audioReviewNotes, setAudioReviewNotes] = useState("");
  const [introClipId, setIntroClipId] = useState("");
  const [closingClipId, setClosingClipId] = useState("");

  const [headline, setHeadline] = useState("");
  const [secondaryHeadline, setSecondaryHeadline] = useState("");
  const [fullArticle, setFullArticle] = useState("");
  const [anchor1, setAnchor1] = useState("");
  const [anchor2, setAnchor2] = useState("");
  const [reporter, setReporter] = useState("");
  const [closing, setClosing] = useState("");
  const [ticker, setTicker] = useState("");
  const [commentText, setCommentText] = useState("");

  useEffect(() => {
    const sc = story?.latest_script;
    if (sc) {
      setHeadline(sc.headline);
      setSecondaryHeadline(sc.secondary_headline);
      setFullArticle(sc.full_article || sc.story_summary);
      setAnchor1(sc.anchor_1_dialogue);
      setAnchor2(sc.anchor_2_dialogue);
      setReporter(sc.reporter_dialogue);
      setClosing(sc.closing_statement);
      setTicker(sc.breaking_ticker);
    }
  }, [story?.latest_script]);

  const genMutation = useMutation({
    mutationFn: async () => api.post(`/api/stories/${storyId}/generate-script`),
    onSuccess: () => {
      pushToast({ type: "success", title: "AI News Package prepared" });
      qc.invalidateQueries({ queryKey: ["editor-story", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Generation failed", message: extractApiError(err) }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const sc = story?.latest_script;
      if (!sc) return;
      return api.put(`/api/stories/${storyId}/script`, {
        headline,
        secondary_headline: secondaryHeadline,
        category_label: sc.category_label,
        story_summary: sc.story_summary,
        full_article: fullArticle,
        anchor_1_dialogue: anchor1,
        anchor_2_dialogue: anchor2,
        reporter_dialogue: reporter,
        newsroom_discussion: sc.newsroom_discussion,
        interview_questions: sc.interview_questions,
        panelist_talking_points: sc.panelist_talking_points,
        closing_statement: closing,
        lower_third_captions: sc.lower_third_captions,
        broadcast_graphics_text: sc.broadcast_graphics_text || [],
        breaking_ticker: ticker,
        video_segment_descriptions: sc.video_segment_descriptions,
        suggested_programme_sequence: sc.suggested_programme_sequence,
        fact_vs_comedy_note: sc.fact_vs_comedy_note,
        change_summary: "Edited in Newsroom Control Room",
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "News package saved" });
      qc.invalidateQueries({ queryKey: ["editor-story", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Save failed", message: extractApiError(err) }),
  });

  const approveAndPublishMutation = useMutation({
    mutationFn: async () => api.post(`/api/stories/${storyId}/approve-and-publish`),
    onSuccess: () => {
      pushToast({
        type: "success",
        title: "Report Approved & Published!",
        message: "Live on the FNN 24×7 public website and submitter notified.",
      });
      qc.invalidateQueries({ queryKey: ["editor-story", storyId] });
      qc.invalidateQueries({ queryKey: ["editor-stories"] });
      qc.invalidateQueries({ queryKey: ["public-homepage"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Publish failed", message: extractApiError(err) }),
  });

  const initProgMutation = useMutation({
    mutationFn: async () => (await api.post<Programme>(`/api/production/stories/${storyId}/programme`)).data,
    onSuccess: (prog) => {
      pushToast({ type: "success", title: "Optional video studio opened" });
      navigate(`/editor/programmes/${prog.id}`);
    },
    onError: (err) => pushToast({ type: "error", title: "Failed", message: extractApiError(err) }),
  });

  const commentMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/stories/${storyId}/comments`, {
        target_type: "story",
        body: commentText,
        is_internal: true,
      }),
    onSuccess: () => {
      setCommentText("");
      qc.invalidateQueries({ queryKey: ["editor-story", storyId] });
    },
  });

  const reviewBreakingAudioMutation = useMutation({
    mutationFn: async (vars: { decision: "approved" | "revision_requested" | "rejected"; auto_assemble: boolean }) =>
      api.post(`/api/breaking-news/stories/${storyId}/audio/review`, {
        decision: vars.decision,
        notes: audioReviewNotes,
        auto_assemble: vars.auto_assemble,
      }),
    onSuccess: (_, vars) => {
      pushToast({
        type: "success",
        title: vars.decision === "approved" ? "Female anchor audio approved" : "Retake requested",
      });
      qc.invalidateQueries({ queryKey: ["editor-story", storyId] });
      qc.invalidateQueries({ queryKey: ["breaking-story-detail", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Review failed", message: extractApiError(err) }),
  });

  const attachLibraryMutation = useMutation({
    mutationFn: async () =>
      api.put(`/api/breaking-news/stories/${storyId}/library-audio`, {
        intro_library_audio_id: introClipId || null,
        closing_library_audio_id: closingClipId || null,
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Voice library clips attached" });
      qc.invalidateQueries({ queryKey: ["breaking-story-detail", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Failed", message: extractApiError(err) }),
  });

  const assembleBreakingMutation = useMutation({
    mutationFn: async () => api.post(`/api/breaking-news/stories/${storyId}/assemble`),
    onSuccess: () => {
      pushToast({ type: "success", title: "6-Scene Breaking Video Assembly Started" });
      qc.invalidateQueries({ queryKey: ["editor-story", storyId] });
      qc.invalidateQueries({ queryKey: ["breaking-story-detail", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Assembly failed", message: extractApiError(err) }),
  });

  if (isLoading || !story) return <div className="p-8 text-sm text-[#E8EDF3]/70">Loading story...</div>;
  const sc = story.latest_script;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E324A] pb-4">
        <div>
          <div className="text-xs font-mono-tech text-[#F4C542]">
            {story.case_code} • {story.category_name.toUpperCase()} • Subject: {story.friend_display_name}
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">{sc?.headline || story.title || story.case_code}</h1>
          <p className="text-sm text-[#E8EDF3]/80 mt-1">{story.incident_description}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {story.workflow_stage !== "PUBLISHED" ? (
            <button
              onClick={() => approveAndPublishMutation.mutate()}
              disabled={approveAndPublishMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider px-5 py-2.5 inline-flex items-center gap-1.5 shadow-lg"
            >
              <CheckCircle2 className="w-4 h-4" />
              {approveAndPublishMutation.isPending ? "Publishing..." : "APPROVE & PUBLISH"}
            </button>
          ) : (
            <Link
              to={`/reports/${story.id}`}
              className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
            >
              View Published Report <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}

          {(story.department === "breaking_news" ||
            story.category_slug === "breaking-news" ||
            story.breaking_package) && (
            <Link
              to={`/breaking-news/studio/${story.id}`}
              className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
            >
              <Radio className="w-4 h-4" /> Voice &amp; Video Production Studio →
            </Link>
          )}

          {story.programme_id ? (
            <Link
              to={`/editor/programmes/${story.programme_id}`}
              className="bg-[#13263B] border border-[#243B55] text-white text-xs font-bold uppercase px-4 py-2.5"
            >
              Optional Video Studio →
            </Link>
          ) : (
            <button
              onClick={() => initProgMutation.mutate()}
              disabled={!sc || initProgMutation.isPending}
              className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] disabled:opacity-40 text-white text-xs font-bold uppercase px-4 py-2.5"
            >
              Optional Video Studio
            </button>
          )}
        </div>
      </div>

      {story.timeline && <StageTimeline timeline={story.timeline} />}

      {breakingDetail?.breaking_package && (() => {
        const bp = breakingDetail.breaking_package;
        return (
          <div className="bg-[#0D1B2A] border-2 border-[#D71920]/70 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E324A] pb-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#D71920]">
                  <Radio className="w-4 h-4" /> Breaking News Female Anchor &amp; 6-Scene Video Production
                </div>
                <p className="text-xs text-[#E8EDF3]/70 mt-1">
                  Strict Policy: Genuine human female anchor voice recording only (zero AI voices or avatars).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tech">
                <Link
                  to={`/breaking-news/studio/${story.id}`}
                  className="bg-[#D71920] hover:bg-[#A80F17] text-white px-3 py-1 font-black uppercase font-sans"
                >
                  Open 6-Section Video Studio →
                </Link>
                <span className="bg-[#07111F] border border-[#243B55] px-2.5 py-1 text-[#F4C542]">
                  {bp.production_status}
                </span>
                <span className="bg-[#07111F] border border-[#243B55] px-2.5 py-1 uppercase">
                  Lang: {bp.preferred_language}
                </span>
                <span className="bg-[#07111F] border border-[#243B55] px-2.5 py-1 uppercase">
                  Urgency: {bp.urgency_level}
                </span>
              </div>
            </div>

            {!bp.story_audio_url ? (
              <div className="bg-amber-950/30 border border-amber-700/50 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-amber-200 space-y-1">
                  <div className="font-bold uppercase">Female Anchor Voice Recording Pending.</div>
                  <p>No synthetic fallback allowed. Have the female anchor record or upload genuine narration first.</p>
                </div>
                <Link
                  to={`/presenter/breaking-audio/${story.id}`}
                  className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
                >
                  <Mic className="w-4 h-4" /> Open Anchor Audio Studio
                </Link>
              </div>
            ) : (
              <div className="bg-[#07111F] border border-[#243B55] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white uppercase">
                    Anchor Recording ({bp.anchor_name || "Female Anchor"}) — Status: {bp.story_audio_status.toUpperCase()}
                  </span>
                  <Link
                    to={`/presenter/breaking-audio/${story.id}`}
                    className="text-[#F4C542] hover:underline font-bold"
                  >
                    Open Audio Booth
                  </Link>
                </div>
                <audio controls src={resolveMediaUrl(bp.story_audio_url)} className="w-full" />
                {bp.story_audio_status !== "approved" && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      value={audioReviewNotes}
                      onChange={(e) => setAudioReviewNotes(e.target.value)}
                      placeholder="Optional editorial feedback for female anchor..."
                      className="flex-1 min-w-[200px] bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-xs text-white"
                    />
                    <button
                      onClick={() => reviewBreakingAudioMutation.mutate({ decision: "approved", auto_assemble: true })}
                      disabled={reviewBreakingAudioMutation.isPending}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase px-4 py-2"
                    >
                      Approve Audio &amp; Render Video
                    </button>
                    <button
                      onClick={() =>
                        reviewBreakingAudioMutation.mutate({ decision: "revision_requested", auto_assemble: false })
                      }
                      disabled={reviewBreakingAudioMutation.isPending}
                      className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-bold uppercase px-4 py-2"
                    >
                      Request Retake
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end bg-[#07111F] border border-[#1E324A] p-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">
                  Optional Reusable Intro Clip
                </label>
                <select
                  value={introClipId || bp.intro_library_audio_id || ""}
                  onChange={(e) => setIntroClipId(e.target.value)}
                  className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
                >
                  <option value="">None (Story Audio Only)</option>
                  {voiceLibrary.map((clip) => (
                    <option key={clip.id} value={clip.id}>
                      {clip.title} [{clip.category} • {clip.language}]
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">
                  Optional Reusable Closing Clip
                </label>
                <select
                  value={closingClipId || bp.closing_library_audio_id || ""}
                  onChange={(e) => setClosingClipId(e.target.value)}
                  className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-white"
                >
                  <option value="">None</option>
                  {voiceLibrary.map((clip) => (
                    <option key={clip.id} value={clip.id}>
                      {clip.title} [{clip.category} • {clip.language}]
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => attachLibraryMutation.mutate()}
                  className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] px-3 py-2 font-bold uppercase inline-flex items-center gap-1"
                >
                  <FileAudio className="w-3.5 h-3.5 text-[#F4C542]" /> Save Clips
                </button>
                <button
                  onClick={() => assembleBreakingMutation.mutate()}
                  disabled={assembleBreakingMutation.isPending || bp.story_audio_status !== "approved"}
                  className="bg-[#D71920] hover:bg-[#b5141a] disabled:opacity-40 text-white px-4 py-2 font-black uppercase inline-flex items-center gap-1.5"
                >
                  <Film className="w-3.5 h-3.5" /> Assemble 6-Scene Video
                </button>
              </div>
            </div>

            {bp.production_status === "VIDEO_RENDERING" && (
              <div className="bg-[#07111F] border border-[#F4C542]/50 p-4 space-y-2 text-xs">
                <div className="flex justify-between font-bold">
                  <span className="text-[#F4C542]">{bp.render_current_step || "Rendering broadcast video..."}</span>
                  <span className="font-mono-tech">{bp.render_progress_percent || 0}%</span>
                </div>
                <div className="h-2 bg-[#13263B] overflow-hidden">
                  <div
                    className="h-full bg-[#D71920] transition-all"
                    style={{ width: `${bp.render_progress_percent || 5}%` }}
                  />
                </div>
              </div>
            )}

            {bp.render_error_message && (
              <div className="bg-red-950/50 border border-red-700 p-3 text-xs text-red-200">
                Render error: {bp.render_error_message}
              </div>
            )}

            {bp.assembled_video_url && (
              <div className="space-y-2 bg-black border border-[#1E324A] p-4">
                <div className="flex items-center justify-between text-xs text-emerald-400 font-bold uppercase">
                  <span>Assembled 6-Scene Breaking News Broadcast ({bp.assembled_duration_sec || 0}s)</span>
                  {story.workflow_stage === "PUBLISHED" && (
                    <Link to={`/breaking-news/${story.id}`} className="text-[#F4C542] hover:underline">
                      View Live Public Video →
                    </Link>
                  )}
                </div>
                <video controls src={resolveMediaUrl(bp.assembled_video_url)} className="w-full max-h-96 bg-black" />
              </div>
            )}
          </div>
        );
      })()}

      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E324A] pb-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">AI-Prepared News Package</h2>
            <p className="text-xs text-[#E8EDF3]/70">
              {sc ? `Version ${sc.current_version_number} • Package Ready for Editor Review` : "No package generated yet"}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => genMutation.mutate()}
              className="bg-[#13263B] border border-[#243B55] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F4C542]" /> {sc ? "Regenerate AI Package" : "Prepare AI Package"}
            </button>
          </div>
        </div>

        {sc && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Main Headline</label>
                <input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">News Ticker</label>
                <input value={ticker} onChange={(e) => setTicker(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Secondary Headline</label>
              <input value={secondaryHeadline} onChange={(e) => setSecondaryHeadline(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Complete News Article</label>
              <textarea rows={4} value={fullArticle} onChange={(e) => setFullArticle(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Main Anchor Script</label>
                <textarea rows={4} value={anchor1} onChange={(e) => setAnchor1(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Co-Anchor Script</label>
                <textarea rows={4} value={anchor2} onChange={(e) => setAnchor2(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Field Reporter Script</label>
                <textarea rows={3} value={reporter} onChange={(e) => setReporter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Closing Statement</label>
                <textarea rows={3} value={closing} onChange={(e) => setClosing(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#07111F] border border-[#243B55] p-4 text-xs">
              <div className="space-y-1.5">
                <div className="font-black uppercase text-[#F4C542]">Newsroom Discussion &amp; Questions</div>
                <p><strong>Topic:</strong> {sc.newsroom_discussion?.topic}</p>
                <p><strong>Moderator:</strong> {sc.newsroom_discussion?.moderator_dialogue}</p>
                <p><strong>Panelist 1:</strong> {sc.newsroom_discussion?.panelist_1_dialogue}</p>
                <p><strong>Panelist 2:</strong> {sc.newsroom_discussion?.panelist_2_dialogue}</p>
              </div>
              <div className="space-y-2">
                <div className="font-black uppercase text-[#F4C542]">Discussion Questions &amp; Broadcast Graphics Text</div>
                <ul className="list-disc pl-4 space-y-1 text-[#E8EDF3]/80">
                  {sc.interview_questions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {(sc.broadcast_graphics_text || []).map((g, idx) => (
                    <span key={idx} className="bg-[#0D1B2A] border border-[#243B55] px-2 py-0.5 font-mono-tech text-[10px]">
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <button
                onClick={() => saveMutation.mutate()}
                className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-white text-xs font-bold uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save Edits
              </button>
              {story.workflow_stage !== "PUBLISHED" && (
                <button
                  onClick={() => approveAndPublishMutation.mutate()}
                  disabled={approveAndPublishMutation.isPending}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> APPROVE &amp; PUBLISH
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Internal Editorial Notes */}
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-5 space-y-3">
        <h3 className="text-xs font-black uppercase tracking-wider text-[#F4C542]">Internal Newsroom Notes</h3>
        <div className="space-y-2">
          {(story.comments || []).map((c) => (
            <div key={c.id} className="bg-[#07111F] border border-[#1E324A] p-3 text-xs text-[#E8EDF3]">
              {c.body}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add internal editorial note (hidden from submitter)..."
            className="flex-1 bg-[#07111F] border border-[#243B55] px-3 py-2 text-xs text-white"
          />
          <button
            onClick={() => commentText.trim() && commentMutation.mutate()}
            className="bg-[#13263B] border border-[#243B55] px-4 py-2 text-xs font-bold uppercase"
          >
            Post Note
          </button>
        </div>
      </div>
    </div>
  );
};

export const ProductionProjectPage: React.FC = () => {
  const { programmeId = "" } = useParams();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const { data: prog, isLoading } = useQuery({
    queryKey: ["programme", programmeId],
    queryFn: async () => (await api.get<Programme>(`/api/production/programmes/${programmeId}`)).data,
    refetchInterval: (query) => {
      const jobs = query.state.data?.render_jobs || [];
      return jobs.some((j) => j.status === "queued" || j.status === "processing") ? 2000 : false;
    },
  });

  const { data: presenters = [] } = useQuery({
    queryKey: ["available-presenters"],
    queryFn: async () => (await api.get<PresenterProfile[]>("/api/presenters?available_only=true&approved_only=true")).data,
  });

  const [segmentsDraft, setSegmentsDraft] = useState<ProgrammeSegment[]>([]);
  const [assignModalSeg, setAssignModalSeg] = useState<ProgrammeSegment | null>(null);
  const [selectedPresenterId, setSelectedPresenterId] = useState("");
  const [assignRole, setAssignRole] = useState("Main News Anchor");
  const [assignScript, setAssignScript] = useState("");
  const [assignNotes, setAssignNotes] = useState("");
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [renderProfile, setRenderProfile] = useState<"preview" | "broadcast_1080p">("preview");
  const [publishHeadline, setPublishHeadline] = useState("");
  const [publishDesc, setPublishDesc] = useState("");
  const [allowDownload, setAllowDownload] = useState(true);

  // Discussion panel state
  const [discTopic, setDiscTopic] = useState("");
  const [discMode, setDiscMode] = useState<"individual" | "group">("individual");
  const [modPresenterId, setModPresenterId] = useState("");
  const [p1PresenterId, setP1PresenterId] = useState("");
  const [p2PresenterId, setP2PresenterId] = useState("");

  useEffect(() => {
    if (prog) {
      setSegmentsDraft(prog.segments);
      setPublishHeadline((prev) => prev || prog.title);
      setPublishDesc((prev) => prev || prog.story?.incident_description || prog.title);
      setDiscTopic((prev) => prev || prog.discussion_session?.topic || prog.story?.latest_script?.newsroom_discussion?.topic || `Panel: ${prog.title}`);
    }
  }, [prog]);

  useEffect(() => {
    if (presenters.length > 0 && !selectedPresenterId) {
      setSelectedPresenterId(presenters[0].id);
      setModPresenterId(presenters[0].id);
      setP1PresenterId(presenters[Math.min(1, presenters.length - 1)].id);
      setP2PresenterId(presenters[Math.min(2, presenters.length - 1)].id);
    }
  }, [presenters, selectedPresenterId]);

  const saveSegmentsMutation = useMutation({
    mutationFn: async (items: ProgrammeSegment[]) =>
      api.put(`/api/production/programmes/${programmeId}/segments`, {
        segments: items.map((s, idx) => ({
          id: s.id,
          segment_type: s.segment_type,
          title: s.title,
          sequence_order: idx + 1,
          duration_sec: s.duration_sec,
          layout_mode: s.layout_mode,
          lower_third_title: s.lower_third_title,
          lower_third_subtitle: s.lower_third_subtitle,
          script_excerpt: s.script_excerpt,
          media_asset_id: s.media_asset_id,
          is_mandatory: s.is_mandatory,
          is_omitted: s.is_omitted,
          omission_reason: s.omission_reason,
        })),
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Segment sequence saved" });
      qc.invalidateQueries({ queryKey: ["programme", programmeId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Save failed", message: extractApiError(err) }),
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignModalSeg) return;
      return api.post(`/api/production/programmes/${programmeId}/assignments`, {
        segment_id: assignModalSeg.id,
        presenter_id: selectedPresenterId,
        role_name: assignRole,
        script_text: assignScript,
        recording_instructions: assignNotes,
        expected_duration_sec: assignModalSeg.duration_sec,
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "Presenter assigned and notified" });
      setAssignModalSeg(null);
      qc.invalidateQueries({ queryKey: ["programme", programmeId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Assignment failed", message: extractApiError(err) }),
  });

  const setupDiscussionMutation = useMutation({
    mutationFn: async () => {
      const disc = prog?.story?.latest_script?.newsroom_discussion;
      return api.put(`/api/production/programmes/${programmeId}/discussion`, {
        topic: discTopic,
        recording_mode: discMode,
        moderator_instructions: "Keep straight broadcast composure.",
        participants: [
          {
            presenter_id: modPresenterId,
            panel_role: "Moderator",
            speaking_order: 1,
            dialogue_prompt: disc?.moderator_dialogue || `Welcome to the FNN panel on ${discTopic}.`,
            questions_to_answer: prog?.story?.latest_script?.interview_questions || [],
            recording_instructions: `Mode: ${discMode}. Introduce panel clearly.`,
          },
          {
            presenter_id: p1PresenterId,
            panel_role: "Panelist 1",
            speaking_order: 2,
            dialogue_prompt: disc?.panelist_1_dialogue || "Offer sympathetic perspective based only on supplied facts.",
            questions_to_answer: [],
            recording_instructions: `Mode: ${discMode}.`,
          },
          {
            presenter_id: p2PresenterId,
            panel_role: "Panelist 2",
            speaking_order: 3,
            dialogue_prompt: disc?.panelist_2_dialogue || "Deliver deadpan comedic rebuttal.",
            questions_to_answer: [],
            recording_instructions: `Mode: ${discMode}.`,
          },
        ],
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "Discussion panel configured & presenters assigned" });
      qc.invalidateQueries({ queryKey: ["programme", programmeId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Panel setup failed", message: extractApiError(err) }),
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ recordingId, decision, notes }: { recordingId: string; decision: string; notes: string }) =>
      api.post(`/api/production/recordings/${recordingId}/review`, { decision, notes }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Recording review saved" });
      qc.invalidateQueries({ queryKey: ["programme", programmeId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Review failed", message: extractApiError(err) }),
  });

  const renderMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/production/programmes/${programmeId}/render`, { render_profile: renderProfile }),
    onSuccess: () => {
      pushToast({ type: "info", title: "FFmpeg broadcast render started" });
      qc.invalidateQueries({ queryKey: ["programme", programmeId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Cannot start render", message: extractApiError(err) }),
  });

  const publishMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/production/programmes/${programmeId}/publish`, {
        headline: publishHeadline,
        description: publishDesc,
        allow_download: allowDownload,
        is_featured: true,
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Broadcast approved and published live!" });
      qc.invalidateQueries({ queryKey: ["programme", programmeId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Publish failed", message: extractApiError(err) }),
  });

  const moveSegment = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= segmentsDraft.length) return;
    const copy = [...segmentsDraft];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    setSegmentsDraft(copy);
  };

  if (isLoading || !prog) {
    return <div className="p-8 text-sm text-[#E8EDF3]/70">Loading Editor Control Room...</div>;
  }

  const latestJob = prog.render_jobs[0];
  const latestCompletedJob = prog.render_jobs.find((j) => j.status === "completed" && j.output_url);

  return (
    <div className="space-y-8">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono-tech text-[#F4C542]">
            CONTROL ROOM • {prog.story?.case_code} • STATUS: {prog.status.toUpperCase()}
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">{prog.title}</h1>
        </div>
        {prog.final_broadcast && (
          <Link
            to={`/broadcasts/${prog.final_broadcast.slug}`}
            className="bg-emerald-700 text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
          >
            View Published Broadcast <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {prog.story?.timeline && <StageTimeline timeline={prog.story.timeline} />}

      {/* 1. Visual Segment Sequence Editor & Presenter Assignments */}
      <section className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E324A] pb-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">
              1. Programme Segment Sequencer & Presenter Assignments
            </h2>
            <p className="text-xs text-[#E8EDF3]/70 mt-0.5">
              Reorder segments, set durations/layouts, omit optional segments, or assign approved available presenters.
            </p>
          </div>
          <button
            onClick={() => saveSegmentsMutation.mutate(segmentsDraft)}
            disabled={saveSegmentsMutation.isPending}
            className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-xs font-bold uppercase px-4 py-2 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-[#F4C542]" /> Save Timeline Order
          </button>
        </div>

        <div className="space-y-3">
          {segmentsDraft.map((seg, idx) => {
            const isGraphic = ["channel_opening", "channel_closing", "media_insert"].includes(seg.segment_type);
            return (
              <div
                key={seg.id}
                className={`border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  seg.is_omitted ? "bg-[#07111F]/50 border-[#1A2D42] opacity-60" : "bg-[#07111F] border-[#243B55]"
                }`}
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-tech bg-[#D71920] text-white px-2 py-0.5 font-black">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-white">{seg.title}</span>
                    <span className="text-[#E8EDF3]/50 font-mono-tech uppercase">({seg.segment_type})</span>
                    {seg.is_omitted && (
                      <span className="bg-amber-950 text-amber-300 px-2 py-0.5 text-[10px] font-bold uppercase">
                        OMITTED
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 text-[#E8EDF3]/80">
                      Duration (s):
                      <input
                        type="number"
                        min={3}
                        max={600}
                        value={seg.duration_sec}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSegmentsDraft((prev) =>
                            prev.map((item) => (item.id === seg.id ? { ...item, duration_sec: val } : item))
                          );
                        }}
                        className="w-16 bg-[#0D1B2A] border border-[#243B55] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[#E8EDF3]/80">
                      Layout:
                      <select
                        value={seg.layout_mode}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSegmentsDraft((prev) =>
                            prev.map((item) => (item.id === seg.id ? { ...item, layout_mode: val } : item))
                          );
                        }}
                        className="bg-[#0D1B2A] border border-[#243B55] px-2 py-1 text-white"
                      >
                        <option value="presenter_full">Presenter Full</option>
                        <option value="pip_media">Picture-in-Picture Media</option>
                        <option value="fullscreen_media">Fullscreen Media</option>
                        <option value="split_panel">Panel Layout</option>
                        <option value="graphic_card">Broadcast Graphic Slate</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[#E8EDF3]/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={seg.is_omitted}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSegmentsDraft((prev) =>
                            prev.map((item) =>
                              item.id === seg.id
                                ? { ...item, is_omitted: checked, omission_reason: checked ? "Omitted by editor" : "" }
                                : item
                            )
                          );
                        }}
                      />
                      Omit Segment
                    </label>
                  </div>

                  {!isGraphic && !seg.is_omitted && (
                    <div className="text-xs text-[#E8EDF3]/80">
                      {seg.assignment ? (
                        <span>
                          Assigned: <strong className="text-[#F4C542]">{seg.assignment.presenter_name}</strong> ({seg.assignment.role_name}) —{" "}
                          <span className="uppercase font-bold text-emerald-300">{seg.assignment.status.replace(/_/g, " ")}</span>
                        </span>
                      ) : (
                        <span className="text-[#D71920] font-semibold">Unassigned — human presenter required before render</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button onClick={() => moveSegment(idx, -1)} className="p-2 border border-[#243B55] hover:bg-[#13263B]" title="Move up">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => moveSegment(idx, 1)} className="p-2 border border-[#243B55] hover:bg-[#13263B]" title="Move down">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {!isGraphic && !seg.is_omitted && (
                    <button
                      onClick={() => {
                        setAssignModalSeg(seg);
                        setAssignScript(seg.assignment?.script_text || seg.script_excerpt || prog.story?.latest_script?.anchor_1_dialogue || "");
                        setAssignRole(seg.assignment?.role_name || (seg.segment_type === "field_report" ? "Field Reporter" : "Main News Anchor"));
                        setAssignNotes(seg.assignment?.recording_instructions || "Record in 16:9 horizontal framing.");
                      }}
                      className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/50 text-[#F4C542] text-xs font-bold uppercase px-3 py-2 inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> {seg.assignment ? "Reassign" : "Assign Presenter"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Newsroom Discussion & Panel Manager */}
      <section className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
        <div className="border-b border-[#1E324A] pb-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542] inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4" /> 2. Multi-Person Newsroom Discussion & Panel Setup
          </h2>
          <p className="text-xs text-[#E8EDF3]/70 mt-0.5">
            Assign Moderator + Panelists using clearly ordered individual recordings or a shared group studio session.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Debate / Panel Topic</label>
            <input
              value={discTopic}
              onChange={(e) => setDiscTopic(e.target.value)}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Recording Approach</label>
            <select
              value={discMode}
              onChange={(e) => setDiscMode(e.target.value as "individual" | "group")}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
            >
              <option value="individual">Individual Sequential Recordings (Speaker-Ordered)</option>
              <option value="group">Shared Group Studio Recording</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Moderator</label>
            <select
              value={modPresenterId}
              onChange={(e) => setModPresenterId(e.target.value)}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white"
            >
              {presenters.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.primary_role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Panelist 1</label>
            <select
              value={p1PresenterId}
              onChange={(e) => setP1PresenterId(e.target.value)}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white"
            >
              {presenters.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.primary_role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold uppercase text-[#E8EDF3]/75 mb-1">Panelist 2</label>
            <select
              value={p2PresenterId}
              onChange={(e) => setP2PresenterId(e.target.value)}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white"
            >
              {presenters.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.primary_role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={() => setupDiscussionMutation.mutate()}
            disabled={presenters.length === 0 || setupDiscussionMutation.isPending}
            className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/50 text-[#F4C542] text-xs font-bold uppercase px-4 py-2"
          >
            Dispatch Panel Assignments
          </button>
        </div>
      </section>

      {/* 3. Submitted Presenter Recordings Review Deck */}
      <section className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542] border-b border-[#1E324A] pb-3">
          3. Human Presenter Recordings Review Deck
        </h2>

        <div className="space-y-4">
          {prog.segments
            .filter((s) => s.assignment && !s.is_omitted)
            .map((seg) => {
              const a = seg.assignment!;
              return (
                <div key={seg.id} className="bg-[#07111F] border border-[#243B55] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black uppercase text-[#F4C542]">{a.role_name}</span>
                      <h3 className="text-sm font-bold text-white">
                        {seg.title} — {a.presenter_name}
                      </h3>
                    </div>
                    <span className="text-xs font-mono-tech uppercase px-2 py-0.5 bg-[#0D1B2A] border border-[#243B55]">
                      {a.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  {a.recordings.length === 0 ? (
                    <p className="text-xs text-[#E8EDF3]/60">Awaiting human presenter recording from Studio A...</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {a.recordings.map((rec) => (
                        <div key={rec.id} className="bg-[#0D1B2A] border border-[#1E324A] p-3 space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono-tech font-bold">
                              Take v{rec.version_number} ({rec.source_mode})
                            </span>
                            <span className="uppercase font-bold text-[#F4C542]">{rec.status.replace(/_/g, " ")}</span>
                          </div>
                          <video controls src={resolveMediaUrl(rec.signed_url)} className="w-full aspect-video bg-black" />
                          <input
                            value={reviewNotesMap[rec.id] || ""}
                            onChange={(e) => setReviewNotesMap((prev) => ({ ...prev, [rec.id]: e.target.value }))}
                            placeholder="Editorial feedback or retake instructions..."
                            className="w-full bg-[#07111F] border border-[#243B55] px-2.5 py-1.5 text-xs text-white"
                          />
                          <div className="flex flex-wrap gap-2">
                            {rec.is_locked ? (
                              <button
                                onClick={() =>
                                  reviewMutation.mutate({
                                    recordingId: rec.id,
                                    decision: "reopened",
                                    notes: reviewNotesMap[rec.id] || "Reopened by editor",
                                  })
                                }
                                className="bg-amber-700 text-white text-[11px] font-bold uppercase px-3 py-1.5 inline-flex items-center gap-1"
                              >
                                <Unlock className="w-3 h-3" /> Reopen Locked Take
                              </button>
                            ) : (
                              <>
                                <button
                                  onClick={() =>
                                    reviewMutation.mutate({
                                      recordingId: rec.id,
                                      decision: "approved",
                                      notes: reviewNotesMap[rec.id] || "Approved for broadcast",
                                    })
                                  }
                                  className="bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold uppercase px-3 py-1.5 inline-flex items-center gap-1"
                                >
                                  <Lock className="w-3 h-3" /> Approve & Lock
                                </button>
                                <button
                                  onClick={() =>
                                    reviewMutation.mutate({
                                      recordingId: rec.id,
                                      decision: "revision_requested",
                                      notes: reviewNotesMap[rec.id] || "Please re-record with clearer delivery.",
                                    })
                                  }
                                  className="bg-[#D71920] text-white text-[11px] font-bold uppercase px-3 py-1.5 inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> Request Retake
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </section>

      {/* 4. Automated FFmpeg Video Production & Broadcast Publishing */}
      <section className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E324A] pb-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542] inline-flex items-center gap-2">
              <Film className="w-4 h-4" /> 4. FFmpeg Video Production & Final Broadcast Approval
            </h2>
            <p className="text-xs text-[#E8EDF3]/70 mt-0.5">
              Mandatory approved recordings: {prog.render_readiness.approved_count}/{prog.render_readiness.mandatory_count}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={renderProfile}
              onChange={(e) => setRenderProfile(e.target.value as "preview" | "broadcast_1080p")}
              className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-xs text-white"
            >
              <option value="preview">Preview Quality (1280×720)</option>
              <option value="broadcast_1080p">Full Broadcast (1920×1080)</option>
            </select>
            <button
              onClick={() => renderMutation.mutate()}
              disabled={!prog.render_readiness.ready || renderMutation.isPending}
              className="bg-[#D71920] hover:bg-[#b5141a] disabled:opacity-40 text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-white" /> Assemble Final Video
            </button>
          </div>
        </div>

        {!prog.render_readiness.ready && (
          <div className="bg-[#07111F] border-l-4 border-[#F4C542] p-4 text-xs space-y-1">
            <div className="font-bold text-[#F4C542] inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Rendering Blocked Until Mandatory Segments Are Approved
            </div>
            {prog.render_readiness.missing_segments.length > 0 && (
              <div>Unassigned: {prog.render_readiness.missing_segments.join(", ")}</div>
            )}
            {prog.render_readiness.pending_segments.length > 0 && (
              <div>Pending approval: {prog.render_readiness.pending_segments.join(", ")}</div>
            )}
          </div>
        )}

        {latestJob && (
          <div className="bg-[#07111F] border border-[#243B55] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono-tech font-bold">
                Render Job ({latestJob.render_profile}) — {latestJob.status.toUpperCase()}
              </span>
              <span className="font-mono-tech text-[#F4C542]">{latestJob.progress_percent}%</span>
            </div>
            <div className="w-full h-2 bg-[#0D1B2A]">
              <div
                className={`h-full transition-all ${
                  latestJob.status === "failed" ? "bg-[#D71920]" : "bg-emerald-500"
                }`}
                style={{ width: `${latestJob.progress_percent}%` }}
              />
            </div>
            <div className="text-xs text-[#E8EDF3]/80">{latestJob.current_step}</div>
            {latestJob.error_message && (
              <div className="text-xs text-[#D71920] bg-[#D71920]/10 p-2 border border-[#D71920]">
                {latestJob.error_message}
              </div>
            )}
          </div>
        )}

        {latestCompletedJob && latestCompletedJob.output_url && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            <div className="lg:col-span-7">
              <video controls src={resolveMediaUrl(latestCompletedJob.output_url)} className="w-full aspect-video bg-black border border-[#243B55]" />
            </div>
            <div className="lg:col-span-5 bg-[#07111F] border border-[#243B55] p-4 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-emerald-400">
                Final Editorial Approval & Publish
              </h3>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[#E8EDF3]/75 mb-1">Broadcast Headline</label>
                <input
                  value={publishHeadline}
                  onChange={(e) => setPublishHeadline(e.target.value)}
                  className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[#E8EDF3]/75 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={publishDesc}
                  onChange={(e) => setPublishDesc(e.target.value)}
                  className="w-full bg-[#0D1B2A] border border-[#243B55] px-3 py-2 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} />
                Allow viewers to download final MP4
              </label>
              <button
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
                className="w-full bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase py-3"
              >
                {publishMutation.isPending ? "Publishing..." : "Approve & Publish to FNN 24×7"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Presenter Assignment Modal */}
      {assignModalSeg && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-[#0D1B2A] border border-[#243B55] max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">Assign Presenter: {assignModalSeg.title}</h3>
            {presenters.length === 0 ? (
              <p className="text-xs text-[#D71920]">
                No approved & available presenters found. Approve a presenter in the Admin Console first.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Select Available Presenter</label>
                  <select
                    value={selectedPresenterId}
                    onChange={(e) => setSelectedPresenterId(e.target.value)}
                    className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
                  >
                    {presenters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name} — {p.primary_role}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Role Label</label>
                  <input
                    value={assignRole}
                    onChange={(e) => setAssignRole(e.target.value)}
                    className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Teleprompter Script</label>
                  <textarea
                    rows={4}
                    value={assignScript}
                    onChange={(e) => setAssignScript(e.target.value)}
                    className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Recording Instructions</label>
                  <input
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
                  />
                </div>
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setAssignModalSeg(null)} className="px-4 py-2 text-xs border border-white/20">
                Cancel
              </button>
              <button
                onClick={() => assignMutation.mutate()}
                disabled={presenters.length === 0 || assignMutation.isPending}
                className="px-4 py-2 text-xs font-black uppercase bg-[#D71920] text-white"
              >
                Confirm Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
