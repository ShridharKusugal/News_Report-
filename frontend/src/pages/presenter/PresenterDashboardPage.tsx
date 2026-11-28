import React from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Video, Lock, AlertCircle, CheckCircle2, Clock, UserCheck, Mic } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { NewsStory, PresenterAssignment } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

export const PresenterDashboardPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const profile = user?.presenter_profile;

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ["presenter-assignments"],
    queryFn: async () => (await api.get<PresenterAssignment[]>("/api/presenters/assignments")).data,
  });

  const { data: breakingAudioQueue = [] } = useQuery({
    queryKey: ["breaking-pending-recordings"],
    queryFn: async () => (await api.get<NewsStory[]>("/api/breaking-news/pending-recordings")).data,
  });

  const toggleAvailability = useMutation({
    mutationFn: async () => {
      if (!profile) return;
      return api.put("/api/presenters/me", {
        display_name: profile.display_name,
        primary_role: profile.primary_role,
        roles_supported: profile.roles_supported,
        bio: profile.bio,
        experience_notes: profile.experience_notes,
        is_available: !profile.is_available,
      });
    },
    onSuccess: async () => {
      await refreshUser();
      qc.invalidateQueries({ queryKey: ["presenter-assignments"] });
      pushToast({ type: "success", title: "Availability updated" });
    },
    onError: (err) => pushToast({ type: "error", title: "Failed", message: extractApiError(err) }),
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">
            Presenter Broadcast Portal
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            {profile?.display_name || user?.full_name}
          </h1>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
            <span className="bg-[#07111F] border border-[#243B55] px-2.5 py-1 text-[#E8EDF3]">
              Primary Role: <strong className="text-white">{profile?.primary_role || "Not set"}</strong>
            </span>
            <span
              className={`px-2.5 py-1 font-bold uppercase ${
                profile?.approval_status === "approved"
                  ? "bg-emerald-950 text-emerald-300 border border-emerald-700/50"
                  : "bg-amber-950 text-amber-300 border border-amber-700/50"
              }`}
            >
              Status: {profile?.approval_status || "Pending"}
            </span>
          </div>
        </div>

        {profile && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => toggleAvailability.mutate()}
              disabled={toggleAvailability.isPending}
              className={`px-4 py-2.5 text-xs font-bold uppercase border inline-flex items-center gap-2 ${
                profile.is_available
                  ? "bg-emerald-950/60 border-emerald-600 text-emerald-300"
                  : "bg-[#07111F] border-[#243B55] text-[#E8EDF3]/70"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              {profile.is_available ? "Available for Assignments" : "Marked Unavailable"}
            </button>
          </div>
        )}
      </div>

      {profile?.approval_status !== "approved" && (
        <div className="bg-[#0D1B2A] border-l-4 border-[#F4C542] p-4 text-xs text-[#E8EDF3]">
          Your presenter application is currently <strong>{profile?.approval_status || "pending"}</strong>. An administrator must approve your talent profile before editors can assign segments to you.
        </div>
      )}

      {breakingAudioQueue.length > 0 && (
        <div className="bg-[#0D1B2A] border-2 border-[#D71920]/70">
          <div className="px-5 py-3.5 border-b border-[#1E324A] flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-white inline-flex items-center gap-2">
              <Mic className="w-4 h-4 text-[#D71920]" /> Breaking News Female Anchor Audio Queue ({breakingAudioQueue.length})
            </h2>
            <span className="text-xs text-[#F4C542] font-bold">Human Voice Only</span>
          </div>
          <div className="divide-y divide-[#1A2D42]">
            {breakingAudioQueue.map((st) => (
              <div key={st.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono-tech text-[#F4C542]">
                    {st.case_code} • {st.breaking_package?.production_status} • Lang: {st.breaking_package?.preferred_language}
                  </div>
                  <div className="font-bold text-white text-sm">{st.title || st.friend_display_name}</div>
                  <div className="text-xs text-[#E8EDF3]/70 line-clamp-1">{st.incident_description}</div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Link
                    to={`/breaking-news/studio/${st.id}`}
                    className="bg-[#13263B] hover:bg-[#1A334E] border border-[#243B55] text-[#F4C542] text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                  >
                    <Video className="w-4 h-4" /> Production Studio
                  </Link>
                  <Link
                    to={`/presenter/breaking-audio/${st.id}`}
                    className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                  >
                    <Mic className="w-4 h-4" /> Record Audio
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-[#0D1B2A] border border-[#1E324A]">
        <div className="px-5 py-3.5 border-b border-[#1E324A] flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-white">
            Recording Assignments ({assignments.length})
          </h2>
          <span className="text-xs text-[#E8EDF3]/60">Real Human Recordings Only</span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-[#E8EDF3]/60">Loading assignments...</div>
        ) : assignments.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#E8EDF3]/70">
            No recording assignments have been issued to you yet.
          </div>
        ) : (
          <div className="divide-y divide-[#1A2D42]">
            {assignments.map((a) => (
              <div
                key={a.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#102236] transition"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tech">
                    <span className="bg-[#D71920] text-white px-2 py-0.5 font-black uppercase">
                      {a.role_name}
                    </span>
                    <span className="text-[#F4C542] uppercase">{a.segment_title}</span>
                    <span className="text-[#E8EDF3]/60">• Target ~{a.expected_duration_sec}s</span>
                  </div>
                  <h3 className="text-base font-bold text-white">{a.programme_title}</h3>
                  <p className="text-xs text-[#E8EDF3]/75 line-clamp-2">{a.recording_instructions || a.script_text}</p>
                  <div className="flex items-center gap-3 text-xs pt-1">
                    <span
                      className={`inline-flex items-center gap-1 font-bold uppercase ${
                        a.status === "approved" || a.status === "included_in_final_broadcast"
                          ? "text-emerald-400"
                          : a.status === "revision_requested"
                          ? "text-[#D71920]"
                          : "text-[#F4C542]"
                      }`}
                    >
                      {a.is_locked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : a.status === "revision_requested" ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : a.status === "approved" ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {a.status.replace(/_/g, " ")}
                    </span>
                    <span className="text-[#E8EDF3]/50">• {a.recordings.length} take(s) uploaded</span>
                  </div>
                </div>

                <Link
                  to={`/presenter/studio/${a.id}`}
                  className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase tracking-wider px-5 py-3 inline-flex items-center gap-2 shrink-0"
                >
                  <Video className="w-4 h-4" /> {a.is_locked ? "View Studio Take" : "Open Studio A"}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
