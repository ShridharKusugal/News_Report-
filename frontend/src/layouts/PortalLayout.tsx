import React from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  FilePlus2,
  Video,
  Sliders,
  ShieldCheck,
  Home,
  LogOut,
  UserCircle,
  Radio,
  FileAudio,
} from "lucide-react";
import { FnnLogo } from "../components/BroadcastBrand";
import { NotificationBell } from "../components/NotificationBell";
import { useAuth } from "../hooks/useAuth";

export const PortalLayout: React.FC<{ portalTitle: string; accentColor?: string }> = ({
  portalTitle,
  accentColor = "#D71920",
}) => {
  const { user, logout, hasRole } = useAuth();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider border-l-2 transition ${
      isActive
        ? "bg-[#13263B] border-[#F4C542] text-white"
        : "border-transparent text-[#E8EDF3]/75 hover:bg-[#0D1B2A] hover:text-white"
    }`;

  return (
    <div className="min-h-screen bg-[#07111F] text-white flex flex-col">
      <header className="bg-[#0D1B2A] border-b border-[#1E324A] px-4 sm:px-6 h-14 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <Link to="/">
            <FnnLogo compact darkSurface />
          </Link>
          <span
            className="hidden sm:inline-block text-[11px] font-black uppercase tracking-widest px-2.5 py-1 text-white"
            style={{ backgroundColor: accentColor }}
          >
            {portalTitle}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="text-xs text-[#E8EDF3]/80 hover:text-white inline-flex items-center gap-1 border border-white/10 px-2.5 py-1.5"
          >
            <Home className="w-3.5 h-3.5" /> Public Site
          </Link>
          <NotificationBell />
          <div className="hidden md:block text-right leading-tight">
            <div className="text-xs font-bold text-white">{user?.full_name}</div>
            <div className="text-[10px] text-[#F4C542] uppercase">{user?.roles.join(" • ")}</div>
          </div>
          <button
            onClick={logout}
            className="p-2 text-[#E8EDF3]/70 hover:text-white border border-white/10"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row">
        <aside className="lg:w-64 bg-[#091526] border-b lg:border-b-0 lg:border-r border-[#1E324A] p-3 flex lg:flex-col gap-1 overflow-x-auto">
          <div className="hidden lg:block px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-[#E8EDF3]/50">
            Citizen Portal
          </div>
          <NavLink to="/dashboard" end className={navLinkClass}>
            <LayoutDashboard className="w-4 h-4 shrink-0" /> My Desk
          </NavLink>
          <NavLink to="/breaking-news/submit" className={navLinkClass}>
            <Radio className="w-4 h-4 shrink-0 text-[#D71920]" /> Breaking News
          </NavLink>
          <NavLink to="/breaking-news/studio" className={navLinkClass}>
            <Video className="w-4 h-4 shrink-0 text-[#F4C542]" /> Production Studio
          </NavLink>
          <NavLink to="/dashboard/submit" className={navLinkClass}>
            <FilePlus2 className="w-4 h-4 shrink-0" /> Submit Story
          </NavLink>
          <NavLink to="/archive" className={navLinkClass}>
            <Home className="w-4 h-4 shrink-0" /> News Archive (56)
          </NavLink>

          {hasRole("presenter") && (
            <>
              <div className="hidden lg:block px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#E8EDF3]/50">
                Presenter Desk
              </div>
              <NavLink to="/presenter" end className={navLinkClass}>
                <Video className="w-4 h-4 shrink-0" /> Assignments
              </NavLink>
              <NavLink to="/presenter/profile" className={navLinkClass}>
                <UserCircle className="w-4 h-4 shrink-0" /> Talent Profile
              </NavLink>
            </>
          )}

          {hasRole("editor") && (
            <>
              <div className="hidden lg:block px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#E8EDF3]/50">
                Newsroom Production
              </div>
              <NavLink to="/editor" end className={navLinkClass}>
                <Sliders className="w-4 h-4 shrink-0" /> Control Room
              </NavLink>
              <NavLink to="/editor/voice-library" className={navLinkClass}>
                <FileAudio className="w-4 h-4 shrink-0 text-[#F4C542]" /> Voice Library
              </NavLink>
            </>
          )}

          {hasRole("admin") && (
            <>
              <div className="hidden lg:block px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#E8EDF3]/50">
                Network Ops
              </div>
              <NavLink to="/admin" className={navLinkClass}>
                <ShieldCheck className="w-4 h-4 shrink-0" /> Admin Panel
              </NavLink>
            </>
          )}
        </aside>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
