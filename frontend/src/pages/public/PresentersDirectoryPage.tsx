import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Mic2, Video } from "lucide-react";
import { api } from "../../services/api";
import { PresenterProfile } from "../../types";

export const PresentersDirectoryPage: React.FC = () => {
  const { data: presenters = [], isLoading } = useQuery({
    queryKey: ["public-presenters"],
    queryFn: async () => (await api.get<PresenterProfile[]>("/api/public/presenters")).data,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-[#101B2B] text-white border-t-4 border-[#D71920] p-6">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">
          SOCH TAK Human Broadcast Roster
        </div>
        <h1 className="text-3xl font-black text-white mt-1">SOCH TAK Anchors, Reporters &amp; Panelists</h1>
        <p className="text-sm text-white/80 mt-1">
          Every SOCH TAK programme is recorded on camera by approved human presenters — zero synthetic avatars.
        </p>
      </div>

      {isLoading ? (
        <div className="h-48 bg-[#0D1B2A] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {presenters.map((p) => (
            <div key={p.id} className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#F4C542] inline-flex items-center gap-1">
                    <Mic2 className="w-3.5 h-3.5" /> {p.primary_role}
                  </span>
                  <h2 className="text-xl font-bold text-white mt-1">{p.display_name}</h2>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 ${
                    p.is_available ? "bg-emerald-950 text-emerald-300 border border-emerald-700/50" : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {p.is_available ? "Available" : "Unavailable"}
                </span>
              </div>
              <p className="text-sm text-[#E8EDF3]/80 leading-relaxed">{p.bio || "Approved FNN 24×7 presenter."}</p>
              {p.experience_notes && (
                <p className="text-xs text-[#E8EDF3]/60 italic">{p.experience_notes}</p>
              )}
              <div className="pt-3 border-t border-[#1A2D42] flex items-center justify-between text-xs text-[#E8EDF3]/70">
                <span className="inline-flex items-center gap-1">
                  <Video className="w-3.5 h-3.5 text-[#D71920]" /> {p.total_recordings_count} recordings
                </span>
                <span>{p.roles_supported.length} roles</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
