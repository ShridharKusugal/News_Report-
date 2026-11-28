import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Save, Trash2, CheckCircle2, ExternalLink } from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { NewsStory } from "../../types";
import { StageTimeline } from "../../components/StageTimeline";
import { useToast } from "../../hooks/useToast";

export const StoryDetailPage: React.FC = () => {
  const { storyId = "" } = useParams();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const { data: story, isLoading } = useQuery({
    queryKey: ["story", storyId],
    queryFn: async () => (await api.get<NewsStory>(`/api/stories/${storyId}`)).data,
  });

  const [headline, setHeadline] = useState("");
  const [secondaryHeadline, setSecondaryHeadline] = useState("");
  const [storySummary, setStorySummary] = useState("");
  const [anchor1, setAnchor1] = useState("");
  const [anchor2, setAnchor2] = useState("");
  const [reporterLine, setReporterLine] = useState("");
  const [closing, setClosing] = useState("");
  const [ticker, setTicker] = useState("");

  useEffect(() => {
    const sc = story?.latest_script;
    if (sc) {
      setHeadline(sc.headline);
      setSecondaryHeadline(sc.secondary_headline);
      setStorySummary(sc.story_summary);
      setAnchor1(sc.anchor_1_dialogue);
      setAnchor2(sc.anchor_2_dialogue);
      setReporterLine(sc.reporter_dialogue);
      setClosing(sc.closing_statement);
      setTicker(sc.breaking_ticker);
    }
  }, [story?.latest_script]);

  const generateMutation = useMutation({
    mutationFn: async () => api.post(`/api/stories/${storyId}/generate-script`),
    onSuccess: () => {
      pushToast({ type: "success", title: "Editorial Script Generated" });
      qc.invalidateQueries({ queryKey: ["story", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Generation failed", message: extractApiError(err) }),
  });

  const saveScriptMutation = useMutation({
    mutationFn: async () => {
      const sc = story?.latest_script;
      if (!sc) return;
      return api.put(`/api/stories/${storyId}/script`, {
        headline,
        secondary_headline: secondaryHeadline,
        category_label: sc.category_label,
        story_summary: storySummary,
        anchor_1_dialogue: anchor1,
        anchor_2_dialogue: anchor2,
        reporter_dialogue: reporterLine,
        newsroom_discussion: sc.newsroom_discussion,
        interview_questions: sc.interview_questions,
        panelist_talking_points: sc.panelist_talking_points,
        closing_statement: closing,
        lower_third_captions: sc.lower_third_captions,
        breaking_ticker: ticker,
        video_segment_descriptions: sc.video_segment_descriptions,
        suggested_programme_sequence: sc.suggested_programme_sequence,
        fact_vs_comedy_note: sc.fact_vs_comedy_note,
        change_summary: "Updated by story submitter",
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "Script changes saved" });
      qc.invalidateQueries({ queryKey: ["story", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Save failed", message: extractApiError(err) }),
  });

  const deleteMediaMutation = useMutation({
    mutationFn: async (mediaId: string) => api.delete(`/api/stories/${storyId}/media/${mediaId}`),
    onSuccess: () => {
      pushToast({ type: "info", title: "Media removed" });
      qc.invalidateQueries({ queryKey: ["story", storyId] });
    },
  });

  if (isLoading || !story) {
    return <div className="p-8 text-sm text-[#E8EDF3]/70">Loading story dossier...</div>;
  }

  const sc = story.latest_script;
  const isApproved = sc?.status === "approved";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E324A] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono-tech text-[#F4C542]">
            <span className="bg-[#D71920] text-white px-2 py-0.5 font-black">{story.case_code}</span>
            <span>{story.category_name.toUpperCase()}</span>
            <span>• Subject: {story.friend_display_name}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-2">
            {sc?.headline || story.title || `Incident Report: ${story.friend_display_name}`}
          </h1>
          <p className="text-sm text-[#E8EDF3]/80 mt-2 max-w-3xl">{story.incident_description}</p>
        </div>

        {story.workflow_stage === "PUBLISHED" && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/reports/${story.id}`}
              className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> View Published Report <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {story.published_broadcast_slug && (
              <Link
                to={`/broadcasts/${story.published_broadcast_slug}`}
                className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
              >
                Watch Video Broadcast <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>

      {story.breaking_package && (
        <div className="bg-[#0D1B2A] border-l-4 border-[#D71920] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#E8EDF3]">
          <div>
            <div className="font-black uppercase text-[#D71920]">
              Breaking News Video Broadcast • {story.breaking_package.production_status}
            </div>
            {!story.breaking_package.has_genuine_human_audio ? (
              <p className="mt-1 text-amber-200 font-bold">Female Anchor Voice Recording Pending.</p>
            ) : story.breaking_package.production_status === "VIDEO_RENDERING" ? (
              <p className="mt-1">
                {story.breaking_package.render_current_step || "Rendering 6-scene video..."}{" "}
                ({story.breaking_package.render_progress_percent || 0}%)
              </p>
            ) : (
              <p className="mt-1">
                Genuine female anchor voice ({story.breaking_package.story_audio_status}) attached.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/breaking-news/studio/${story.id}`}
              className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-[#F4C542] font-black uppercase px-4 py-2"
            >
              Open Production Studio →
            </Link>
            {story.workflow_stage === "PUBLISHED" && story.breaking_package.assembled_video_url && (
              <Link
                to={`/breaking-news/${story.id}`}
                className="bg-[#D71920] hover:bg-[#b5141a] text-white font-black uppercase px-4 py-2"
              >
                Watch Breaking Video →
              </Link>
            )}
          </div>
        </div>
      )}

      {story.workflow_stage === "READY_FOR_REVIEW" && (
        <div className="bg-[#0D1B2A] border-l-4 border-[#F4C542] p-4 text-xs text-[#E8EDF3]">
          <strong className="text-[#F4C542]">Step 2 Complete (READY FOR REVIEW):</strong> AI has prepared the complete
          news package below. Your Senior Newsroom Editor can now review and click <strong>APPROVE &amp; PUBLISH</strong>{" "}
          to make this report live immediately—no presenter video or secondary approval is required before publishing.
        </div>
      )}

      {story.workflow_stage === "PUBLISHED" && (
        <div className="bg-emerald-950/40 border-l-4 border-emerald-500 p-4 text-xs text-emerald-100">
          <strong>Published on FNN 24×7</strong>
          {story.published_by_name ? ` by ${story.published_by_name}` : ""}
          {story.published_at ? ` on ${new Date(story.published_at).toLocaleString()}` : ""}.
        </div>
      )}

      {story.timeline && <StageTimeline timeline={story.timeline} />}

      {/* Uploaded Media */}
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-5 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">
          Submitted Evidence Media ({story.media_items.length})
        </h2>
        {story.media_items.length === 0 ? (
          <p className="text-xs text-[#E8EDF3]/60">No photos or videos attached to this submission.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {story.media_items.map((m) => (
              <div key={m.id} className="bg-[#07111F] border border-[#243B55] overflow-hidden">
                {m.media_type === "image" ? (
                  <img src={resolveMediaUrl(m.signed_url)} alt={m.original_filename} className="w-full h-40 object-cover" />
                ) : (
                  <video controls src={resolveMediaUrl(m.signed_url)} className="w-full h-40 bg-black" />
                )}
                <div className="p-2.5 flex items-center justify-between text-xs">
                  <span className="truncate text-[#E8EDF3]/80">{m.original_filename}</span>
                  {!isApproved && (
                    <button
                      onClick={() => deleteMediaMutation.mutate(m.id)}
                      className="text-[#D71920] hover:text-red-400 p-1"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Script Section */}
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E324A] pb-4">
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-[#F4C542]">
              AI-Assisted Newsroom Script
            </div>
            <p className="text-xs text-[#E8EDF3]/70 mt-0.5">
              {sc
                ? `Version ${sc.current_version_number} • Status: ${sc.status.toUpperCase()} • Engine: ${sc.ai_provider}`
                : "Generate a structured television script based strictly on your incident description."}
            </p>
          </div>
          {!isApproved && (
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/50 text-[#F4C542] text-xs font-bold uppercase px-4 py-2 inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {generateMutation.isPending ? "Drafting..." : sc ? "Regenerate Draft" : "Generate AI Script"}
            </button>
          )}
        </div>

        {sc && (
          <div className="space-y-4">
            <div className="bg-[#07111F] border-l-2 border-[#F4C542] p-3 text-xs text-[#E8EDF3]/80">
              {sc.fact_vs_comedy_note}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Headline</label>
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  disabled={isApproved}
                  className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Breaking Ticker</label>
                <input
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value)}
                  disabled={isApproved}
                  className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Secondary Headline</label>
              <input
                value={secondaryHeadline}
                onChange={(e) => setSecondaryHeadline(e.target.value)}
                disabled={isApproved}
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Story Summary</label>
              <textarea
                rows={2}
                value={storySummary}
                onChange={(e) => setStorySummary(e.target.value)}
                disabled={isApproved}
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Anchor 1 Dialogue</label>
                <textarea
                  rows={4}
                  value={anchor1}
                  onChange={(e) => setAnchor1(e.target.value)}
                  disabled={isApproved}
                  className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Anchor 2 Dialogue</label>
                <textarea
                  rows={4}
                  value={anchor2}
                  onChange={(e) => setAnchor2(e.target.value)}
                  disabled={isApproved}
                  className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Field Reporter Dialogue</label>
                <textarea
                  rows={3}
                  value={reporterLine}
                  onChange={(e) => setReporterLine(e.target.value)}
                  disabled={isApproved}
                  className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#E8EDF3]/75 mb-1">Closing Statement</label>
                <textarea
                  rows={3}
                  value={closing}
                  onChange={(e) => setClosing(e.target.value)}
                  disabled={isApproved}
                  className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
            </div>

            {!isApproved ? (
              <div className="flex justify-end">
                <button
                  onClick={() => saveScriptMutation.mutate()}
                  disabled={saveScriptMutation.isPending}
                  className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
                >
                  <Save className="w-4 h-4" /> Save Script Draft
                </button>
              </div>
            ) : (
              <div className="text-xs text-emerald-300 font-semibold">
                Script approved by Newsroom Editor and queued for real human presenter recording.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
