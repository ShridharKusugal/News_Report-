import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Tv,
  Upload,
  Video,
  Shield,
  Sliders,
  LogOut,
  Search,
  Menu,
  X,
  UserCheck,
  ChevronDown,
} from "lucide-react";
import { FnnLogo, BreakingTicker } from "../components/BroadcastBrand";
import { NotificationBell } from "../components/NotificationBell";
import { useAuth } from "../hooks/useAuth";
import { useLanguage } from "../hooks/useLanguage";

export const PublicLayout: React.FC<{ tickerItems?: string[] }> = ({ tickerItems = [] }) => {
  const { user, logout, hasRole } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const navigate = useNavigate();

  const [now, setNow] = useState(() => new Date());
  const [searchTerm, setSearchTerm] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/latest?q=${encodeURIComponent(searchTerm.trim())}`);
      setMobileOpen(false);
    }
  };

  const navLinkCls = ({ isActive }: { isActive: boolean }) =>
    `px-2.5 py-2 text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap border-b-2 transition ${
      isActive
        ? "text-[#D71920] border-[#D71920]"
        : "text-[#111111] border-transparent hover:text-[#D71920] hover:border-[#D71920]/40"
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F2F2] text-[#111111]">
      {/* Top Broadcast Information Strip */}
      <div className="bg-[#101B2B] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="bg-[#F4C542] text-[#111111] font-black px-1.5 py-0.5 text-[10px] tracking-wider">
              {t("fictionalBadge")}
            </span>
            <span className="font-semibold text-white/90 hidden sm:inline">
              {t("primaryTagline")} • {t("secondaryTagline")}
            </span>
            <span className="font-mono-tech text-white/75">
              {now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} •{" "}
              {now.toLocaleTimeString()}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Language Switcher: ಕನ್ನಡ | English | हिंदी */}
            <div className="inline-flex items-center bg-[#07111F] border border-white/20 text-[11px] font-bold">
              <button
                onClick={() => setLang("kn")}
                className={`px-2 py-0.5 transition ${lang === "kn" ? "bg-[#D71920] text-white" : "text-white/75 hover:text-white"}`}
              >
                ಕನ್ನಡ
              </button>
              <span className="text-white/25">|</span>
              <button
                onClick={() => setLang("en")}
                className={`px-2 py-0.5 transition ${lang === "en" ? "bg-[#D71920] text-white" : "text-white/75 hover:text-white"}`}
              >
                English
              </button>
              <span className="text-white/25">|</span>
              <button
                onClick={() => setLang("hi")}
                className={`px-2 py-0.5 transition ${lang === "hi" ? "bg-[#D71920] text-white" : "text-white/75 hover:text-white"}`}
              >
                हिंदी
              </button>
            </div>

            <Link
              to="/live"
              className="bg-[#D71920] hover:bg-[#A80F17] text-white font-black uppercase px-2.5 py-1 inline-flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white fnn-live-dot" />
              {t("watchLive")}
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="bg-white border-b-2 border-[#D71920] sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="shrink-0">
            <FnnLogo />
          </Link>

          <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center flex-1 max-w-xs mx-4">
            <div className="relative w-full">
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="w-full bg-[#F2F2F2] border border-[#D4D4D4] focus:border-[#D71920] focus:outline-none pl-3 pr-8 py-1.5 text-xs text-[#111111]"
              />
              <button type="submit" className="absolute right-2 top-1.5 text-[#555] hover:text-[#D71920]" aria-label="Search">
                <Search className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <NotificationBell />
                <Link
                  to="/dashboard/submit"
                  className="hidden sm:inline-flex items-center gap-1.5 bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-extrabold uppercase tracking-wider px-3 py-2"
                >
                  <Upload className="w-3.5 h-3.5" /> {t("submitNews")}
                </Link>
                <Link
                  to="/dashboard"
                  className="bg-[#101B2B] hover:bg-[#1a2c44] text-white text-xs font-bold px-3 py-2"
                >
                  Desk
                </Link>
                {hasRole("presenter") && (
                  <Link
                    to="/presenter"
                    className="hidden lg:inline-flex items-center gap-1 bg-[#F2F2F2] border border-[#D4D4D4] text-[#111111] hover:border-[#D71920] text-xs font-bold px-2.5 py-2"
                  >
                    <Video className="w-3.5 h-3.5 text-[#D71920]" /> Studio
                  </Link>
                )}
                {hasRole("editor") && (
                  <Link
                    to="/editor"
                    className="hidden lg:inline-flex items-center gap-1 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold px-2.5 py-2"
                  >
                    <Sliders className="w-3.5 h-3.5" /> Editor
                  </Link>
                )}
                {hasRole("admin") && (
                  <Link
                    to="/admin"
                    className="hidden xl:inline-flex items-center gap-1 bg-[#111111] text-white text-xs font-bold px-2.5 py-2"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#F4C542]" /> Admin
                  </Link>
                )}
                <button
                  onClick={logout}
                  className="p-2 text-[#444] hover:text-[#D71920] border border-[#D4D4D4]"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-xs font-bold uppercase tracking-wider px-3 py-2 border border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-white"
                >
                  {t("signIn")}
                </Link>
                <Link
                  to="/register"
                  className="text-xs font-bold uppercase tracking-wider px-3 py-2 bg-[#D71920] hover:bg-[#A80F17] text-white"
                >
                  {t("joinNewsroom")}
                </Link>
              </>
            )}

            <button
              onClick={() => setMobileOpen((o) => !o)}
              className="xl:hidden p-2 border border-[#D4D4D4] text-[#111111]"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 12-Item Desktop Navigation Bar */}
        <nav className="hidden xl:block bg-white border-t border-[#E5E5E5]">
          <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
            <div className="flex items-center gap-1 overflow-x-auto">
              <NavLink to="/" end className={navLinkCls}>{t("navHome")}</NavLink>
              <NavLink to="/departments/breaking-news" className={navLinkCls}>{t("navBreaking")}</NavLink>
              <NavLink to="/latest" className={navLinkCls}>{t("navLatest")}</NavLink>
              <NavLink to="/departments/campus-news" className={navLinkCls}>{t("navCampus")}</NavLink>
              <NavLink to="/departments/investigation" className={navLinkCls}>{t("navInvestigation")}</NavLink>
              <NavLink to="/departments/sports" className={navLinkCls}>{t("navSports")}</NavLink>
              <NavLink to="/departments/entertainment" className={navLinkCls}>{t("navEntertainment")}</NavLink>
              <NavLink to="/departments/special-reports" className={navLinkCls}>{t("navSpecial")}</NavLink>
              <NavLink to="/departments/debate" className={navLinkCls}>{t("navDebate")}</NavLink>
              <NavLink to="/videos" className={navLinkCls}>{t("navVideos")}</NavLink>
              <NavLink to="/live" className={navLinkCls}>{t("navLive")}</NavLink>
              <NavLink to="/archive" className={navLinkCls}>{t("navArchive")}</NavLink>
            </div>

            <div className="relative group py-2">
              <button className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-[#444] hover:text-[#D71920]">
                More <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <div className="hidden group-hover:block absolute right-0 top-full w-48 bg-white border border-[#D4D4D4] shadow-xl z-50">
                <Link to="/departments/technology" className="block px-4 py-2.5 text-xs font-bold hover:bg-[#F2F2F2]">{t("navTechnology")}</Link>
                <Link to="/departments/weather" className="block px-4 py-2.5 text-xs font-bold hover:bg-[#F2F2F2]">Friendship Weather</Link>
                <Link to="/presenters" className="block px-4 py-2.5 text-xs font-bold hover:bg-[#F2F2F2]">Presenters</Link>
                <Link to="/about" className="block px-4 py-2.5 text-xs font-bold hover:bg-[#F2F2F2]">{t("navAbout")}</Link>
                <Link to="/contact" className="block px-4 py-2.5 text-xs font-bold hover:bg-[#F2F2F2]">{t("navContact")}</Link>
              </div>
            </div>
          </div>
        </nav>

        {/* Responsive Mobile Drawer */}
        {mobileOpen && (
          <div className="xl:hidden bg-white border-t border-[#E5E5E5] px-4 py-3 space-y-2">
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="flex-1 bg-[#F2F2F2] border border-[#D4D4D4] px-3 py-1.5 text-xs"
              />
              <button type="submit" className="bg-[#D71920] text-white px-3 text-xs font-bold uppercase">
                Go
              </button>
            </form>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs font-bold">
              <Link to="/" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navHome")}</Link>
              <Link to="/departments/breaking-news" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navBreaking")}</Link>
              <Link to="/latest" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navLatest")}</Link>
              <Link to="/departments/campus-news" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navCampus")}</Link>
              <Link to="/departments/investigation" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navInvestigation")}</Link>
              <Link to="/departments/sports" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navSports")}</Link>
              <Link to="/departments/entertainment" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navEntertainment")}</Link>
              <Link to="/departments/special-reports" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navSpecial")}</Link>
              <Link to="/departments/debate" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navDebate")}</Link>
              <Link to="/videos" onClick={() => setMobileOpen(false)} className="p-2 bg-[#F2F2F2]">{t("navVideos")}</Link>
              <Link to="/live" onClick={() => setMobileOpen(false)} className="p-2 bg-[#D71920] text-white">{t("navLive")}</Link>
              <Link to="/archive" onClick={() => setMobileOpen(false)} className="p-2 bg-[#101B2B] text-white">{t("navArchive")}</Link>
            </div>
          </div>
        )}

        <BreakingTicker items={tickerItems} />
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-[#101B2B] text-white border-t-4 border-[#D71920] mt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs text-white/80">
          <div className="md:col-span-2 space-y-3">
            <FnnLogo darkSurface />
            <p className="font-bold text-[#F4C542]">
              {t("primaryTagline")} • {t("secondaryTagline")}
            </p>
            <p className="leading-relaxed max-w-md text-white/75">
              SOCH TAK (ಸೋಚ್ ಟಕ್) is an original Indian television-style friendship news platform. Every broadcast
              bulletin features real human anchors, reporters, and panelists reading editorialized satire.
            </p>
            <div className="inline-flex items-center gap-2 text-[#F4C542] font-bold">
              <UserCheck className="w-4 h-4" /> Real Human Presenters Only • Zero AI Avatars
            </div>
          </div>
          <div>
            <h4 className="font-black uppercase tracking-wider text-white mb-3">Departments</h4>
            <ul className="space-y-1.5">
              <li><Link to="/departments/breaking-news" className="hover:text-[#F4C542]">{t("navBreaking")}</Link></li>
              <li><Link to="/departments/campus-news" className="hover:text-[#F4C542]">{t("navCampus")}</Link></li>
              <li><Link to="/departments/investigation" className="hover:text-[#F4C542]">{t("navInvestigation")}</Link></li>
              <li><Link to="/departments/sports" className="hover:text-[#F4C542]">{t("navSports")}</Link></li>
              <li><Link to="/departments/entertainment" className="hover:text-[#F4C542]">{t("navEntertainment")}</Link></li>
              <li><Link to="/departments/debate" className="hover:text-[#F4C542]">{t("navDebate")}</Link></li>
              <li><Link to="/departments/technology" className="hover:text-[#F4C542]">{t("navTechnology")}</Link></li>
              <li><Link to="/departments/special-reports" className="hover:text-[#F4C542]">{t("navSpecial")}</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-black uppercase tracking-wider text-white mb-3">SOCH TAK Network</h4>
            <ul className="space-y-1.5">
              <li><Link to="/live" className="hover:text-[#F4C542] inline-flex items-center gap-1"><Tv className="w-3 h-3" /> {t("navLive")}</Link></li>
              <li><Link to="/videos" className="hover:text-[#F4C542]">{t("navVideos")}</Link></li>
              <li><Link to="/archive" className="hover:text-[#F4C542]">{t("navArchive")}</Link></li>
              <li><Link to="/presenters" className="hover:text-[#F4C542]">Human Presenters</Link></li>
              <li><Link to="/about" className="hover:text-[#F4C542]">{t("navAbout")}</Link></li>
              <li><Link to="/contact" className="hover:text-[#F4C542]">{t("navContact")}</Link></li>
              <li><Link to="/dashboard" className="hover:text-[#F4C542]">Citizen Desk</Link></li>
              <li><Link to="/editor" className="hover:text-[#F4C542]">Newsroom Control Room</Link></li>
            </ul>
          </div>
        </div>
        <div className="bg-[#09111C] border-t border-white/10 py-3 px-4 text-center text-[11px] text-white/55">
          © {new Date().getFullYear()} SOCH TAK (ಸೋಚ್ ಟಕ್). Every Friend Has a Story. Every Story Makes Headlines. Fictional comedy broadcasts only.
        </div>
      </footer>
    </div>
  );
};
