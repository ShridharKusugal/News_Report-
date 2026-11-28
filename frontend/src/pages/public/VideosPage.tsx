import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, Play, Video } from "lucide-react";
import { api, resolveMediaUrl } from "../../services/api";
import { FinalBroadcast } from "../../types";

export const VideosPage: React.FC = () => {
  const { data: broadcasts = [], isLoading } = useQuery({
    queryKey: ["all-broadcasts"],
    queryFn: async () => (await api.get<FinalBroadcast[]>("/api/public/broadcasts")).data,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-[#101B2B] text-white border-b-4 border-[#D71920] p-6">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542] inline-flex items-center gap-1.5">
          <Video className="w-4 h-4" /> SOCH TAK VIDEO BROADCASTS
        </div>
        <h1 className="text-3xl font-black mt-1">Recorded Human-Presenter Programmes</h1>
        <p className="text-sm text-white/75 mt-1">
          Every programme here was recorded on camera by human anchors, reporters, and panelists and assembled with FFmpeg.
        </p>
      </div>

      {isLoading ? (
        <div className="h-48 bg-white border border-[#DDDDDD] animate-pulse" />
      ) : broadcasts.length === 0 ? (
        <div className="bg-white border border-[#DDDDDD] p-10 text-center text-sm text-[#555555]">
          No assembled video broadcasts published yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {broadcasts.map((b) => (
            <Link
              key={b.id}
              to={`/broadcasts/${b.slug}`}
              className="bg-white border border-[#DDDDDD] hover:border-[#D71920] transition group flex flex-col shadow-sm"
            >
              <div className="aspect-video bg-[#101B2B] relative overflow-hidden">
                {b.thumbnail_url && (
                  <img src={resolveMediaUrl(b.thumbnail_url)} alt={b.headline} className="w-full h-full object-cover" />
                )}
                <span className="absolute top-2.5 left-2.5 bg-[#D71920] text-white text-[10px] font-black uppercase px-2 py-0.5">
                  {b.category_name}
                </span>
                <span className="absolute bottom-2.5 right-2.5 bg-black/80 text-white text-[11px] font-mono-tech px-2 py-0.5 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#F4C542]" /> {Math.round(b.duration_sec)}s
                </span>
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition bg-black/30">
                  <Play className="w-10 h-10 text-white fill-white" />
                </div>
              </div>
              <div className="p-4 space-y-2">
                <h2 className="font-extrabold text-base text-[#111111] group-hover:text-[#D71920] leading-snug">
                  {b.headline}
                </h2>
                <p className="text-xs text-[#444444] line-clamp-2">{b.description}</p>
                <div className="text-[11px] text-[#666666] pt-2 border-t border-[#EEEEEE] flex justify-between">
                  <span>{b.presenter_credits[0] || "SOCH TAK Anchor"}</span>
                  <span>{b.view_count} views</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
