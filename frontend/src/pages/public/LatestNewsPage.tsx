import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api, resolveMediaUrl } from "../../services/api";
import { FinalBroadcast, NewsStory } from "../../types";

export const LatestNewsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [q, setQ] = useState(initialQ);

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["public-all-reports"],
    queryFn: async () => (await api.get<NewsStory[]>("/api/public/reports")).data,
  });

  const { data: searchResults } = useQuery({
    queryKey: ["public-search", initialQ],
    queryFn: async () =>
      (
        await api.get<{
          reports: NewsStory[];
          broadcasts: FinalBroadcast[];
          archive: { id: string; news_code: string; student_name: string; headline: string; department: string }[];
        }>(`/api/public/search?q=${encodeURIComponent(initialQ)}`)
      ).data,
    enabled: Boolean(initialQ.trim()),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(q.trim() ? { q: q.trim() } : {});
  };

  const displayedReports = initialQ.trim() ? searchResults?.reports || [] : reports;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-white border border-[#DDDDDD] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest text-[#D71920]">SOCH TAK NEWSROOM WIRE</div>
          <h1 className="text-3xl font-black text-[#111111] mt-1">
            {initialQ ? `Search Results: "${initialQ}"` : "Latest Published News"}
          </h1>
        </div>
        <form onSubmit={handleSubmit} className="flex gap-2 w-full md:w-96">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#666666] absolute left-3 top-2.5" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search articles, headlines, or friends..."
              className="w-full bg-[#F2F2F2] border border-[#CCCCCC] pl-9 pr-3 py-2 text-sm text-[#111111]"
            />
          </div>
          <button type="submit" className="bg-[#D71920] text-white text-xs font-black uppercase px-4">
            Search
          </button>
        </form>
      </div>

      {initialQ.trim() && searchResults && searchResults.archive.length > 0 && (
        <div className="bg-white border border-[#DDDDDD] p-5 space-y-3">
          <h2 className="text-sm font-black uppercase text-[#101B2B]">
            Matching Student Archive Stories ({searchResults.archive.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {searchResults.archive.map((a) => (
              <Link
                key={a.id}
                to={`/archive/${a.id}`}
                className="border border-[#E0E0E0] hover:border-[#D71920] p-3 text-xs space-y-1"
              >
                <div className="font-mono-tech text-[#D71920] font-bold">{a.news_code} • {a.student_name}</div>
                <div className="font-bold text-[#111111]">{a.headline}</div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="h-48 bg-white border border-[#DDDDDD] animate-pulse" />
      ) : displayedReports.length === 0 ? (
        <div className="bg-white border border-[#DDDDDD] p-10 text-center text-sm text-[#555555]">
          No published articles match your query.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedReports.map((rep) => {
            const firstImg = rep.media_items.find((m) => m.media_type === "image");
            return (
              <Link
                key={rep.id}
                to={`/reports/${rep.id}`}
                className="bg-white border border-[#DDDDDD] hover:border-[#D71920] transition flex flex-col justify-between shadow-sm"
              >
                <div>
                  {firstImg && (
                    <div className="aspect-video bg-[#101B2B] overflow-hidden">
                      <img src={resolveMediaUrl(firstImg.signed_url)} alt={rep.friend_display_name} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-5 space-y-2">
                    <div className="flex justify-between text-[10px] font-bold uppercase text-[#D71920]">
                      <span>{rep.category_name}</span>
                      <span className="font-mono-tech text-[#666666]">{rep.case_code}</span>
                    </div>
                    <h2 className="font-extrabold text-base text-[#111111] leading-snug">
                      {rep.latest_script?.headline || rep.title}
                    </h2>
                    <p className="text-xs text-[#444444] line-clamp-3">
                      {rep.latest_script?.full_article || rep.incident_description}
                    </p>
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-[#EEEEEE] text-xs font-bold text-[#D71920]">
                  Read Full Story →
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
