import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Share2,
  Copy,
  Radio,
  Upload,
  Clock,
  Mic,
  Captions,
} from "lucide-react";
import { api, resolveMediaUrl } from "../../services/api";
import { NewsStory } from "../../types";
import { useToast } from "../../hooks/useToast";

interface BreakingPkg {
  id: string;
  preferred_language: string;
  urgency_level: string;
  production_status: string;
  video_title: string;
  short_intro: string;
  female_anchor_script: string;
  anchor_name: string;
  assembled_video_url?: string | null;
  assembled_thumbnail_url?: string | null;
  assembled_duration_sec?: number | null;
  published_video_at?: string | null;
}

type BreakingStoryItem = NewsStory & { breaking_package?: BreakingPkg | null };

const BreakingVideoPlayer: React.FC<{ item: BreakingStoryItem }> = ({ item }) => {
  const { pushToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(item.breaking_package?.assembled_duration_sec || 0);
  const [speed, setSpeed] = useState(1);
  const [showCaptions, setShowCaptions] = useState(true);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
  }, [item.id]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const handleSpeed = (s: number) => {
    setSpeed(s);
    if (videoRef.current) videoRef.current.playbackRate = s;
  };

  const handleFullscreen = () => {
    const el = videoRef.current;
    if (el?.requestFullscreen) el.requestFullscreen();
  };

  const shareUrl = `${window.location.origin}/breaking-news/${item.id}`;
  const videoUrl = resolveMediaUrl(item.breaking_package?.assembled_video_url);
  const sc = item.latest_script;

  return (
    <div className="bg-[#101B2B] text-white border-2 border-[#D71920] shadow-xl">
      <div className="relative bg-black aspect-video group">
        <video
          ref={videoRef}
          src={videoUrl}
          poster={item.breaking_package?.assembled_thumbnail_url ? resolveMediaUrl(item.breaking_package.assembled_thumbnail_url) : undefined}
          playsInline
          onClick={togglePlay}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || duration)}
          onEnded={() => setPlaying(false)}
          className="w-full h-full object-contain cursor-pointer"
        />

        <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
          <span className="bg-[#D71920] text-white text-[11px] font-black uppercase px-2.5 py-1 inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 fnn-live-dot" /> BREAKING NEWS • ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ
          </span>
          <span className="bg-[#101B2B]/90 text-[#F4C542] text-[10px] font-bold uppercase px-2 py-1 border border-white/20">
            SOCH TAK • FICTIONAL COMEDY
          </span>
        </div>

        {showCaptions && item.breaking_package?.female_anchor_script && (
          <div className="absolute bottom-14 inset-x-6 text-center pointer-events-none">
            <span className="inline-block bg-black/80 text-white text-xs sm:text-sm px-3 py-1.5 max-w-2xl leading-snug border-l-2 border-[#F4C542]">
              {item.breaking_package.female_anchor_script.slice(0, 180)}
              {item.breaking_package.female_anchor_script.length > 180 ? "..." : ""}
            </span>
          </div>
        )}

        {/* Custom Broadcast Player Controls */}
        <div className="bg-[#09111C]/95 border-t border-white/15 px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs">
          <button onClick={togglePlay} className="bg-[#D71920] hover:bg-[#A80F17] p-1.5 text-white" aria-label="Play or pause">
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.2}
            value={currentTime}
            onChange={(e) => {
              const val = Number(e.target.value);
              setCurrentTime(val);
              if (videoRef.current) videoRef.current.currentTime = val;
            }}
            className="flex-1 accent-[#D71920] cursor-pointer"
          />

          <span className="font-mono-tech text-[11px] text-white/80">
            {Math.floor(currentTime)}s / {Math.round(duration)}s
          </span>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (videoRef.current) videoRef.current.muted = next;
              }}
              className="p-1 hover:text-[#F4C542]"
              aria-label="Toggle mute"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                setMuted(v === 0);
                if (videoRef.current) {
                  videoRef.current.volume = v;
                  videoRef.current.muted = v === 0;
                }
              }}
              className="w-16 accent-[#F4C542]"
            />
          </div>

          <select
            value={speed}
            onChange={(e) => handleSpeed(Number(e.target.value))}
            className="bg-[#101B2B] border border-white/20 px-1.5 py-1 text-[11px]"
          >
            <option value={0.75}>0.75× Speed</option>
            <option value={1}>1× Normal</option>
            <option value={1.25}>1.25× Speed</option>
            <option value={1.5}>1.5× Speed</option>
          </select>

          <button
            onClick={() => setShowCaptions((c) => !c)}
            className={`p-1.5 border ${showCaptions ? "border-[#F4C542] text-[#F4C542]" : "border-white/20 text-white/60"}`}
            title="Toggle anchor captions"
          >
            <Captions className="w-4 h-4" />
          </button>

          <button onClick={handleFullscreen} className="p-1.5 hover:text-[#F4C542]" title="Fullscreen">
            <Maximize className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="bg-[#D71920] px-2 py-0.5 uppercase">{item.category_name}</span>
            <span className="text-[#F4C542] inline-flex items-center gap-1">
              <Mic className="w-3.5 h-3.5" /> Anchor: {item.breaking_package?.anchor_name || "Human Female Anchor"}
            </span>
            <span className="text-white/60 font-mono-tech">
              {item.breaking_package?.published_video_at
                ? new Date(item.breaking_package.published_video_at).toLocaleString()
                : item.published_at
                ? new Date(item.published_at).toLocaleString()
                : ""}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(shareUrl).catch(() => {});
                pushToast({ type: "success", title: "Broadcast link copied" });
              }}
              className="bg-[#09111C] border border-white/20 hover:border-[#F4C542] px-3 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Link
            </button>
            <button
              onClick={async () => {
                if (navigator.share) {
                  await navigator.share({ title: sc?.headline || item.title || "SOCH TAK Breaking News", url: shareUrl }).catch(() => {});
                } else {
                  await navigator.clipboard.writeText(shareUrl).catch(() => {});
                  pushToast({ type: "success", title: "Link copied for sharing" });
                }
              }}
              className="bg-[#D71920] hover:bg-[#A80F17] px-3 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
          </div>
        </div>

        <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
          {sc?.headline || item.breaking_package?.video_title || item.title}
        </h2>
        <p className="text-sm text-white/80 leading-relaxed">
          {sc?.story_summary || item.breaking_package?.short_intro || item.incident_description}
        </p>
      </div>
    </div>
  );
};

export const BreakingNewsFeedPage: React.FC = () => {
  const { storyId } = useParams();

  const { data: feed = [], isLoading } = useQuery({
    queryKey: ["public-breaking-videos"],
    queryFn: async () => (await api.get<BreakingStoryItem[]>("/api/breaking-news/public")).data,
  });

  const featured = (storyId ? feed.find((f) => f.id === storyId) : feed[0]) || feed[0] || null;
  const remaining = featured ? feed.filter((f) => f.id !== featured.id) : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* SOCH TAK Breaking Masthead */}
      <div className="bg-[#101B2B] text-white border-t-4 border-[#D71920] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 bg-[#D71920] px-2.5 py-1 text-[11px] font-black uppercase tracking-widest mb-2">
            <Radio className="w-3.5 h-3.5 fnn-live-dot" /> SOCH TAK – ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ
          </div>
          <h1 className="text-3xl font-black">Breaking News Video Broadcasts</h1>
          <p className="text-xs sm:text-sm text-white/80 mt-1">
            Real human female anchor narration • Kannada, English &amp; Hindi • Uploaded incident photos &amp; videos • Fictional Comedy
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/breaking-news/studio"
            className="bg-[#13263B] hover:bg-[#1A334E] border border-white/25 text-[#F4C542] text-xs font-black uppercase tracking-wider px-4 py-3 inline-flex items-center gap-2"
          >
            <Mic className="w-4 h-4" /> Production Studio
          </Link>
          <Link
            to="/breaking-news/submit"
            className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase tracking-wider px-5 py-3 inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" /> Submit Breaking News
          </Link>
        </div>
      </div>

      {/* Main Featured Video Broadcast */}
      {isLoading ? (
        <div className="aspect-video bg-[#101B2B] animate-pulse" />
      ) : featured ? (
        <BreakingVideoPlayer item={featured} />
      ) : (
        <div className="bg-[#101B2B] text-white border-2 border-[#D71920] p-10 text-center space-y-4">
          <Radio className="w-10 h-10 text-[#D71920] mx-auto" />
          <h2 className="text-xl font-black">No Approved Breaking News Videos Published Yet</h2>
          <p className="text-sm text-white/75 max-w-xl mx-auto">
            Breaking News broadcasts require a genuine human female anchor voice recording assembled with uploaded
            photos/videos. Submit a Breaking News story now and record narration in Studio A!
          </p>
          <Link
            to="/breaking-news/submit"
            className="inline-flex items-center gap-2 bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-5 py-3"
          >
            <Upload className="w-4 h-4" /> Submit Breaking News Story
          </Link>
        </div>
      )}

      {/* Continuous Breaking News Video Feed */}
      {remaining.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b-2 border-[#D71920] pb-2">
            <h2 className="text-xl font-black uppercase text-[#111111]">Latest Breaking News Videos</h2>
            <span className="text-xs font-mono-tech text-[#555555]">{feed.length} PUBLISHED VIDEOS</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {remaining.map((item) => (
              <Link
                key={item.id}
                to={`/breaking-news/${item.id}`}
                className="bg-white border border-[#DDDDDD] hover:border-[#D71920] transition group flex flex-col shadow-sm"
              >
                <div className="aspect-video bg-[#101B2B] relative overflow-hidden">
                  {item.breaking_package?.assembled_thumbnail_url && (
                    <img
                      src={resolveMediaUrl(item.breaking_package.assembled_thumbnail_url)}
                      alt={item.latest_script?.headline || item.friend_display_name}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute top-2.5 left-2.5 bg-[#D71920] text-white text-[10px] font-black uppercase px-2 py-0.5">
                    BREAKING NEWS
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 bg-black/85 text-white text-[11px] font-mono-tech px-2 py-0.5 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#F4C542]" />
                    {Math.round(item.breaking_package?.assembled_duration_sec || 0)}s
                  </span>
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/40 transition">
                    <span className="w-12 h-12 bg-[#D71920] flex items-center justify-center border border-white">
                      <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                    </span>
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase text-[#D71920]">
                    Anchor: {item.breaking_package?.anchor_name} • {item.category_name}
                  </div>
                  <h3 className="font-extrabold text-base text-[#111111] group-hover:text-[#D71920] leading-snug">
                    {item.latest_script?.headline || item.title}
                  </h3>
                  <p className="text-xs text-[#444444] line-clamp-2">
                    {item.latest_script?.story_summary || item.incident_description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
