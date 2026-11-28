import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Radio, AlertCircle, Play, Tv } from "lucide-react";
import { api, resolveMediaUrl } from "../../services/api";
import { FinalBroadcast } from "../../types";

interface LiveResponse {
  is_live: boolean;
  live_stream_url?: string | null;
  status_label: string;
  fallback_label: string;
  latest_broadcast: FinalBroadcast | null;
  recent_broadcasts: FinalBroadcast[];
}

export const LiveTvPage: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ["public-live"],
    queryFn: async () => (await api.get<LiveResponse>("/api/public/live")).data,
  });

  const [selected, setSelected] = useState<FinalBroadcast | null>(null);
  const activeVideo = selected || data?.latest_broadcast || null;

  return (
    <div className="bg-[#101B2B] text-white min-h-[75vh] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
          <div className="flex items-center gap-3">
            <span className="bg-[#D71920] px-3 py-1 text-xs font-black uppercase tracking-widest inline-flex items-center gap-1.5">
              <Tv className="w-4 h-4" /> SOCH TAK LIVE TV
            </span>
            <span className="text-sm font-bold text-[#F4C542]">ಸೋಚ್ ಟಕ್ • ನೇರ ಪ್ರಸಾರ ಕೇಂದ್ರ</span>
          </div>

          <div className="inline-flex items-center gap-2 text-xs font-bold px-3 py-1.5 bg-[#09111C] border border-white/20">
            {data?.is_live ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#D71920] fnn-live-dot" /> LIVE STREAM ACTIVE
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-[#F4C542]" />
                <span>{data?.status_label || "Live Broadcast Currently Unavailable"}</span>
              </>
            )}
          </div>
        </div>

        {!data?.is_live && (
          <div className="bg-[#09111C] border-l-4 border-[#F4C542] px-4 py-3 text-xs text-white/85 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Live Broadcast Currently Unavailable.</strong> No live camera stream is active right now — playing{" "}
              <span className="text-[#F4C542] font-bold">Latest Broadcast</span> from our recorded human-presenter studio archive.
            </span>
            <span className="bg-[#101B2B] border border-white/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#F4C542]">
              Latest Broadcast
            </span>
          </div>
        )}

        {isLoading ? (
          <div className="aspect-video bg-[#09111C] animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-black border-2 border-[#D71920] relative">
                {activeVideo ? (
                  <video
                    key={activeVideo.id}
                    controls
                    playsInline
                    poster={activeVideo.thumbnail_url ? resolveMediaUrl(activeVideo.thumbnail_url) : undefined}
                    src={resolveMediaUrl(activeVideo.video_url)}
                    className="w-full aspect-video bg-black"
                  />
                ) : (
                  <div className="aspect-video flex flex-col items-center justify-center p-8 text-center text-sm text-white/70">
                    <Radio className="w-10 h-10 text-[#D71920] mb-3" />
                    No recorded broadcasts available yet. Record human presenter segments in Studio A and assemble via FFmpeg.
                  </div>
                )}
              </div>

              {activeVideo && (
                <div className="bg-[#09111C] border border-white/15 p-5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase">
                    <span className="bg-[#D71920] px-2 py-0.5 text-white">
                      {data?.is_live ? "LIVE" : "LATEST BROADCAST"}
                    </span>
                    <span className="text-[#F4C542]">{activeVideo.category_name}</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-black text-white">{activeVideo.headline}</h1>
                  <p className="text-xs text-white/80">{activeVideo.description}</p>
                  <div className="text-xs text-[#F4C542] pt-1">
                    Presenters: {activeVideo.presenter_credits.join(", ") || "SOCH TAK Human Studio Team"}
                  </div>
                </div>
              )}
            </div>

            <aside className="lg:col-span-4 bg-[#09111C] border border-white/15 p-4 space-y-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#F4C542] border-b border-white/15 pb-2">
                Recorded Broadcast Playlist
              </h2>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
                {(data?.recent_broadcasts || []).map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setSelected(b)}
                    className={`w-full text-left p-3 border transition flex items-start gap-3 ${
                      activeVideo?.id === b.id
                        ? "border-[#D71920] bg-[#101B2B]"
                        : "border-white/10 hover:border-white/30"
                    }`}
                  >
                    <Play className="w-4 h-4 text-[#D71920] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-[#F4C542]">{b.category_name}</div>
                      <div className="text-xs font-bold text-white line-clamp-2">{b.headline}</div>
                    </div>
                  </button>
                ))}
              </div>
              <Link to="/videos" className="block text-center text-xs font-bold text-[#F4C542] hover:underline pt-2">
                Browse All SOCH TAK Videos →
              </Link>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
