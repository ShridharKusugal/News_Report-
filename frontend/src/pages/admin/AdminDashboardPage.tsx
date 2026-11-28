import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield, Users, Video, Film, AlertTriangle, Settings, Check, X } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { PresenterProfile, RenderJob, User } from "../../types";
import { useToast } from "../../hooks/useToast";

export const AdminDashboardPage: React.FC = () => {
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"users" | "presenters" | "renders" | "moderation" | "settings">("users");

  const { data: overview } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => (await api.get<Record<string, number>>("/api/admin/overview")).data,
  });

  const { data: users = [] } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => (await api.get<User[]>("/api/admin/users")).data,
  });

  const { data: presenters = [] } = useQuery({
    queryKey: ["admin-presenters"],
    queryFn: async () => (await api.get<PresenterProfile[]>("/api/admin/presenters")).data,
  });

  const { data: renderJobs = [] } = useQuery({
    queryKey: ["admin-renders"],
    queryFn: async () => (await api.get<RenderJob[]>("/api/admin/render-jobs")).data,
  });

  const { data: moderation = [] } = useQuery({
    queryKey: ["admin-moderation"],
    queryFn: async () =>
      (
        await api.get<
          {
            id: string;
            target_type: string;
            target_id: string;
            reason: string;
            details: string;
            is_takedown_request: boolean;
            status: string;
          }[]
        >("/api/admin/moderation")
      ).data,
  });

  const { data: settings = [] } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () =>
      (await api.get<{ id: string; key: string; value: Record<string, unknown>; description: string }[]>("/api/admin/settings")).data,
  });

  const toggleUserRoleMutation = useMutation({
    mutationFn: async ({ userId, roles, isActive }: { userId: string; roles: string[]; isActive: boolean }) =>
      api.put(`/api/admin/users/${userId}/roles`, { roles, is_active: isActive }),
    onSuccess: () => {
      pushToast({ type: "success", title: "User roles updated" });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Update failed", message: extractApiError(err) }),
  });

  const approvePresenterMutation = useMutation({
    mutationFn: async ({ presenterId, status }: { presenterId: string; status: string }) =>
      api.put(`/api/admin/presenters/${presenterId}/approval`, {
        approval_status: status,
        is_available: status === "approved",
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Presenter status updated" });
      qc.invalidateQueries({ queryKey: ["admin-presenters"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });

  const resolveModerationMutation = useMutation({
    mutationFn: async ({ reportId, removeTarget }: { reportId: string; removeTarget: boolean }) =>
      api.post(`/api/admin/moderation/${reportId}/resolve`, {
        status: "resolved",
        resolution_notes: removeTarget ? "Removed by administrator" : "Reviewed and closed",
        remove_target: removeTarget,
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Moderation report resolved" });
      qc.invalidateQueries({ queryKey: ["admin-moderation"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542] inline-flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-[#D71920]" /> Network Operations Console
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Administrator Dashboard</h1>
      </div>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {Object.entries(overview).map(([k, v]) => (
            <div key={k} className="bg-[#0D1B2A] border border-[#1E324A] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[#E8EDF3]/60">{k.replace(/_/g, " ")}</div>
              <div className="text-xl font-black font-mono-tech text-white mt-1">{v}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[#1E324A] pb-3">
        {[
          { id: "users", label: "Users & Roles", icon: Users },
          { id: "presenters", label: "Presenter Approvals", icon: Video },
          { id: "renders", label: "Render Jobs", icon: Film },
          { id: "moderation", label: "Moderation & Takedowns", icon: AlertTriangle },
          { id: "settings", label: "System Settings", icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-4 py-2 text-xs font-bold uppercase border inline-flex items-center gap-1.5 ${
                tab === item.id ? "bg-[#D71920] border-[#D71920] text-white" : "bg-[#0D1B2A] border-[#1E324A] text-[#E8EDF3]/80"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === "users" && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#07111F] text-[#F4C542] uppercase">
              <tr>
                <th className="p-3">User</th>
                <th className="p-3">Email</th>
                <th className="p-3">Roles</th>
                <th className="p-3">Grant / Revoke Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2D42]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3 font-bold text-white">{u.full_name}</td>
                  <td className="p-3 font-mono-tech text-[#E8EDF3]/75">{u.email}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.map((r) => (
                        <span key={r} className="bg-[#07111F] border border-[#243B55] px-2 py-0.5 uppercase">
                          {r}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {["user", "presenter", "editor", "admin"].map((role) => {
                        const has = u.roles.includes(role);
                        return (
                          <button
                            key={role}
                            onClick={() => {
                              const next = has ? u.roles.filter((r) => r !== role) : [...u.roles, role];
                              toggleUserRoleMutation.mutate({ userId: u.id, roles: next, isActive: u.is_active });
                            }}
                            className={`px-2 py-1 border text-[10px] uppercase font-bold ${
                              has ? "bg-emerald-950 border-emerald-600 text-emerald-300" : "bg-[#07111F] border-[#243B55] text-[#E8EDF3]/60"
                            }`}
                          >
                            {has ? "✓ " : "+ "}
                            {role}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "presenters" && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] divide-y divide-[#1A2D42]">
          {presenters.map((p) => (
            <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-white">{p.display_name}</div>
                <div className="text-xs text-[#E8EDF3]/70">
                  {p.primary_role} • Status: <strong className="text-[#F4C542] uppercase">{p.approval_status}</strong>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => approvePresenterMutation.mutate({ presenterId: p.id, status: "approved" })}
                  className="bg-emerald-700 text-white text-xs font-bold uppercase px-3 py-1.5 inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Approve
                </button>
                <button
                  onClick={() => approvePresenterMutation.mutate({ presenterId: p.id, status: "suspended" })}
                  className="bg-[#D71920] text-white text-xs font-bold uppercase px-3 py-1.5 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Suspend
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "renders" && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] divide-y divide-[#1A2D42]">
          {renderJobs.map((j) => (
            <div key={j.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-mono-tech font-bold text-white">
                  Job {j.id.slice(0, 8)} • {j.render_profile} • {j.status.toUpperCase()} ({j.progress_percent}%)
                </div>
                <div className="text-[#E8EDF3]/70 mt-0.5">{j.current_step}</div>
                {j.error_message && <div className="text-[#D71920] mt-1">{j.error_message}</div>}
              </div>
              <div className="text-[#E8EDF3]/60 font-mono-tech">
                {j.output_resolution || "-"} • {j.output_duration_sec ? `${j.output_duration_sec}s` : "-"}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "moderation" && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] divide-y divide-[#1A2D42]">
          {moderation.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#E8EDF3]/60">No moderation or takedown reports submitted.</div>
          ) : (
            moderation.map((m) => (
              <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-white">
                    {m.target_type.toUpperCase()} ({m.target_id.slice(0, 8)}) — {m.reason}
                  </div>
                  <div className="text-[#E8EDF3]/70 mt-1">{m.details}</div>
                  <div className="text-[#F4C542] mt-1 uppercase font-bold">Status: {m.status}</div>
                </div>
                {m.status === "open" && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => resolveModerationMutation.mutate({ reportId: m.id, removeTarget: true })}
                      className="bg-[#D71920] text-white font-bold uppercase px-3 py-1.5"
                    >
                      Remove Target & Resolve
                    </button>
                    <button
                      onClick={() => resolveModerationMutation.mutate({ reportId: m.id, removeTarget: false })}
                      className="border border-white/20 px-3 py-1.5"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "settings" && (
        <div className="bg-[#0D1B2A] border border-[#1E324A] divide-y divide-[#1A2D42]">
          {settings.map((s) => (
            <div key={s.id} className="p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-mono-tech font-bold text-[#F4C542]">{s.key}</div>
                <div className="text-[#E8EDF3]/70 mt-0.5">{s.description}</div>
              </div>
              <div className="font-mono-tech bg-[#07111F] border border-[#243B55] px-3 py-1.5">
                {JSON.stringify(s.value)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
