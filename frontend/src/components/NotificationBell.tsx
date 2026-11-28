import React, { useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { NotificationItem } from "../types";

export const NotificationBell: React.FC = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const res = await api.get<{ unread_count: number; items: NotificationItem[] }>("/api/notifications");
      return res.data;
    },
    refetchInterval: 15000,
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => api.post(`/api/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllRead = useMutation({
    mutationFn: async () => api.post("/api/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = data?.unread_count ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 text-[#E8EDF3] hover:text-white border border-white/10 hover:border-white/25 bg-[#0D1B2A]"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 bg-[#D71920] text-white text-[10px] font-bold px-1.5 py-0.2 leading-tight">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#0D1B2A] border border-[#243B55] shadow-2xl z-50">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#243B55] bg-[#07111F]">
            <span className="text-xs font-bold uppercase tracking-wider text-[#F4C542]">
              Newsroom Alerts ({unread})
            </span>
            {unread > 0 && (
              <button
                onClick={() => markAllRead.mutate()}
                className="text-xs text-[#E8EDF3]/80 hover:text-white inline-flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-[#1A2D42]">
            {items.length === 0 ? (
              <div className="p-5 text-center text-xs text-[#E8EDF3]/60">No notifications yet.</div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (!n.is_read) markRead.mutate(n.id);
                    setOpen(false);
                    if (n.link_url) navigate(n.link_url);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-[#13263B] transition ${
                    n.is_read ? "opacity-70" : "bg-[#102236]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{n.title}</span>
                    {!n.is_read && <span className="w-2 h-2 bg-[#D71920] shrink-0" />}
                  </div>
                  <p className="text-xs text-[#E8EDF3]/80 mt-1 line-clamp-2">{n.message}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
