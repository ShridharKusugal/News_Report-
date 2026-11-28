import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

const PRESENTER_ROLES = [
  "Main News Anchor",
  "Co-Anchor",
  "Breaking News Anchor",
  "Field Reporter",
  "Sports Presenter",
  "Entertainment Presenter",
  "Interview Host",
  "Debate Moderator",
  "Panelist",
  "Special Correspondent",
];

export const PresenterProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();
  const p = user?.presenter_profile;

  const [displayName, setDisplayName] = useState(p?.display_name || user?.full_name || "");
  const [primaryRole, setPrimaryRole] = useState(p?.primary_role || "Field Reporter");
  const [rolesSupported, setRolesSupported] = useState<string[]>(p?.roles_supported || ["Field Reporter"]);
  const [bio, setBio] = useState(p?.bio || "");
  const [experienceNotes, setExperienceNotes] = useState(p?.experience_notes || "");
  const [isAvailable, setIsAvailable] = useState(p?.is_available ?? true);

  useEffect(() => {
    if (p) {
      setDisplayName(p.display_name);
      setPrimaryRole(p.primary_role);
      setRolesSupported(p.roles_supported);
      setBio(p.bio);
      setExperienceNotes(p.experience_notes);
      setIsAvailable(p.is_available);
    }
  }, [p]);

  const saveMutation = useMutation({
    mutationFn: async () =>
      api.put("/api/presenters/me", {
        display_name: displayName,
        primary_role: primaryRole,
        roles_supported: rolesSupported,
        bio,
        experience_notes: experienceNotes,
        is_available: isAvailable,
      }),
    onSuccess: async () => {
      await refreshUser();
      pushToast({ type: "success", title: "Presenter profile saved" });
    },
    onError: (err) => pushToast({ type: "error", title: "Save failed", message: extractApiError(err) }),
  });

  const toggleRole = (role: string) => {
    setRolesSupported((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="border-b border-[#1E324A] pb-4">
        <div className="text-xs font-black uppercase tracking-widest text-[#F4C542]">Talent Management</div>
        <h1 className="text-2xl font-bold text-white mt-1">Presenter Profile & Availability</h1>
      </div>

      <div className="bg-[#0D1B2A] border border-[#1E324A] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">On-Air Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Primary Broadcast Role</label>
            <select
              value={primaryRole}
              onChange={(e) => setPrimaryRole(e.target.value)}
              className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
            >
              {PRESENTER_ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-2">
            Supported Roles (Select all you can perform)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PRESENTER_ROLES.map((r) => (
              <label
                key={r}
                className="flex items-center gap-2 text-xs bg-[#07111F] border border-[#243B55] px-3 py-2 cursor-pointer"
              >
                <input type="checkbox" checked={rolesSupported.includes(r)} onChange={() => toggleRole(r)} />
                <span>{r}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Biography</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-[#E8EDF3]/80 mb-1">Experience / Studio Setup</label>
          <textarea
            rows={2}
            value={experienceNotes}
            onChange={(e) => setExperienceNotes(e.target.value)}
            className="w-full bg-[#07111F] border border-[#243B55] px-3 py-2 text-sm text-white"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm text-white">
          <input type="checkbox" checked={isAvailable} onChange={(e) => setIsAvailable(e.target.checked)} />
          Currently available for new recording assignments
        </label>

        <div className="flex justify-end pt-2">
          <button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-black uppercase px-5 py-2.5 inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" /> {saveMutation.isPending ? "Saving..." : "Save Profile"}
          </button>
        </div>
      </div>
    </div>
  );
};
