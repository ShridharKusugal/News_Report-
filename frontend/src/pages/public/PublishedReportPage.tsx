import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  MessageSquare,
  Share2,
  ShieldAlert,
  Trash2,
  Tv,
  UserCheck,
} from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { NewsStory } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { downloadBroadcastNewsCard } from "../../utils/newsCard";

interface EngagementState {
  reactions: Record<string, number>;
  my_reaction?: string | null;
  bookmarked: boolean;
  comments: { id: string; user_id: string; author_name: string; body: string; created_at: string }[];
}

export const PublishedReportPage: React.FC = () => {
  const { storyId = "" } = useParams();
  const { user, hasRole } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const [commentBody, setCommentBody] = useState("");

  const { data: story, isLoading, error } = useQuery({
    queryKey: ["public-report", storyId],
    queryFn: async () => (await api.get<NewsStory & { related_reports?: NewsStory[] }>(`/api/public/reports/${storyId}`)).data,
  });

  const { data: engagement } = useQuery({
    queryKey: ["story-engagement", storyId],
    queryFn: async () => (await api.get<EngagementState>(`/api/engagement/stories/${storyId}`)).data,
  });

  const reactMutation = useMutation({
    mutationFn: async (reaction_type: string) =>
      api.post(`/api/engagement/stories/${storyId}/react`, { reaction_type }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["story-engagement", storyId] }),
    onError: (err) => pushToast({ type: "error", title: "Sign in to react", message: extractApiError(err) }),
  });

  const bookmarkMutation = useMutation({
    mutationFn: async () => api.post(`/api/engagement/stories/${storyId}/bookmark`),
    onSuccess: (res) => {
      pushToast({ type: "success", title: res.data.bookmarked ? "Saved to Bookmarks" : "Removed from Bookmarks" });
      qc.invalidateQueries({ queryKey: ["story-engagement", storyId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Sign in to bookmark", message: extractApiError(err) }),
  });

  const commentMutation = useMutation({
    mutationFn: async () => api.post(`/api/engagement/stories/${storyId}/comments`, { body: commentBody }),
    onSuccess: () => {
      setCommentBody("");
      qc.invalidateQueries({ queryKey: ["story-engagement", storyId] });
      pushToast({ type: "success", title: "Comment posted" });
    },
    onError: (err) => pushToast({ type: "error", title: "Comment failed", message: extractApiError(err) }),
  });

  const hideCommentMutation = useMutation({
    mutationFn: async (cid: string) => api.delete(`/api/engagement/comments/${cid}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["story-engagement", storyId] }),
  });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      pushToast({ type: "success", title: "Link copied to clipboard" });
    } catch {
      pushToast({ type: "info", title: "Share URL", message: window.location.href });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-80 bg-white border border-[#DDDDDD] animate-pulse" />
      </div>
    );
  }

  if (error || !story) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-2xl font-black text-[#111111]">Published Report Not Found</h1>
        <p className="text-sm text-[#555555]">This report may still be awaiting editor approval.</p>
        <Link to="/" className="inline-block bg-[#D71920] text-white px-4 py-2 text-xs font-black uppercase">
          Return to SOCH TAK Home
        </Link>
      </div>
    );
  }

  const sc = story.latest_script;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="text-xs font-bold uppercase text-[#333333] hover:text-[#D71920] inline-flex items-center gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back to SOCH TAK Home
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => bookmarkMutation.mutate()}
            className={`border text-xs font-bold uppercase px-3 py-2 inline-flex items-center gap-1.5 ${
              engagement?.bookmarked
                ? "bg-[#101B2B] border-[#101B2B] text-[#F4C542]"
                : "bg-white border-[#CCCCCC] text-[#111111] hover:border-[#D71920]"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" /> {engagement?.bookmarked ? "Saved" : "Bookmark"}
          </button>
          <button
            onClick={handleShare}
            className="bg-white border border-[#CCCCCC] hover:border-[#D71920] text-[#111111] text-xs font-bold uppercase px-3 py-2 inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" /> Copy Link
          </button>
          <button
            onClick={() =>
              downloadBroadcastNewsCard({
                code: story.case_code,
                department: story.category_name,
                subjectName: story.friend_display_name,
                headline: sc?.headline || story.title || story.friend_display_name,
                summary: sc?.story_summary || story.incident_description,
              })
            }
            className="bg-[#101B2B] text-white text-xs font-bold uppercase px-3 py-2 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#F4C542]" /> Download News Card
          </button>
          {story.published_broadcast_slug && (
            <Link
              to={`/broadcasts/${story.published_broadcast_slug}`}
              className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
            >
              <Tv className="w-3.5 h-3.5" /> Watch Broadcast
            </Link>
          )}
        </div>
      </div>

      {/* Article Header */}
      <div className="bg-white border-t-4 border-[#D71920] border border-[#DDDDDD] p-6 sm:p-8 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-wider">
          <span className="bg-[#D71920] text-white px-2.5 py-1">{story.category_name}</span>
          <span className="bg-[#101B2B] text-[#F4C542] px-2.5 py-1 font-mono-tech">{story.case_code}</span>
          <span className="bg-emerald-700 text-white px-2.5 py-1 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> PUBLISHED
          </span>
          <span className="bg-[#F4C542] text-[#111111] px-2.5 py-1">FICTIONAL COMEDY</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-[#111111] leading-tight">
          {sc?.headline || story.title || `Report on ${story.friend_display_name}`}
        </h1>
        {sc?.secondary_headline && <p className="text-base text-[#444444] font-medium">{sc.secondary_headline}</p>}

        <div className="flex flex-wrap items-center gap-5 text-xs text-[#555555] pt-2 border-t border-[#EEEEEE]">
          <span className="inline-flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-[#D71920]" />
            Approved &amp; Published by <strong className="text-[#111111]">{story.published_by_name || "Senior Newsroom Editor"}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono-tech">
            <Calendar className="w-3.5 h-3.5" />
            {story.published_at ? new Date(story.published_at).toLocaleString() : new Date(story.created_at).toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tech">
            <Eye className="w-3.5 h-3.5" /> {(story as { view_count?: number }).view_count ?? 1} views
          </span>
        </div>

        <div className="bg-[#FFF8E1] border-l-4 border-[#F4C542] p-3 text-xs text-[#333333] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#D71920] shrink-0" />
          <span>
            SOCH TAK FICTIONAL COMEDY REPORT — Based on user-submitted friendship story. Not factual news or genuine emergency coverage.
          </span>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          {story.media_items.length > 0 && (
            <div className="bg-white border border-[#DDDDDD] p-5 space-y-3">
              <h2 className="text-xs font-black uppercase tracking-widest text-[#D71920]">Submitted Photos &amp; Videos</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {story.media_items.map((m) => (
                  <div key={m.id} className="bg-[#101B2B] overflow-hidden border border-[#CCCCCC]">
                    {m.media_type === "image" ? (
                      <img src={resolveMediaUrl(m.signed_url)} alt={m.original_filename} className="w-full max-h-80 object-cover" />
                    ) : (
                      <video controls src={resolveMediaUrl(m.signed_url)} className="w-full max-h-80 bg-black" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#DDDDDD] p-6 space-y-4 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-widest text-[#D71920] border-b border-[#EEEEEE] pb-2">
              Complete News Article
            </h2>
            <p className="text-base text-[#222222] leading-relaxed whitespace-pre-line">
              {sc?.full_article || sc?.story_summary || story.incident_description}
            </p>
            {sc?.breaking_ticker && (
              <div className="bg-[#101B2B] text-[#F4C542] p-3 text-xs font-mono-tech">
                TICKER: {sc.breaking_ticker}
              </div>
            )}

            {/* Reader Reactions */}
            <div className="pt-4 border-t border-[#EEEEEE] flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase text-[#555555] mr-2">Reactions:</span>
              {[
                { key: "funny", label: "😂 Funny" },
                { key: "relatable", label: "🤝 Relatable" },
                { key: "shocking", label: "😲 Dramatic" },
                { key: "iconic", label: "🏆 Iconic" },
              ].map((r) => {
                const active = engagement?.my_reaction === r.key;
                const count = engagement?.reactions?.[r.key] ?? 0;
                return (
                  <button
                    key={r.key}
                    onClick={() => reactMutation.mutate(r.key)}
                    className={`px-3 py-1.5 text-xs font-bold border transition ${
                      active
                        ? "bg-[#D71920] border-[#D71920] text-white"
                        : "bg-[#F2F2F2] border-[#CCCCCC] text-[#111111] hover:border-[#D71920]"
                    }`}
                  >
                    {r.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Human Broadcast Status / Scripts */}
          {!story.published_broadcast_slug && (
            <div className="bg-[#101B2B] text-white p-5 border-l-4 border-[#F4C542] flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-black uppercase text-[#F4C542]">SOCH TAK Studio A Status</div>
                <p className="text-sm font-bold mt-0.5">Broadcast recording coming soon.</p>
                <p className="text-xs text-white/70">Human anchors and reporters record their segments separately from article publication.</p>
              </div>
              <Tv className="w-8 h-8 text-[#D71920] shrink-0" />
            </div>
          )}

          {sc && (
            <div className="bg-white border border-[#DDDDDD] p-6 space-y-4 shadow-sm">
              <h2 className="text-xs font-black uppercase tracking-widest text-[#101B2B] border-b border-[#EEEEEE] pb-2">
                Broadcast Scripts (For Real Human Presenters)
              </h2>
              <div className="space-y-3 text-sm">
                <div className="bg-[#F8F8F8] border-l-4 border-[#D71920] p-4">
                  <div className="text-[11px] font-black uppercase text-[#D71920] mb-1">Main Anchor</div>
                  <p className="text-[#222222]">{sc.anchor_1_dialogue}</p>
                </div>
                <div className="bg-[#F8F8F8] border-l-4 border-[#101B2B] p-4">
                  <div className="text-[11px] font-black uppercase text-[#101B2B] mb-1">Co-Anchor</div>
                  <p className="text-[#222222]">{sc.anchor_2_dialogue}</p>
                </div>
                <div className="bg-[#F8F8F8] border-l-4 border-[#F4C542] p-4">
                  <div className="text-[11px] font-black uppercase text-[#B45309] mb-1">Field Reporter</div>
                  <p className="text-[#222222]">{sc.reporter_dialogue}</p>
                </div>
              </div>
            </div>
          )}

          {/* Comments */}
          <div className="bg-white border border-[#DDDDDD] p-6 space-y-4 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-widest text-[#101B2B] inline-flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[#D71920]" /> Reader Comments ({engagement?.comments.length || 0})
            </h2>
            {user ? (
              <div className="flex gap-2">
                <input
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Share a friendly comment..."
                  className="flex-1 bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-xs text-[#111111]"
                />
                <button
                  onClick={() => commentBody.trim() && commentMutation.mutate()}
                  disabled={commentMutation.isPending}
                  className="bg-[#D71920] text-white text-xs font-black uppercase px-4"
                >
                  Post
                </button>
              </div>
            ) : (
              <div className="text-xs text-[#555555]">
                <Link to="/login" className="text-[#D71920] font-bold hover:underline">Sign in</Link> to post a comment.
              </div>
            )}

            <div className="divide-y divide-[#EEEEEE]">
              {(engagement?.comments || []).map((c) => (
                <div key={c.id} className="py-3 flex justify-between gap-3 text-xs">
                  <div>
                    <span className="font-bold text-[#111111]">{c.author_name}</span>
                    <span className="text-[#777777] ml-2">{new Date(c.created_at).toLocaleString()}</span>
                    <p className="text-[#333333] mt-1">{c.body}</p>
                  </div>
                  {hasRole("editor") && (
                    <button
                      onClick={() => hideCommentMutation.mutate(c.id)}
                      className="text-[#D71920] hover:text-[#A80F17] shrink-0"
                      title="Moderate comment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sidebar: Discussion & Related Articles */}
        <aside className="lg:col-span-4 space-y-6">
          {sc && (
            <div className="bg-white border border-[#DDDDDD] p-5 space-y-3 shadow-sm">
              <h2 className="text-xs font-black uppercase tracking-widest text-[#D71920] border-b border-[#EEEEEE] pb-2">
                Newsroom Discussion
              </h2>
              <div className="text-xs font-bold text-[#111111]">{sc.newsroom_discussion?.topic}</div>
              <div className="space-y-2 text-xs text-[#333333]">
                <p><strong>Moderator:</strong> {sc.newsroom_discussion?.moderator_dialogue}</p>
                <p><strong>Panelist 1:</strong> {sc.newsroom_discussion?.panelist_1_dialogue}</p>
                <p><strong>Panelist 2:</strong> {sc.newsroom_discussion?.panelist_2_dialogue}</p>
              </div>
            </div>
          )}

          {story.related_reports && story.related_reports.length > 0 && (
            <div className="bg-white border border-[#DDDDDD] p-5 space-y-3 shadow-sm">
              <h2 className="text-xs font-black uppercase tracking-widest text-[#101B2B] border-b border-[#EEEEEE] pb-2">
                Related SOCH TAK Articles
              </h2>
              <div className="divide-y divide-[#EEEEEE]">
                {story.related_reports.map((r) => (
                  <Link key={r.id} to={`/reports/${r.id}`} className="py-2.5 first:pt-0 block group">
                    <div className="text-[10px] font-bold uppercase text-[#D71920]">{r.category_name}</div>
                    <div className="text-xs font-extrabold text-[#111111] group-hover:text-[#D71920] mt-0.5">
                      {r.latest_script?.headline || r.title}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
