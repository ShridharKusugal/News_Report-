import React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Trophy, CloudRain, Search, MessageSquare, Radio } from "lucide-react";
import { api, resolveMediaUrl } from "../../services/api";
import { FinalBroadcast, NewsCategory, NewsStory } from "../../types";

const DEPARTMENT_EXTRAS: Record<
  string,
  {
    subtitle: string;
    highlights: string[];
  }
> = {
  "breaking-news": {
    subtitle: "Live urgent bulletins, red-desk alerts, and real-time friendship emergencies.",
    highlights: ["Urgent Red Lower-Thirds", "Rapid Anchor Intro + Field Cut", "Scrolling Breaking Ticker"],
  },
  "campus-news": {
    subtitle: "College incidents, canteen chronicles, and lighthearted fictional campus comedy coverage.",
    highlights: ["ಕ್ಯಾಂಪಸ್ನಲ್ಲಿ ಹೊಸ ಸಂಚಲನ!", "Student-Submitted Stories", "Instant 3-Step Publishing"],
  },
  technology: {
    subtitle: "Tech-desk satire, browser-tab marathons, and autocorrect misadventures.",
    highlights: ["Tech Desk Dispatch", "Digital Humor Reports", "Optional Studio A Video"],
  },
  investigation: {
    subtitle: "Case-numbered dossiers examining suspicious excuses and missing group-project slides.",
    highlights: ["Unique Case File IDs", "Submitted Photo/Video Evidence", "Fictional Comedy Verdict"],
  },
  sports: {
    subtitle: "Championship broadcasts of Sleeping Marathons, Excuse Tournaments, and Late Arrival Leagues.",
    highlights: ["Match Commentary & Scoreboards", "Competitor Profiles", "Post-Nap Interviews"],
  },
  entertainment: {
    subtitle: "Velvet-carpet gossip, dramatic outfit reviews, and annual friendship awards.",
    highlights: ["Celebrity-Style Friend Profiles", "Awards Night Satire", "Red Carpet Reporting"],
  },
  weather: {
    subtitle: "Fictional Doppler forecasts for excuse probability, laziness fronts, and drama storms.",
    highlights: ["Excuse Probability: 88%", "Laziness Forecast: High Pressure", "Attitude Storm Advisories"],
  },
  debate: {
    subtitle: "Moderated multi-presenter panels tackling the friend group's toughest controversies.",
    highlights: ["Moderator + Opposing Panelists", "Individual or Group Studio Capture", "Structured Talking Points"],
  },
  "special-reports": {
    subtitle: "Prime-time multi-reporter documentaries with complete incident timelines.",
    highlights: ["Multiple Human Reporters", "Full Evidence Sequencing", "Extended Anchor Sign-Off"],
  },
};

export const DepartmentPage: React.FC = () => {
  const { slug = "breaking-news" } = useParams();

  const { data: categories = [] } = useQuery({
    queryKey: ["public-categories"],
    queryFn: async () => (await api.get<NewsCategory[]>("/api/public/categories")).data,
  });

  const { data: broadcasts = [], isLoading } = useQuery({
    queryKey: ["public-broadcasts", slug],
    queryFn: async () => (await api.get<FinalBroadcast[]>(`/api/public/broadcasts?category=${slug}`)).data,
  });

  const { data: reports = [] } = useQuery({
    queryKey: ["public-reports", slug],
    queryFn: async () => (await api.get<NewsStory[]>(`/api/public/reports?category=${slug}`)).data,
  });

  const dept = categories.find((c) => c.slug === slug);
  const extra = DEPARTMENT_EXTRAS[slug] || DEPARTMENT_EXTRAS["breaking-news"];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="bg-[#101B2B] text-white border-t-4 border-[#D71920] p-6 sm:p-8 flex flex-col md:flex-row justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#F4C542]">
            {slug === "sports" ? (
              <Trophy className="w-4 h-4" />
            ) : slug === "weather" ? (
              <CloudRain className="w-4 h-4" />
            ) : slug === "investigation" ? (
              <Search className="w-4 h-4" />
            ) : slug === "debate" ? (
              <MessageSquare className="w-4 h-4" />
            ) : (
              <Radio className="w-4 h-4 text-[#D71920]" />
            )}
            SOCH TAK DEPARTMENT DESK
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">{dept?.name || slug.replace(/-/g, " ").toUpperCase()}</h1>
          <p className="text-sm text-[#E8EDF3]/80">{dept?.description || extra.subtitle}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            {extra.highlights.map((h) => (
              <span key={h} className="text-[11px] bg-[#07111F] border border-[#243B55] px-2.5 py-1 text-[#E8EDF3]">
                {h}
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-start">
          <Link
            to={`/dashboard/submit?department=${dept?.department_code || "breaking_news"}`}
            className="bg-[#D71920] hover:bg-[#b5141a] text-white text-xs font-bold uppercase tracking-wider px-5 py-3 inline-flex items-center gap-2"
          >
            Submit to This Desk <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {reports.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold border-b border-[#1E324A] pb-2">Published Department Reports</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {reports.map((rep) => (
              <Link
                key={rep.id}
                to={`/reports/${rep.id}`}
                className="bg-[#0D1B2A] border border-[#1E324A] hover:border-[#F4C542] p-5 space-y-2 transition"
              >
                <div className="text-[10px] font-mono-tech text-[#F4C542]">{rep.case_code} • PUBLISHED</div>
                <h3 className="font-bold text-white leading-snug">{rep.latest_script?.headline || rep.title}</h3>
                <p className="text-xs text-[#E8EDF3]/75 line-clamp-3">
                  {rep.latest_script?.full_article || rep.incident_description}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="h-48 bg-[#0D1B2A] border border-[#1E324A] animate-pulse" />
      ) : broadcasts.length === 0 && reports.length === 0 ? (
        <div className="bg-[#0D1B2A] border border-[#1E324A] p-10 text-center space-y-3">
          <p className="text-sm text-[#E8EDF3]/80">
            No published programmes in this department yet.
          </p>
          <Link
            to="/dashboard/submit"
            className="inline-block bg-[#D71920] text-white text-xs font-bold uppercase px-4 py-2.5"
          >
            Submit a Story Now
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {broadcasts.map((b) => (
            <Link
              key={b.id}
              to={`/broadcasts/${b.slug}`}
              className="bg-[#0D1B2A] border border-[#1E324A] hover:border-[#F4C542] transition flex flex-col"
            >
              <div className="aspect-video bg-[#07111F] border-b border-[#1E324A] overflow-hidden">
                {b.thumbnail_url ? (
                  <img src={resolveMediaUrl(b.thumbnail_url)} alt={b.headline} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-[#E8EDF3]/40">
                    FNN BROADCAST
                  </div>
                )}
              </div>
              <div className="p-4 space-y-2">
                <div className="text-[10px] font-bold uppercase text-[#F4C542]">{b.category_name}</div>
                <h3 className="font-bold text-white leading-snug">{b.headline}</h3>
                <p className="text-xs text-[#E8EDF3]/75 line-clamp-2">{b.description}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
