import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, Share2, Flag, ShieldAlert, Users, Calendar, Eye } from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { FinalBroadcast } from "../../types";
import { useToast } from "../../hooks/useToast";

export const BroadcastViewerPage: React.FC = () => {
  const { slug = "" } = useParams();
  const { pushToast } = useToast();
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("Consent / Privacy Removal Request");
  const [details, setDetails] = useState("");
  const [isTakedown, setIsTakedown] = useState(true);

  const { data, isLoading, error } = useQuery({
    queryKey: ["broadcast", slug],
    queryFn: async () =>
      (await api.get<{ broadcast: FinalBroadcast; related: FinalBroadcast[] }>(`/api/public/broadcasts/${slug}`)).data,
  });

  const reportMutation = useMutation({
    mutationFn: async () => {
      if (!data) return;
      return api.post("/api/moderation/reports", {
        target_type: "broadcast",
        target_id: data.broadcast.id,
        reason,
        details,
        is_takedown_request: isTakedown,
      });
    },
    onSuccess: () => {
      pushToast({ type: "success", title: "Moderation report submitted", message: "An administrator will review this request." });
      setReportOpen(false);
      setDetails("");
    },
    onError: (err) => pushToast({ type: "error", title: "Report failed", message: extractApiError(err) }),
  });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      pushToast({ type: "success", title: "Broadcast link copied", message: "Shareable URL copied to clipboard." });
    } catch {
      pushToast({ type: "info", title: "Share URL", message: window.location.href });
    }
  };

  const handleDownload = async () => {
    if (!data?.broadcast.download_url) return;
    await api.post(`/api/public/broadcasts/${data.broadcast.slug}/track-download`).catch(() => {});
    window.open(resolveMediaUrl(data.broadcast.download_url), "_blank");
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="aspect-video bg-[#0D1B2A] border border-[#1E324A] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-2xl font-bold">Broadcast Not Found</h1>
        <p className="text-sm text-[#E8EDF3]/70">This broadcast may have been removed or is not yet published.</p>
        <Link to="/" className="inline-block bg-[#D71920] px-4 py-2 text-xs font-bold uppercase">
          Back to Front Page
        </Link>
      </div>
    );
  }

  const { broadcast, related } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-[#0D1B2A] border-l-4 border-[#F4C542] px-4 py-3 flex items-center gap-3 text-xs text-[#E8EDF3]">
        <ShieldAlert className="w-4 h-4 text-[#F4C542] shrink-0" />
        <span>{broadcast.fiction_disclaimer}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-black border-2 border-[#1E324A]">
            <video
              controls
              playsInline
              poster={broadcast.thumbnail_url ? resolveMediaUrl(broadcast.thumbnail_url) : undefined}
              src={resolveMediaUrl(broadcast.video_url)}
              className="w-full aspect-video bg-black"
            />
          </div>

          <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="bg-[#D71920] text-white text-[11px] font-black uppercase tracking-wider px-2.5 py-1">
                {broadcast.category_name}
              </span>
              <div className="flex items-center gap-4 text-xs text-[#E8EDF3]/70 font-mono-tech">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {broadcast.published_at ? new Date(broadcast.published_at).toLocaleDateString() : "Today"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> {broadcast.view_count} views
                </span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">{broadcast.headline}</h1>
            <p className="text-sm text-[#E8EDF3]/85 leading-relaxed">{broadcast.description}</p>

            <div className="pt-4 border-t border-[#1E324A] flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F4C542] inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Human Presenter Credits
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {broadcast.presenter_credits.map((c) => (
                    <span key={c} className="text-xs bg-[#07111F] border border-[#243B55] px-2.5 py-1">
                      {c}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleShare}
                  className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
                {broadcast.allow_download && broadcast.download_url && (
                  <button
                    onClick={handleDownload}
                    className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-bold uppercase px-3.5 py-2 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download MP4
                  </button>
                )}
                <button
                  onClick={() => setReportOpen(true)}
                  className="border border-white/20 hover:bg-white/10 text-xs font-semibold px-3 py-2 inline-flex items-center gap-1.5 text-[#E8EDF3]/80"
                >
                  <Flag className="w-3.5 h-3.5" /> Report / Takedown
                </button>
              </div>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-[#0D1B2A] border border-[#1E324A] p-5">
            <h2 className="text-sm font-black uppercase tracking-wider text-[#F4C542] border-b border-[#1E324A] pb-2.5 mb-4">
              Related Broadcasts
            </h2>
            {related.length === 0 ? (
              <p className="text-xs text-[#E8EDF3]/60">No additional broadcasts available yet.</p>
            ) : (
              <div className="space-y-4">
                {related.map((r) => (
                  <Link key={r.id} to={`/broadcasts/${r.slug}`} className="block group border-b border-[#1A2D42] pb-3 last:border-b-0">
                    <div className="text-[10px] font-bold uppercase text-[#D71920]">{r.category_name}</div>
                    <div className="text-sm font-bold text-white group-hover:text-[#F4C542] mt-0.5">{r.headline}</div>
                    <div className="text-[11px] text-[#E8EDF3]/60 mt-1">{Math.round(r.duration_sec)}s • {r.view_count} views</div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {reportOpen && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-[#0D1B2A] border border-[#243B55] max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">Report or Request Takedown</h3>
            <p className="text-xs text-[#E8EDF3]/75">
              Submit a privacy, consent, or content concern to the FNN 24×7 administrator team.
            </p>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Reason</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Details</label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe your request..."
                className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#E8EDF3]">
              <input type="checkbox" checked={isTakedown} onChange={(e) => setIsTakedown(e.target.checked)} />
              Request immediate takedown of identifiable media
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setReportOpen(false)} className="px-4 py-2 text-xs border border-white/20">
                Cancel
              </button>
              <button
                onClick={() => reportMutation.mutate()}
                disabled={reportMutation.isPending}
                className="px-4 py-2 text-xs font-bold uppercase bg-[#D71920] text-white"
              >
                {reportMutation.isPending ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
