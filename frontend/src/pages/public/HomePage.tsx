import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Play,
  TrendingUp,
  Clock,
  ArrowRight,
  Radio,
  BarChart2,
  Users,
  ShieldAlert,
  Eye,
} from "lucide-react";
import { api, extractApiError, resolveMediaUrl } from "../../services/api";
import { FinalBroadcast, NewsCategory, NewsStory, PresenterProfile } from "../../types";
import { useLanguage } from "../../hooks/useLanguage";
import { useToast } from "../../hooks/useToast";

interface PollData {
  id: string;
  question: string;
  total_votes: number;
  options: { id: string; label: string; votes_count: number }[];
}

interface HomepageData {
  channel_name: string;
  tagline: string;
  secondary_tagline?: string;
  english_tagline?: string;
  fiction_banner: string;
  ticker_items: string[];
  featured_broadcast: FinalBroadcast | null;
  published_broadcasts: FinalBroadcast[];
  published_reports: NewsStory[];
  trending_stories: {
    id: string;
    case_code: string;
    headline: string;
    summary: string;
    department: string;
    category_name: string;
    category_slug: string;
    view_count?: number;
    published_at?: string;
    published_by_name?: string;
  }[];
  polls: PollData[];
  departments: NewsCategory[];
  featured_presenters: PresenterProfile[];
  weather_bulletin: {
    region: string;
    excuse_probability: string;
    drama_intensity: string;
    laziness_index: string;
    advisory: string;
  };
}

export const HomePage: React.FC = () => {
  const { t } = useLanguage();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const [votedOptionMap, setVotedOptionMap] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["public-homepage"],
    queryFn: async () => (await api.get<HomepageData>("/api/public/homepage")).data,
  });

  const voteMutation = useMutation({
    mutationFn: async ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      api.post(`/api/engagement/polls/${pollId}/vote`, { option_id: optionId }),
    onSuccess: (_res, vars) => {
      setVotedOptionMap((prev) => ({ ...prev, [vars.pollId]: vars.optionId }));
      pushToast({ type: "success", title: "Vote recorded!" });
      qc.invalidateQueries({ queryKey: ["public-homepage"] });
    },
    onError: (err) => pushToast({ type: "error", title: "Vote failed", message: extractApiError(err) }),
  });

  if (isLoading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-96 bg-white border border-[#E0E0E0] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 bg-white border border-[#E0E0E0] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const featuredBroadcast = data.featured_broadcast;
  const leadReport = data.published_reports[0];
  const topHeadlines = data.published_reports.slice(0, 5);
  const specialReports = data.published_reports.filter(
    (r) => r.department === "special_reports" || r.department === "investigation"
  );

  return (
    <div className="space-y-8 pb-10">
      {/* Top Broadcast Banner */}
      <div className="bg-white border-b border-[#E0E0E0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#333333]">
            <ShieldAlert className="w-4 h-4 text-[#D71920] shrink-0" />
            <span>{data.fiction_banner}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/archive"
              className="bg-[#101B2B] hover:bg-[#1b2d47] text-white font-extrabold uppercase tracking-wider px-3 py-1.5"
            >
              56-Friend News Archive
            </Link>
            <Link
              to="/dashboard/submit"
              className="bg-[#D71920] hover:bg-[#A80F17] text-white font-extrabold uppercase tracking-wider px-3 py-1.5"
            >
              {t("submitNews")}
            </Link>
          </div>
        </div>
      </div>

      {/* A & B: Featured News Hero + Top Headlines Rail */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Featured News */}
          <div className="lg:col-span-8 bg-white border border-[#DDDDDD] shadow-sm">
            {featuredBroadcast || leadReport ? (
              <div>
                <div className="relative aspect-video bg-[#101B2B] overflow-hidden">
                  {featuredBroadcast?.thumbnail_url ? (
                    <img
                      src={resolveMediaUrl(featuredBroadcast.thumbnail_url)}
                      alt={featuredBroadcast.headline}
                      className="w-full h-full object-cover opacity-90"
                    />
                  ) : leadReport?.media_items.find((m) => m.media_type === "image") ? (
                    <img
                      src={resolveMediaUrl(leadReport.media_items.find((m) => m.media_type === "image")?.signed_url)}
                      alt={leadReport.latest_script?.headline || leadReport.friend_display_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-[#101B2B] text-white p-8 text-center">
                      <span className="bg-[#D71920] px-3 py-1 text-xs font-black uppercase tracking-widest mb-3">
                        SOCH TAK • ಸೋಚ್ ಟಕ್
                      </span>
                      <div className="text-xl sm:text-3xl font-black max-w-xl">
                        {leadReport?.latest_script?.headline || featuredBroadcast?.headline}
                      </div>
                    </div>
                  )}

                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                    <span className="bg-[#D71920] text-white text-[11px] font-black uppercase tracking-widest px-2.5 py-1">
                      {t("breakingLabel")}
                    </span>
                    <span className="bg-[#101B2B] text-[#F4C542] text-[11px] font-bold uppercase px-2.5 py-1">
                      {leadReport?.category_name || featuredBroadcast?.category_name}
                    </span>
                    <span className="bg-black/80 text-white text-[10px] font-bold uppercase px-2 py-1">
                      {t("fictionalBadge")}
                    </span>
                  </div>

                  {featuredBroadcast && (
                    <Link
                      to={`/broadcasts/${featuredBroadcast.slug}`}
                      className="absolute inset-0 flex items-center justify-center group"
                      aria-label="Watch Lead Broadcast"
                    >
                      <span className="w-16 h-16 bg-[#D71920] group-hover:scale-105 transition flex items-center justify-center border-2 border-white shadow-2xl">
                        <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                      </span>
                    </Link>
                  )}
                </div>

                <div className="p-5 sm:p-6 space-y-3">
                  <div className="text-[11px] font-mono-tech text-[#555555]">
                    {leadReport?.published_at
                      ? new Date(leadReport.published_at).toLocaleString()
                      : featuredBroadcast?.published_at
                      ? new Date(featuredBroadcast.published_at).toLocaleString()
                      : "Today"}{" "}
                    • {leadReport?.published_by_name || "SOCH TAK Newsroom"}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-[#111111] leading-tight">
                    {leadReport?.latest_script?.headline || featuredBroadcast?.headline}
                  </h1>
                  <p className="text-sm text-[#333333] leading-relaxed">
                    {leadReport?.latest_script?.full_article ||
                      leadReport?.latest_script?.story_summary ||
                      featuredBroadcast?.description}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    {featuredBroadcast && (
                      <Link
                        to={`/broadcasts/${featuredBroadcast.slug}`}
                        className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" /> {t("watchReport")}
                      </Link>
                    )}
                    {leadReport && (
                      <Link
                        to={`/reports/${leadReport.id}`}
                        className="bg-[#101B2B] hover:bg-[#1a2c44] text-white text-xs font-black uppercase px-4 py-2.5 inline-flex items-center gap-1.5"
                      >
                        {t("readFullStory")} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-10 text-center space-y-3">
                <h1 className="text-2xl font-black">SOCH TAK — {t("primaryTagline")}</h1>
                <p className="text-sm text-[#555555]">Submit a friendship story and publish it in 3 steps.</p>
              </div>
            )}
          </div>

          {/* Right Rail: Top Headlines + Interactive Newsroom Poll */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <div className="bg-white border border-[#DDDDDD] shadow-sm p-5">
              <div className="flex items-center justify-between border-b-2 border-[#D71920] pb-2 mb-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#111111]">
                  {t("topHeadlines")}
                </h2>
                <Link to="/latest" className="text-[11px] font-bold text-[#D71920] hover:underline">
                  All →
                </Link>
              </div>
              <div className="divide-y divide-[#EEEEEE]">
                {topHeadlines.map((st) => (
                  <Link key={st.id} to={`/reports/${st.id}`} className="py-3 first:pt-0 last:pb-0 block group">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#D71920] mb-1">
                      <span>{st.category_name}</span>
                      <span className="font-mono-tech text-[#666666]">{st.case_code}</span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#111111] group-hover:text-[#D71920] leading-snug">
                      {st.latest_script?.headline || st.title || st.friend_display_name}
                    </h3>
                  </Link>
                ))}
              </div>
            </div>

            {/* Interactive Poll */}
            {data.polls && data.polls[0] && (
              <div className="bg-white border border-[#DDDDDD] shadow-sm p-5 space-y-3">
                <div className="flex items-center justify-between border-b-2 border-[#101B2B] pb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#101B2B] inline-flex items-center gap-1.5">
                    <BarChart2 className="w-4 h-4 text-[#D71920]" /> {t("pollTitle")}
                  </span>
                  <span className="text-[10px] font-mono-tech text-[#666666]">
                    {data.polls[0].total_votes} votes
                  </span>
                </div>
                <p className="text-sm font-bold text-[#111111] leading-snug">{data.polls[0].question}</p>
                <div className="space-y-2">
                  {data.polls[0].options.map((opt) => {
                    const pct =
                      data.polls[0].total_votes > 0
                        ? Math.round((opt.votes_count / data.polls[0].total_votes) * 100)
                        : 0;
                    const isPicked = votedOptionMap[data.polls[0].id] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => voteMutation.mutate({ pollId: data.polls[0].id, optionId: opt.id })}
                        className={`w-full text-left border p-2.5 text-xs relative overflow-hidden transition ${
                          isPicked ? "border-[#D71920] bg-[#D71920]/5 font-bold" : "border-[#DDDDDD] hover:border-[#111111]"
                        }`}
                      >
                        <div className="relative z-10 flex justify-between gap-2">
                          <span>{opt.label}</span>
                          <span className="font-mono-tech font-bold text-[#D71920]">{pct}%</span>
                        </div>
                        <div className="w-full h-1 bg-[#EAEAEA] mt-1.5">
                          <div className="h-full bg-[#D71920]" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* D: Dark Video-Led Television Section */}
      <section className="bg-[#101B2B] text-white py-10 border-y-4 border-[#D71920]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
            <div className="flex items-center gap-3">
              <span className="bg-[#D71920] px-2.5 py-1 text-xs font-black uppercase tracking-widest inline-flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 fnn-live-dot" /> {t("videoNewsroom")}
              </span>
              <span className="text-xs text-[#F4C542] font-bold">Real Human Presenters • Studio A Broadcasts</span>
            </div>
            <div className="flex gap-3 text-xs font-bold">
              <Link to="/live" className="text-[#F4C542] hover:underline">Open Live TV →</Link>
              <Link to="/videos" className="text-white/80 hover:text-white">All Videos →</Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {data.published_broadcasts.map((b) => (
              <Link
                key={b.id}
                to={`/broadcasts/${b.slug}`}
                className="bg-[#09111C] border border-white/15 hover:border-[#F4C542] transition group flex flex-col"
              >
                <div className="aspect-video bg-black relative overflow-hidden">
                  {b.thumbnail_url ? (
                    <img
                      src={resolveMediaUrl(b.thumbnail_url)}
                      alt={b.headline}
                      className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/50">
                      SOCH TAK VIDEO
                    </div>
                  )}
                  <span className="absolute top-2.5 left-2.5 bg-[#D71920] text-white text-[10px] font-black uppercase px-2 py-0.5">
                    {b.category_name}
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 bg-black/85 text-white text-[11px] font-mono-tech px-2 py-0.5 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#F4C542]" /> {Math.round(b.duration_sec)}s
                  </span>
                </div>
                <div className="p-4 space-y-2">
                  <h3 className="font-bold text-sm text-white group-hover:text-[#F4C542] leading-snug">{b.headline}</h3>
                  <div className="text-[11px] text-white/60 flex justify-between">
                    <span className="truncate">{b.presenter_credits[0] || "Human Anchor"}</span>
                    <span>{b.view_count} views</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* C & E: Latest News Grid + Trending by Real Views */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-5">
          <div className="flex items-center justify-between border-b-2 border-[#D71920] pb-2">
            <h2 className="text-xl font-black uppercase tracking-tight text-[#111111]">{t("latestNews")}</h2>
            <Link to="/latest" className="text-xs font-bold text-[#D71920] hover:underline">
              View All →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {data.published_reports.map((rep) => {
              const firstImg = rep.media_items.find((m) => m.media_type === "image");
              return (
                <Link
                  key={rep.id}
                  to={`/reports/${rep.id}`}
                  className="bg-white border border-[#DDDDDD] hover:border-[#D71920] transition flex flex-col justify-between shadow-sm"
                >
                  <div>
                    {firstImg && (
                      <div className="aspect-video bg-[#101B2B] overflow-hidden border-b border-[#EEEEEE]">
                        <img
                          src={resolveMediaUrl(firstImg.signed_url)}
                          alt={rep.latest_script?.headline || rep.friend_display_name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                        <span className="text-[#D71920]">{rep.category_name}</span>
                        <span className="font-mono-tech text-[#666666]">{rep.case_code}</span>
                      </div>
                      <h3 className="font-extrabold text-base text-[#111111] leading-snug">
                        {rep.latest_script?.headline || rep.title || rep.friend_display_name}
                      </h3>
                      <p className="text-xs text-[#444444] line-clamp-3">
                        {rep.latest_script?.full_article || rep.latest_script?.story_summary || rep.incident_description}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 bg-[#FAFAFA] border-t border-[#EEEEEE] flex items-center justify-between text-[11px] text-[#555555]">
                    <span>{rep.published_by_name || "Senior Editor"}</span>
                    <span className="font-bold text-[#D71920]">{t("readFullStory")} →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Trending + Friendship Weather */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-[#DDDDDD] shadow-sm p-5">
            <div className="flex items-center justify-between border-b-2 border-[#111111] pb-2 mb-4">
              <h2 className="text-sm font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#D71920]" /> {t("trendingNow")}
              </h2>
              <span className="text-[10px] font-mono-tech text-[#666666]">BY VIEWS</span>
            </div>
            <div className="space-y-3 divide-y divide-[#EEEEEE]">
              {data.trending_stories.slice(0, 5).map((st, idx) => (
                <Link key={st.id} to={`/reports/${st.id}`} className="pt-3 first:pt-0 flex gap-3 items-start group">
                  <span className="text-xl font-black font-mono-tech text-[#D71920] leading-none">
                    0{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold text-[#111111] group-hover:text-[#D71920] leading-snug">
                      {st.headline}
                    </h3>
                    <div className="text-[10px] text-[#666666] mt-1 inline-flex items-center gap-2 font-mono-tech">
                      <span>{st.category_name}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3" /> {st.view_count ?? 0}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="bg-[#101B2B] text-white p-5 border-t-4 border-[#F4C542]">
            <div className="text-xs font-black uppercase tracking-wider text-[#F4C542] mb-2">
              SOCH TAK Friendship Weather
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-white/65">Excuse Probability</dt>
                <dd className="font-bold text-right">{data.weather_bulletin.excuse_probability}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/65">Drama Intensity</dt>
                <dd className="font-bold text-[#F4C542] text-right">{data.weather_bulletin.drama_intensity}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/65">Laziness Index</dt>
                <dd className="font-bold text-[#D71920] text-right">{data.weather_bulletin.laziness_index}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </section>

      {/* F & G: Department Highlights + Special Reports + Presenters */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        {specialReports.length > 0 && (
          <div>
            <div className="flex items-center justify-between border-b-2 border-[#101B2B] pb-2 mb-5">
              <h2 className="text-xl font-black uppercase">{t("specialReportsTitle")}</h2>
              <Link to="/departments/special-reports" className="text-xs font-bold text-[#D71920] hover:underline">
                More →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {specialReports.slice(0, 2).map((rep) => (
                <Link
                  key={rep.id}
                  to={`/reports/${rep.id}`}
                  className="bg-white border-l-4 border-[#D71920] border border-[#DDDDDD] p-5 hover:shadow-md transition"
                >
                  <div className="text-[10px] font-black uppercase text-[#D71920]">{rep.category_name}</div>
                  <h3 className="text-lg font-black text-[#111111] mt-1">{rep.latest_script?.headline || rep.title}</h3>
                  <p className="text-xs text-[#444444] mt-2 line-clamp-2">{rep.latest_script?.full_article || rep.incident_description}</p>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between border-b-2 border-[#111111] pb-2 mb-5">
            <h2 className="text-xl font-black uppercase">{t("deptHighlights")}</h2>
            <span className="text-xs font-bold text-[#D71920]">{data.departments.length} Desks</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {data.departments.map((dept) => (
              <Link
                key={dept.id}
                to={`/departments/${dept.slug}`}
                className="bg-white border border-[#DDDDDD] hover:border-[#D71920] p-4 transition"
              >
                <span className="w-2.5 h-2.5 inline-block mb-2" style={{ backgroundColor: dept.badge_color }} />
                <h3 className="font-extrabold text-sm text-[#111111]">{dept.name}</h3>
                <p className="text-[11px] text-[#555555] mt-1 line-clamp-2">{dept.description}</p>
              </Link>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between border-b-2 border-[#111111] pb-2 mb-5">
            <h2 className="text-xl font-black uppercase inline-flex items-center gap-2">
              <Users className="w-5 h-5 text-[#D71920]" /> SOCH TAK Human Presenters
            </h2>
            <Link to="/presenters" className="text-xs font-bold text-[#D71920] hover:underline">
              Full Roster →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {data.featured_presenters.slice(0, 3).map((p) => (
              <div key={p.id} className="bg-white border border-[#DDDDDD] p-4">
                <div className="text-[10px] font-black uppercase text-[#D71920]">{p.primary_role}</div>
                <h3 className="text-base font-black text-[#111111] mt-0.5">{p.display_name}</h3>
                <p className="text-xs text-[#444444] mt-2 line-clamp-2">{p.bio}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
