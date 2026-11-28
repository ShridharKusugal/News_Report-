import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Edit3,
  RefreshCw,
  UserPlus,
  Video,
  Tv,
  Save,
  ShieldAlert,
  Radio,
  MessageSquare,
  CheckCircle2,
  Share2,
  Download,
} from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { IndividualNewsItem, PresenterProfile } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { downloadBroadcastNewsCard } from "../../utils/newsCard";

export const IndividualReportPage: React.FC = () => {
  const { newsId = "" } = useParams();
  const { hasRole } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const isEditor = hasRole("editor");
  const isPresenter = hasRole("presenter");

  const { data: report, isLoading } = useQuery({
    queryKey: ["individual-news-item", newsId],
    queryFn: async () => (await api.get<IndividualNewsItem>(`/api/individual-news/${newsId}`)).data,
  });

  const { data: presenters = [] } = useQuery({
    queryKey: ["available-presenters"],
    queryFn: async () => (await api.get<PresenterProfile[]>("/api/presenters?available_only=true&approved_only=true")).data,
  });

  const [editing, setEditing] = useState(false);
  const [assignMode, setAssignMode] = useState<"anchors" | "reporter" | "discussion" | null>(null);

  // Script edit fields
  const [headline, setHeadline] = useState("");
  const [secondaryHeadline, setSecondaryHeadline] = useState("");
  const [article, setArticle] = useState("");
  const [anchor1, setAnchor1] = useState("");
  const [anchor2, setAnchor2] = useState("");
  const [reporterScript, setReporterScript] = useState("");
  const [tickerText, setTickerText] = useState("");
  const [finalVerdict, setFinalVerdict] = useState("");

  // Presenter assignment selectors
  const [anchor1Presenter, setAnchor1Presenter] = useState("");
  const [anchor2Presenter, setAnchor2Presenter] = useState("");
  const [reporterPresenter, setReporterPresenter] = useState("");
  const [modPresenter, setModPresenter] = useState("");
  const [p1Presenter, setP1Presenter] = useState("");
  const [p2Presenter, setP2Presenter] = useState("");

  useEffect(() => {
    if (report) {
      setHeadline(report.headline);
      setSecondaryHeadline(report.secondary_headline);
      setArticle(report.article);
      setAnchor1(report.anchor_1_script);
      setAnchor2(report.anchor_2_script);
      setReporterScript(report.reporter_script);
      setTickerText(report.ticker_text);
      setFinalVerdict(report.final_verdict);
    }
  }, [report]);

  useEffect(() => {
    if (presenters.length > 0 && !anchor1Presenter) {
      setAnchor1Presenter(presenters[0].id);
      setAnchor2Presenter(presenters[Math.min(1, presenters.length - 1)].id);
      setReporterPresenter(presenters[Math.min(1, presenters.length - 1)].id);
      setModPresenter(presenters[0].id);
      setP1Presenter(presenters[Math.min(1, presenters.length - 1)].id);
      setP2Presenter(presenters[Math.min(2, presenters.length - 1)].id);
    }
  }, [presenters, anchor1Presenter]);

  const saveEditMutation = useMutation({
    mutationFn: async () => {
      if (!report) return;
      return api.put(`/api/individual-news/${report.id}`, {
        headline,
        secondary_headline: secondaryHeadline,
        department: report.department,
        programme_format: report.programme_format,
        incident_description: report.incident_description,
        article,
        anchor_1_script: anchor1,
        anchor_2_script: anchor2,
        reporter_script: reporterScript,
        discussion_script: report.discussion_script,
        discussion_questions: report.discussion_questions,
        ticker_text: tickerText,
        final_verdict: finalVerdict,
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "Individual report script saved" });
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["individual-news-item", newsId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Save failed", message: extractApiError(err) }),
  });

  const regenerateMutation = useMutation({
    mutationFn: async () => api.post(`/api/individual-news/${report!.id}/regenerate`),
    onSuccess: () => {
      pushToast({
        type: "success",
        title: "Story regenerated",
        message: `Updated ${report?.student_name}'s bulletin independently.`,
      });
      qc.invalidateQueries({ queryKey: ["individual-news-item", newsId] });
      qc.invalidateQueries({ queryKey: ["individual-news"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Regenerate failed", message: extractApiError(err) }),
  });

  const assignPresentersMutation = useMutation({
    mutationFn: async (payload: Record<string, string | undefined>) =>
      api.post(`/api/individual-news/${report!.id}/assign-presenters`, payload),
    onSuccess: () => {
      pushToast({ type: "success", title: "Human presenters assigned & notified in Studio A" });
      setAssignMode(null);
      qc.invalidateQueries({ queryKey: ["individual-news-item", newsId] });
    },
    onError: (err) => pushToast({ type: "error", title: "Assignment failed", message: extractApiError(err) }),
  });

  const startBroadcastMutation = useMutation({
    mutationFn: async () =>
      (await api.post<{ programme_id: string }>(`/api/individual-news/${report!.id}/start-broadcast`)).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["individual-news-item", newsId] });
      navigate(`/editor/programmes/${res.programme_id}`);
    },
    onError: (err) => pushToast({ type: "error", title: "Error", message: extractApiError(err) }),
  });

  if (isLoading || !report) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-[#E8EDF3]/70">Loading report...</div>;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/archive" className="text-xs font-bold uppercase text-[#E8EDF3]/80 hover:text-white inline-flex items-center gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back to Friendship News Archive
        </Link>
        <span className="text-[11px] font-mono-tech text-[#F4C542] bg-[#0D1B2A] border border-[#243B55] px-3 py-1">
          {report.news_code} • PRODUCTION: {report.production_status.replace(/_/g, " ").toUpperCase()}
        </span>
      </div>

      {/* Broadcast Masthead */}
      <div className="bg-[#0D1B2A] border-t-4 border-[#D71920] border-x border-b border-[#1E324A] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-widest">
          <span className="bg-[#D71920] text-white px-2.5 py-1 inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 fnn-live-dot" /> BREAKING NEWS / SPECIAL REPORT
          </span>
          <span className="bg-[#07111F] border border-[#243B55] text-[#F4C542] px-2.5 py-1">
            {report.department}
          </span>
          <span className="bg-[#F4C542]/15 border border-[#F4C542]/40 text-[#F4C542] px-2.5 py-1">
            Fictional Comedy
          </span>
        </div>

        <div className="text-sm font-bold uppercase tracking-wider text-[#F4C542]">
          Spotlight Subject: {report.student_name}
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight">{report.headline}</h1>
        <p className="text-base text-[#E8EDF3]/85">{report.secondary_headline}</p>

        <div className="bg-[#07111F] border-l-4 border-[#F4C542] p-3 text-xs text-[#E8EDF3]/80 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#F4C542] shrink-0" />
          <span>
            FICTIONAL COMEDY REPORT — Harmless fictional entertainment. Real human anchors, reporters, and panelists
            record all broadcast segments in Studio A.
          </span>
        </div>

        {/* Action Bar */}
        <div className="pt-3 border-t border-[#1E324A] flex flex-wrap gap-2">
          {isEditor ? (
            <>
              <button
                onClick={() => setEditing((e) => !e)}
                className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#F4C542]" /> {editing ? "Cancel Edit" : "Edit Script"}
              </button>
              <button
                onClick={() => regenerateMutation.mutate()}
                disabled={regenerateMutation.isPending}
                className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#F4C542] ${regenerateMutation.isPending ? "animate-spin" : ""}`} />
                Regenerate This Story
              </button>
              <button
                onClick={() => setAssignMode("anchors")}
                className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/40 text-[#F4C542] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Assign Anchors
              </button>
              <button
                onClick={() => setAssignMode("reporter")}
                className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/40 text-[#F4C542] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Assign Reporter
              </button>
              <button
                onClick={() => setAssignMode("discussion")}
                className="bg-[#13263B] hover:bg-[#1A334E] border border-[#F4C542]/40 text-[#F4C542] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Assign Discussion Participants
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="bg-[#13263B] border border-[#243B55] text-xs font-bold uppercase px-3.5 py-2 text-[#F4C542]"
            >
              Sign in as Editor to Edit / Assign Presenters
            </Link>
          )}

          {isPresenter && report.assignments_summary.length > 0 && (
            <Link
              to={`/presenter/studio/${report.assignments_summary[0].assignment_id}`}
              className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
            >
              <Video className="w-3.5 h-3.5" /> Start Recording
            </Link>
          )}

          {report.published_broadcast_slug ? (
            <Link
              to={`/broadcasts/${report.published_broadcast_slug}`}
              className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
            >
              <Tv className="w-3.5 h-3.5" /> Watch Broadcast
            </Link>
          ) : (
            <span className="bg-[#07111F] border border-[#243B55] text-[#F4C542] text-xs font-bold px-3.5 py-2 inline-flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5" /> Broadcast recording coming soon.
            </span>
          )}

          <button
            onClick={async () => {
              await navigator.clipboard.writeText(window.location.href).catch(() => {});
              pushToast({ type: "success", title: "Link copied to clipboard" });
            }}
            className="bg-[#13263B] border border-[#243B55] text-white text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" /> Copy Link
          </button>

          <button
            onClick={() =>
              downloadBroadcastNewsCard({
                code: report.news_code,
                department: report.department,
                subjectName: report.student_name,
                headline: report.headline,
                summary: report.secondary_headline,
              })
            }
            className="bg-[#13263B] border border-[#243B55] text-white text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#F4C542]" /> Download News Card
          </button>

          {isEditor && !report.published_broadcast_slug && (
            <button
              onClick={() => {
                if (report.linked_programme_id) {
                  navigate(`/editor/programmes/${report.linked_programme_id}`);
                } else {
                  startBroadcastMutation.mutate();
                }
              }}
              className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
            >
              <Tv className="w-3.5 h-3.5" /> {report.linked_programme_id ? "Control Room" : "Start Broadcast"}
            </button>
          )}
        </div>
      </div>

      {/* Inline Script Editor */}
      {editing && isEditor && (
        <div className="bg-[#0D1B2A] border border-[#F4C542] p-6 space-y-4">
          <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542]">Edit Individual Broadcast Script</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold uppercase mb-1">Headline</label>
              <input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block font-bold uppercase mb-1">Ticker</label>
              <input value={tickerText} onChange={(e) => setTickerText(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
            </div>
          </div>
          <div className="text-xs">
            <label className="block font-bold uppercase mb-1">Secondary Headline</label>
            <input value={secondaryHeadline} onChange={(e) => setSecondaryHeadline(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
          </div>
          <div className="text-xs">
            <label className="block font-bold uppercase mb-1">News Article</label>
            <textarea rows={5} value={article} onChange={(e) => setArticle(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold uppercase mb-1">Anchor 1 Script</label>
              <textarea rows={3} value={anchor1} onChange={(e) => setAnchor1(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block font-bold uppercase mb-1">Anchor 2 Script</label>
              <textarea rows={3} value={anchor2} onChange={(e) => setAnchor2(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold uppercase mb-1">Field Reporter Script</label>
              <textarea rows={3} value={reporterScript} onChange={(e) => setReporterScript(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block font-bold uppercase mb-1">Final Verdict</label>
              <textarea rows={3} value={finalVerdict} onChange={(e) => setFinalVerdict(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white" />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => saveEditMutation.mutate()}
              disabled={saveEditMutation.isPending}
              className="bg-[#D71920] text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> Save Script Changes
            </button>
          </div>
        </div>
      )}

      {/* Main Article + Broadcast Dialogue Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
            <h2 className="text-xs font-black uppercase tracking-widest text-[#F4C542] border-b border-[#1E324A] pb-2">
              Full News Article
            </h2>
            <p className="text-sm sm:text-base text-[#E8EDF3] leading-relaxed whitespace-pre-line">
              {report.article}
            </p>
            <div className="bg-[#07111F] border border-[#243B55] p-3 text-xs font-mono-tech text-[#F4C542]">
              TICKER: {report.ticker_text}
            </div>
          </div>

          <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
            <h2 className="text-xs font-black uppercase tracking-widest text-[#F4C542] border-b border-[#1E324A] pb-2">
              Anchor 1 & Anchor 2 Conversations
            </h2>
            <div className="space-y-3 text-sm">
              <div className="bg-[#07111F] border-l-4 border-[#D71920] p-4">
                <div className="text-[11px] font-black uppercase text-[#D71920] mb-1">Main Anchor (Anchor 1)</div>
                <p className="text-[#E8EDF3] leading-relaxed">{report.anchor_1_script}</p>
              </div>
              <div className="bg-[#07111F] border-l-4 border-[#F4C542] p-4">
                <div className="text-[11px] font-black uppercase text-[#F4C542] mb-1">Co-Anchor (Anchor 2)</div>
                <p className="text-[#E8EDF3] leading-relaxed">{report.anchor_2_script}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-3">
            <h2 className="text-xs font-black uppercase tracking-widest text-[#F4C542] border-b border-[#1E324A] pb-2">
              Field Reporter Coverage
            </h2>
            <p className="text-sm text-[#E8EDF3] leading-relaxed">{report.reporter_script}</p>
          </div>

          <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-3">
            <h2 className="text-xs font-black uppercase tracking-widest text-[#F4C542] border-b border-[#1E324A] pb-2">
              Newsroom Discussion
            </h2>
            <div className="text-xs font-bold text-white">
              Topic: {report.discussion_script?.topic}
            </div>
            <div className="space-y-2 text-xs text-[#E8EDF3]/85">
              <p><strong className="text-[#F4C542]">Moderator:</strong> {report.discussion_script?.moderator_dialogue}</p>
              <p><strong className="text-white">Panelist 1:</strong> {report.discussion_script?.panelist_1_dialogue}</p>
              <p><strong className="text-white">Panelist 2:</strong> {report.discussion_script?.panelist_2_dialogue}</p>
            </div>
            {report.discussion_questions?.length > 0 && (
              <div className="pt-2 border-t border-[#1E324A]">
                <div className="text-[11px] font-bold uppercase text-[#E8EDF3]/60 mb-1.5">Discussion Questions</div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[#E8EDF3]/80">
                  {report.discussion_questions.map((dq, idx) => (
                    <li key={idx}>{dq}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="bg-[#07111F] border-2 border-[#F4C542] p-5 space-y-2">
            <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">Final Humorous Verdict</div>
            <p className="text-sm font-bold text-white">{report.final_verdict}</p>
          </div>

          {report.assignments_summary.length > 0 && (
            <div className="bg-[#0D1B2A] border border-[#1E324A] p-5 space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-emerald-400">
                Assigned Human Presenters (Studio A)
              </div>
              <div className="space-y-2">
                {report.assignments_summary.map((a) => (
                  <div key={a.assignment_id} className="bg-[#07111F] border border-[#243B55] p-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-white">{a.presenter_name}</div>
                      <div className="text-[#E8EDF3]/70">{a.role_name} • {a.segment_title}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono-tech uppercase text-[#F4C542]">
                        {a.status.replace(/_/g, " ")}
                      </span>
                      {isPresenter && (
                        <Link
                          to={`/presenter/studio/${a.assignment_id}`}
                          className="bg-[#D71920] text-white px-2.5 py-1 text-[10px] font-black uppercase"
                        >
                          Record
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Presenter Assignment Modal */}
      {assignMode && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-[#0D1B2A] border border-[#243B55] max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">
              {assignMode === "anchors"
                ? "Assign Human Anchors"
                : assignMode === "reporter"
                ? "Assign Human Field Reporter"
                : "Assign Discussion Panel Participants"}
            </h3>

            {assignMode === "anchors" && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold uppercase mb-1">Main Anchor (Anchor 1)</label>
                  <select value={anchor1Presenter} onChange={(e) => setAnchor1Presenter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
                    {presenters.map((p) => (
                      <option key={p.id} value={p.id}>{p.display_name} ({p.primary_role})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase mb-1">Co-Anchor (Anchor 2)</label>
                  <select value={anchor2Presenter} onChange={(e) => setAnchor2Presenter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
                    {presenters.map((p) => (
                      <option key={p.id} value={p.id}>{p.display_name} ({p.primary_role})</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {assignMode === "reporter" && (
              <div className="text-xs">
                <label className="block font-bold uppercase mb-1">Field Reporter</label>
                <select value={reporterPresenter} onChange={(e) => setReporterPresenter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
                  {presenters.map((p) => (
                    <option key={p.id} value={p.id}>{p.display_name} ({p.primary_role})</option>
                  ))}
                </select>
              </div>
            )}

            {assignMode === "discussion" && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold uppercase mb-1">Moderator</label>
                  <select value={modPresenter} onChange={(e) => setModPresenter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
                    {presenters.map((p) => (
                      <option key={p.id} value={p.id}>{p.display_name} ({p.primary_role})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase mb-1">Panelist 1</label>
                  <select value={p1Presenter} onChange={(e) => setP1Presenter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
                    {presenters.map((p) => (
                      <option key={p.id} value={p.id}>{p.display_name} ({p.primary_role})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase mb-1">Panelist 2</label>
                  <select value={p2Presenter} onChange={(e) => setP2Presenter(e.target.value)} className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-white">
                    {presenters.map((p) => (
                      <option key={p.id} value={p.id}>{p.display_name} ({p.primary_role})</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setAssignMode(null)} className="px-4 py-2 text-xs border border-white/20">
                Cancel
              </button>
              <button
                onClick={() => {
                  if (assignMode === "anchors") {
                    assignPresentersMutation.mutate({
                      anchor_1_presenter_id: anchor1Presenter,
                      anchor_2_presenter_id: anchor2Presenter,
                    });
                  } else if (assignMode === "reporter") {
                    assignPresentersMutation.mutate({ reporter_presenter_id: reporterPresenter });
                  } else {
                    assignPresentersMutation.mutate({
                      moderator_presenter_id: modPresenter,
                      panelist_1_presenter_id: p1Presenter,
                      panelist_2_presenter_id: p2Presenter,
                    });
                  }
                }}
                disabled={assignPresentersMutation.isPending}
                className="bg-[#D71920] text-white text-xs font-black uppercase px-4 py-2 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Confirm & Issue Studio Assignments
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
