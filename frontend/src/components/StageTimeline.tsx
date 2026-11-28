import React from "react";
import { Check, CircleDot, Clock } from "lucide-react";
import { ProductionTimeline } from "../types";

export const StageTimeline: React.FC<{ timeline: ProductionTimeline }> = ({ timeline }) => {
  return (
    <div className="bg-[#0D1B2A] border border-[#1E324A] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#F4C542]">
            Three-Step Publishing Workflow
          </div>
          <h3 className="text-lg font-bold text-white mt-0.5">
            {timeline.current_stage_label}
          </h3>
        </div>
        <div className="text-right">
          <div className="font-mono-tech text-2xl font-bold text-white">
            {timeline.progress_percent}%
          </div>
          <div className="text-xs text-[#E8EDF3]/60">Publishing Status</div>
        </div>
      </div>

      <div className="w-full h-2 bg-[#07111F] mb-5 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${
            timeline.current_stage === "PUBLISHED" ? "bg-emerald-500" : "bg-[#D71920]"
          }`}
          style={{ width: `${timeline.progress_percent}%` }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {timeline.stages.map((s) => (
          <div
            key={s.stage_code}
            className={`px-4 py-3 border text-xs flex items-center gap-2.5 ${
              s.state === "completed"
                ? "border-emerald-600/70 bg-emerald-950/40 text-emerald-200 font-semibold"
                : s.state === "in_progress"
                ? "border-[#F4C542] bg-[#F4C542]/15 text-white font-bold"
                : "border-[#1E324A] bg-[#07111F] text-[#E8EDF3]/55"
            }`}
          >
            {s.state === "completed" ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : s.state === "in_progress" ? (
              <CircleDot className="w-4 h-4 text-[#F4C542] shrink-0" />
            ) : (
              <Clock className="w-4 h-4 text-slate-500 shrink-0" />
            )}
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {timeline.assigned_people.length > 0 && (
        <div className="mt-4 pt-4 border-t border-[#1E324A]">
          <div className="text-xs font-bold uppercase tracking-wider text-[#E8EDF3]/70 mb-2">
            Optional Human Presenter Video Contributions
          </div>
          <div className="flex flex-wrap gap-2">
            {timeline.assigned_people.map((p) => (
              <span
                key={`${p.presenter_id}-${p.role_name}`}
                className="text-xs px-2.5 py-1 bg-[#07111F] border border-[#243B55] text-[#E8EDF3]"
              >
                <strong className="text-white">{p.display_name}</strong> · {p.role_name} ·{" "}
                <span className="text-[#F4C542] uppercase">{p.status.replace(/_/g, " ")}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
