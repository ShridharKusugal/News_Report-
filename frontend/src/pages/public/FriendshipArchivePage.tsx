import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Tv, BookOpen, Play, ArrowUpDown, Filter } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { IndividualNewsItem } from "../../types";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";

interface ArchiveResponse {
  total_students: number;
  filtered_count: number;
  departments: string[];
  items: IndividualNewsItem[];
}

export const FriendshipArchivePage: React.FC = () => {
  const { hasRole } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [q, setQ] = useState("");
  const [department, setDepartment] = useState("all");
  const [productionStatus, setProductionStatus] = useState("all");
  const [sort, setSort] = useState("alphabetical_asc");

  const { data, isLoading } = useQuery({
    queryKey: ["individual-news", q, department, productionStatus, sort],
    queryFn: async () => {
      const params = new URLSearchParams({
        q,
        department,
        production_status: productionStatus,
        sort,
      });
      return (await api.get<ArchiveResponse>(`/api/individual-news?${params.toString()}`)).data;
    },
  });

  const startBroadcastMutation = useMutation({
    mutationFn: async (newsId: string) =>
      (await api.post<{ programme_id: string }>(`/api/individual-news/${newsId}/start-broadcast`)).data,
    onSuccess: (res, newsId) => {
      pushToast({ type: "success", title: "Broadcast programme initialized" });
      qc.invalidateQueries({ queryKey: ["individual-news"] });
      navigate(`/editor/programmes/${res.programme_id}`);
    },
    onError: (err, newsId) => {
      if (!hasRole("editor")) {
        navigate(`/archive/${newsId}`);
        return;
      }
      pushToast({ type: "error", title: "Could not start broadcast", message: extractApiError(err) });
    },
  });

  const items = data?.items || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Masthead */}
      <div className="bg-[#101B2B] text-white border-t-4 border-[#D71920] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 bg-[#D71920] text-white text-[11px] font-black uppercase tracking-widest px-2.5 py-1">
              <Tv className="w-3.5 h-3.5" /> SOCH TAK – FRIENDSHIP NEWS ARCHIVE
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              EVERY FRIEND HAS A STORY. EVERY STORY MAKES HEADLINES.
            </h1>
            <p className="text-sm text-white/80">
              ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ! One independent, personalized fictional comedy report for every individual
              in our 56-student directory—ready for real human anchor and reporter broadcast production.
            </p>
          </div>
          <div className="bg-[#09111C] border border-white/20 px-5 py-3 text-right shrink-0">
            <div className="text-[11px] uppercase tracking-wider text-[#F4C542] font-bold">
              Individual Reports
            </div>
            <div className="text-3xl font-black font-mono-tech text-white">
              {data?.filtered_count ?? 0} <span className="text-sm text-white/50">/ {data?.total_students ?? 56}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Search, Filter, Sort Controls */}
      <div className="bg-white border border-[#DDDDDD] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 shadow-sm">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-[#666666] absolute left-3 top-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by student name, headline, or news ID..."
            className="w-full bg-[#F2F2F2] border border-[#CCCCCC] pl-9 pr-3 py-2 text-sm text-[#111111] focus:border-[#D71920] focus:outline-none"
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#D71920] shrink-0" />
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-xs text-[#111111]"
          >
            <option value="all">All Departments</option>
            {(data?.departments || []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={productionStatus}
            onChange={(e) => setProductionStatus(e.target.value)}
            className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-xs text-[#111111]"
          >
            <option value="all">All Statuses</option>
            <option value="not_started">Not Started</option>
            <option value="planning">Programme Planning</option>
            <option value="recording">Recording</option>
            <option value="rendering_completed">Rendered</option>
            <option value="published">Published</option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-2">
          <ArrowUpDown className="w-4 h-4 text-[#555555] shrink-0" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-xs text-[#111111]"
          >
            <option value="alphabetical_asc">Name (A–Z)</option>
            <option value="alphabetical_desc">Name (Z–A)</option>
            <option value="latest">Latest Updated</option>
            <option value="code">News ID</option>
          </select>
        </div>
      </div>

      {/* Flat Searchable Directory Grid — No Team Groupings */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-60 bg-white border border-[#DDDDDD] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#DDDDDD] p-12 text-center text-sm text-[#555555]">
          No individual student reports match your search or filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#DDDDDD] hover:border-[#D71920] transition flex flex-col justify-between shadow-sm"
            >
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-tech">
                  <span className="bg-[#D71920] text-white px-2 py-0.5 font-black">{item.news_code}</span>
                  <span className="bg-[#101B2B] px-2 py-0.5 text-[#F4C542] font-bold uppercase">
                    {item.department}
                  </span>
                </div>

                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#D71920]">
                    {item.student_name}
                  </div>
                  <h2 className="text-lg font-extrabold text-[#111111] leading-snug mt-1">
                    {item.headline}
                  </h2>
                </div>

                <p className="text-xs text-[#444444] line-clamp-3 leading-relaxed">
                  {item.secondary_headline}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-bold uppercase">
                  <span className="text-[#111111] bg-[#F4C542] px-2 py-0.5">
                    Fictional Comedy
                  </span>
                  <span className="text-[#666666] font-mono-tech">
                    {item.production_status.replace(/_/g, " ")}
                  </span>
                </div>
              </div>

              <div className="px-5 py-3 bg-[#FAFAFA] border-t border-[#EEEEEE] flex items-center gap-2">
                <Link
                  to={`/archive/${item.id}`}
                  className="flex-1 text-center bg-[#101B2B] hover:bg-[#1b2d47] text-white text-xs font-bold uppercase py-2 inline-flex items-center justify-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#F4C542]" /> Read Full Report
                </Link>
                {item.linked_programme_id ? (
                  <Link
                    to={
                      item.published_broadcast_slug
                        ? `/broadcasts/${item.published_broadcast_slug}`
                        : hasRole("editor")
                        ? `/editor/programmes/${item.linked_programme_id}`
                        : `/archive/${item.id}`
                    }
                    className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black uppercase px-3 py-2 inline-flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    {item.published_broadcast_slug ? "Watch" : "Studio"}
                  </Link>
                ) : (
                  <button
                    onClick={() => {
                      if (hasRole("editor")) {
                        startBroadcastMutation.mutate(item.id);
                      } else {
                        navigate(`/archive/${item.id}`);
                      }
                    }}
                    disabled={startBroadcastMutation.isPending}
                    className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-3 py-2 inline-flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" /> Start Broadcast
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
