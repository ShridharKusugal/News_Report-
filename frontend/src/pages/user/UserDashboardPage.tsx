import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FilePlus2, ArrowRight, Film, Clock, CheckCircle2 } from "lucide-react";
import { api } from "../../services/api";
import { FinalBroadcast, NewsStory } from "../../types";
import { useAuth } from "../../hooks/useAuth";

export const UserDashboardPage: React.FC = () => {
  const { user } = useAuth();

  const { data: stories = [], isLoading } = useQuery({
    queryKey: ["my-stories"],
    queryFn: async () => (await api.get<NewsStory[]>("/api/stories?scope=mine")).data,
  });

  const { data: published = [] } = useQuery({
    queryKey: ["public-broadcasts-all"],
    queryFn: async () => (await api.get<FinalBroadcast[]>("/api/public/broadcasts")).data,
  });

  const { data: bookmarks = [] } = useQuery({
    queryKey: ["my-bookmarks"],
    queryFn: async () => (await api.get<NewsStory[]>("/api/engagement/bookmarks")).data,
  });

  return (
    <div className="space-y-8">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">Citizen News Desk</div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Welcome, {user?.full_name}</h1>
          <p className="text-sm text-[#E8EDF3]/75 mt-1">
            Submit funny friendship incidents, review generated scripts, and track human presenter production.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/breaking-news/submit"
            className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase tracking-wider px-4 py-3 inline-flex items-center gap-2"
          >
            <FilePlus2 className="w-4 h-4" /> Submit Breaking News
          </Link>
          <Link
            to="/dashboard/submit"
            className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-white text-xs font-black uppercase tracking-wider px-4 py-3 inline-flex items-center gap-2"
          >
            <FilePlus2 className="w-4 h-4" /> Submit Story
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-4">
          <div className="text-xs uppercase tracking-wider text-[#E8EDF3]/60">My Submissions</div>
          <div className="text-2xl font-black font-mono-tech mt-1">{stories.length}</div>
        </div>
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-4">
          <div className="text-xs uppercase tracking-wider text-[#E8EDF3]/60">Awaiting Editor Publish</div>
          <div className="text-2xl font-black font-mono-tech text-[#F4C542] mt-1">
            {stories.filter((s) => (s.timeline?.current_stage || s.workflow_stage) !== "PUBLISHED").length}
          </div>
        </div>
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-4">
          <div className="text-xs uppercase tracking-wider text-[#E8EDF3]/60">Published Reports</div>
          <div className="text-2xl font-black font-mono-tech text-emerald-400 mt-1">
            {stories.filter((s) => (s.timeline?.current_stage || s.workflow_stage) === "PUBLISHED").length}
          </div>
        </div>
      </div>

      {/* Stories list */}
      <div className="bg-[#0D1B2A] border border-[#1E324A]">
        <div className="px-5 py-3.5 border-b border-[#1E324A] flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-white">My Submitted Stories</h2>
          <span className="text-xs text-[#E8EDF3]/60">{stories.length} stories</span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-[#E8EDF3]/60">Loading stories...</div>
        ) : stories.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#E8EDF3]/75">You haven’t submitted a friendship incident yet.</p>
            <Link
              to="/dashboard/submit"
              className="inline-block bg-[#D71920] text-white text-xs font-bold uppercase px-4 py-2.5"
            >
              Submit Your First Story
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[#1A2D42]">
            {stories.map((st) => (
              <Link
                key={st.id}
                to={`/dashboard/stories/${st.id}`}
                className="p-5 hover:bg-[#13263B] transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 block"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tech">
                    <span className="bg-[#07111F] border border-[#243B55] px-2 py-0.5 text-[#F4C542] font-bold">
                      {st.case_code}
                    </span>
                    <span className="text-[#E8EDF3]/70 uppercase">{st.category_name}</span>
                    <span className="text-[#E8EDF3]/50">• Subject: {st.friend_display_name}</span>
                  </div>
                  <h3 className="text-base font-bold text-white">
                    {st.latest_script?.headline || st.title || st.incident_description.slice(0, 75)}
                  </h3>
                  <div className="flex items-center gap-4 text-xs text-[#E8EDF3]/70">
                    <span className="inline-flex items-center gap-1">
                      {st.workflow_stage === "published" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-[#F4C542]" />
                      )}
                      {st.timeline?.current_stage_label || st.workflow_stage}
                    </span>
                    <span>{st.timeline?.progress_percent ?? 0}% complete</span>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#F4C542] inline-flex items-center gap-1 shrink-0">
                  Open Production File <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Saved Bookmarks */}
      {bookmarks.length > 0 && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-5 space-y-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">
            Saved Bookmarks ({bookmarks.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {bookmarks.map((bm) => (
              <Link
                key={bm.id}
                to={`/reports/${bm.id}`}
                className="bg-[#07111F] border border-[#1E324A] hover:border-[#F4C542] p-4 space-y-1"
              >
                <div className="text-[10px] font-mono-tech text-[#D71920] font-bold">{bm.case_code}</div>
                <div className="text-sm font-bold text-white line-clamp-2">
                  {bm.latest_script?.headline || bm.title || bm.friend_display_name}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Published broadcasts quick shelf */}
      {published.length > 0 && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-white inline-flex items-center gap-2">
              <Film className="w-4 h-4 text-[#D71920]" /> Latest Network Broadcasts
            </h2>
            <Link to="/" className="text-xs text-[#F4C542] hover:underline">
              Browse All
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {published.slice(0, 3).map((b) => (
              <Link
                key={b.id}
                to={`/broadcasts/${b.slug}`}
                className="bg-[#07111F] border border-[#1E324A] hover:border-[#F4C542] p-4 space-y-1.5"
              >
                <div className="text-[10px] font-bold uppercase text-[#D71920]">{b.category_name}</div>
                <div className="text-sm font-bold text-white line-clamp-2">{b.headline}</div>
                <div className="text-[11px] text-[#E8EDF3]/60">{b.view_count} views • {b.download_count} downloads</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
