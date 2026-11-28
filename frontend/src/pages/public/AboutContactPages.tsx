import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Mail, ShieldCheck, UserCheck, Send } from "lucide-react";
import { api, extractApiError } from "../../services/api";
import { useToast } from "../../hooks/useToast";

export const AboutUsPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white border-t-4 border-[#D71920] border border-[#DDDDDD] p-8 space-y-4">
        <div className="text-xs font-black uppercase tracking-widest text-[#D71920]">
          SOCH TAK • ಸೋಚ್ ಟಕ್
        </div>
        <h1 className="text-3xl font-black text-[#111111]">About SOCH TAK</h1>
        <p className="text-base font-bold text-[#101B2B]">
          ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ! • ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!
        </p>
        <p className="text-sm text-[#333333] leading-relaxed">
          SOCH TAK is an original Indian television-style friendship news platform celebrating lighthearted stories,
          campus humor, and shared memories. Built with a three-step instant publishing desk and a real human-presenter
          recording studio, every story is clearly labeled as harmless fictional comedy.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3">
          <div className="bg-[#F2F2F2] border border-[#DDDDDD] p-4 space-y-1">
            <div className="font-black text-xs uppercase text-[#D71920] inline-flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" /> Real Human Presenters
            </div>
            <p className="text-xs text-[#444444]">
              Zero AI avatars or synthetic faces. Anchors, reporters, and panelists record genuine video in Studio A.
            </p>
          </div>
          <div className="bg-[#F2F2F2] border border-[#DDDDDD] p-4 space-y-1">
            <div className="font-black text-xs uppercase text-[#101B2B] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D71920]" /> Consent &amp; Comedy Ethics
            </div>
            <p className="text-xs text-[#444444]">
              Submissions require consent confirmation, fictional comedy labeling, and administrator takedown controls.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { pushToast } = useToast();
  const [reason, setReason] = useState("General Newsroom Inquiry");
  const [targetId, setTargetId] = useState("general");
  const [details, setDetails] = useState("");
  const [isTakedown, setIsTakedown] = useState(false);

  const submitMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/moderation/reports", {
        target_type: "story",
        target_id: targetId || "general",
        reason,
        details,
        is_takedown_request: isTakedown,
      }),
    onSuccess: () => {
      pushToast({ type: "success", title: "Message received by SOCH TAK Desk" });
      setDetails("");
    },
    onError: (err) => pushToast({ type: "error", title: "Failed", message: extractApiError(err) }),
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white border-t-4 border-[#D71920] border border-[#DDDDDD] p-8 space-y-5">
        <div className="text-xs font-black uppercase tracking-widest text-[#D71920] inline-flex items-center gap-1.5">
          <Mail className="w-4 h-4" /> Contact SOCH TAK Newsroom
        </div>
        <h1 className="text-2xl font-black text-[#111111]">Editorial Feedback &amp; Privacy Takedowns</h1>
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-bold uppercase mb-1">Subject / Reason</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-sm text-[#111111]"
            />
          </div>
          <div>
            <label className="block font-bold uppercase mb-1">Story / News ID (Optional)</label>
            <input
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-sm text-[#111111]"
            />
          </div>
          <div>
            <label className="block font-bold uppercase mb-1">Message</label>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Write your feedback or takedown request..."
              className="w-full bg-[#F2F2F2] border border-[#CCCCCC] px-3 py-2 text-sm text-[#111111]"
            />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isTakedown} onChange={(e) => setIsTakedown(e.target.checked)} />
            <span>This is a privacy / media removal request</span>
          </label>
          <button
            onClick={() => details.trim() && submitMutation.mutate()}
            disabled={submitMutation.isPending}
            className="bg-[#D71920] hover:bg-[#A80F17] text-white text-xs font-black uppercase px-5 py-3 inline-flex items-center gap-2"
          >
            <Send className="w-4 h-4" /> Send to Newsroom
          </button>
        </div>
      </div>
    </div>
  );
};
