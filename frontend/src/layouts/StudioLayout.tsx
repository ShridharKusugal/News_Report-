import React from "react";
import { Link, Outlet } from "react-router-dom";
import { ArrowLeft, Radio } from "lucide-react";
import { NotificationBell } from "../components/NotificationBell";
import { useAuth } from "../hooks/useAuth";

export const StudioLayout: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#05080F] text-white flex flex-col">
      <header className="h-14 bg-[#0A101D] border-b border-[#24324A] px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            to="/presenter"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E8EDF3] hover:text-white border border-white/15 px-3 py-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Exit Studio
          </Link>
          <div className="flex items-center gap-2">
            <span className="bg-[#D71920] px-2 py-0.5 text-[11px] font-black tracking-widest inline-flex items-center gap-1.5">
              <Radio className="w-3 h-3 fnn-live-dot" /> STUDIO A
            </span>
            <span className="text-sm font-bold tracking-wide text-[#F4C542]">
              SOCH TAK • PRESENTER RECORDING BOOTH
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <span className="text-xs text-[#E8EDF3]/80 hidden sm:inline">
            Talent: <strong className="text-white">{user?.presenter_profile?.display_name || user?.full_name}</strong>
          </span>
        </div>
      </header>
      <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
};
