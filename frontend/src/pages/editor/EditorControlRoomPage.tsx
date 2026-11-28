import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, Video, ExternalLink } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { NewsStory, Programme } from "../../types";
import { useToast } from "../../hooks/useToast";

export const EditorControlRoomPage: React.FC = () => {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const [filterDept, setFilterDept] = useState("all");
  const [filterStage, setFilterStage] = useState("all");

  const { data: stories = [], isLoading } = useQuery({
    queryKey: ["editor-stories"],
    queryFn: async () => (await api.get<NewsStory[]>("/api/production/stories")).data,
  });

  const approveAndPublishMutation = useMutation({
    mutationFn: async (storyId: string) =>
      (await api.post<NewsStory>(`/api/stories/${storyId}/approve-and-publish`)).data,
    onSuccess: (publishedStory) => {
      pushToast({
        type: "success",
        title: `Published ${publishedStory.case_code} Live!`,
        message: "Story is now visible on the FNN 24×7 public website and submitter was notified.",
      });
      qc.invalidateQueries({ queryKey: ["editor-stories"] });
      qc.invalidateQueries({ queryKey: ["public-homepage"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Publish failed", message: extractApiError(err) }),
  });

  const initProgMutation = useMutation({
    mutationFn: async (storyId: string) =>
      (await api.post<Programme>(`/api/production/stories/${storyId}/programme`)).data,
    onSuccess: (prog) => {
      navigate(`/editor/programmes/${prog.id}`);
    },
    onError: (err) => pushToast({ type: "error", title: "Cannot open video studio", message: extractApiError(err) }),
  });

  const filtered = stories.filter((s) => {
    const deptOk = filterDept === "all" || s.department === filterDept;
    const stageOk = filterStage === "all" || (s.timeline?.current_stage || s.workflow_stage) === filterStage;
    return deptOk && stageOk;
  });

  const readyCount = stories.filter((s) => (s.timeline?.current_stage || s.workflow_stage) === "READY_FOR_REVIEW").length;
  const publishedCount = stories.filter((s) => (s.timeline?.current_stage || s.workflow_stage) === "PUBLISHED").length;

  return (
    <div className="space-y-6">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest text-emerald-400">
            Senior Newsroom Editor Dashboard
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Editor Control Room</h1>
          <p className="text-sm text-[#E8EDF3]/75 mt-1">
            3-Step Instant Publishing: Review the AI-prepared news package and click{" "}
            <strong className="text-white">APPROVE &amp; PUBLISH</strong> to go live immediately. Human video recording
            can follow separately anytime.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value)}
            className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-xs font-bold uppercase text-white"
          >
            <option value="all">All Stages ({stories.length})</option>
            <option value="READY_FOR_REVIEW">Ready for Review ({readyCount})</option>
            <option value="PUBLISHED">Published ({publishedCount})</option>
            <option value="SUBMITTED">Submitted</option>
          </select>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="bg-[#07111F] border border-[#243B55] px-3 py-2 text-xs font-bold uppercase text-white"
          >
            <option value="all">All Departments</option>
            <option value="breaking_news">Breaking News</option>
            <option value="investigation">Investigation</option>
            <option value="sports">Sports</option>
            <option value="entertainment">Entertainment</option>
            <option value="weather">Friendship Weather</option>
            <option value="debate">Debate &amp; Panel</option>
            <option value="special_reports">Special Reports</option>
          </select>
        </div>
      </div>

      <div className="bg-[#0D1B2A] border border-[#1E324A]">
        <div className="px-5 py-3.5 border-b border-[#1E324A] flex items-center justify-between text-xs font-bold uppercase tracking-wider">
          <span>Newsroom Queue ({filtered.length})</span>
          <span className="text-[#F4C542]">
            {readyCount} Ready to Approve &amp; Publish • {publishedCount} Live
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-[#E8EDF3]/60">Loading newsroom queue...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#E8EDF3]/60">No stories match your filter.</div>
        ) : (
          <div className="divide-y divide-[#1A2D42]">
            {filtered.map((st) => {
              const stage = st.timeline?.current_stage || st.workflow_stage;
              const isPublished = stage === "PUBLISHED";
              return (
                <div
                  key={st.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#102236] transition"
                >
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tech">
                      <span className="bg-[#D71920] text-white px-2 py-0.5 font-black">{st.case_code}</span>
                      <span className="text-[#F4C542] uppercase">{st.category_name}</span>
                      <span className="text-[#E8EDF3]/60">• Subject: {st.friend_display_name}</span>
                      <span
                        className={`px-2 py-0.5 font-bold uppercase border ${
                          isPublished
                            ? "bg-emerald-950/60 border-emerald-600 text-emerald-300"
                            : "bg-amber-950/50 border-[#F4C542] text-[#F4C542]"
                        }`}
                      >
                        {stage}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white">
                      {st.latest_script?.headline || st.title || st.incident_description.slice(0, 80)}
                    </h3>
                    <p className="text-xs text-[#E8EDF3]/75 line-clamp-2">
                      {st.latest_script?.full_article || st.latest_script?.story_summary || st.incident_description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isPublished ? (
                      <button
                        onClick={() => approveAndPublishMutation.mutate(st.id)}
                        disabled={approveAndPublishMutation.isPending}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider px-4 py-2.5 inline-flex items-center gap-1.5 shadow-lg"
                      >
                        <CheckCircle2 className="w-4 h-4" /> APPROVE &amp; PUBLISH
                      </button>
                    ) : (
                      <Link
                        to={`/reports/${st.id}`}
                        className="bg-[#13263B] hover:bg-[#1A334E] border border-emerald-600/60 text-emerald-300 text-xs font-bold uppercase px-3.5 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View Live Report
                      </Link>
                    )}

                    <Link
                      to={`/editor/stories/${st.id}`}
                      className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-xs font-bold uppercase px-3.5 py-2.5 inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#F4C542]" /> Review AI Package
                    </Link>

                    {st.programme_id ? (
                      <Link
                        to={`/editor/programmes/${st.programme_id}`}
                        className="bg-[#07111F] hover:bg-[#13263B] border border-[#243B55] text-white text-xs font-bold uppercase px-3.5 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <Video className="w-3.5 h-3.5 text-[#D71920]" /> Video Studio
                      </Link>
                    ) : (
                      <button
                        onClick={() => initProgMutation.mutate(st.id)}
                        disabled={!st.latest_script || initProgMutation.isPending}
                        className="bg-[#07111F] hover:bg-[#13263B] border border-[#243B55] disabled:opacity-40 text-[#E8EDF3]/85 text-xs font-bold uppercase px-3.5 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <Video className="w-3.5 h-3.5 text-[#D71920]" /> Optional Video
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
