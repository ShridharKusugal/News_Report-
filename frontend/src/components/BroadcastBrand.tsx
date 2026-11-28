import React from "react";
import { useLanguage } from "../hooks/useLanguage";

export const FnnLogo: React.FC<{ compact?: boolean; darkSurface?: boolean }> = ({
  compact = false,
  darkSurface = false,
}) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Original SOCH TAK Broadcast Emblem + Wordmark */}
      <div className="relative bg-[#D71920] text-white font-black tracking-tighter px-3 py-1.5 leading-none flex items-center gap-2 border-b-4 border-[#A80F17] shadow-sm">
        <svg viewBox="0 0 28 28" className="w-5 h-5 shrink-0" aria-hidden="true">
          <polygon points="14,2 26,14 14,26 2,14" fill="#101B2B" stroke="#F4C542" strokeWidth="2" />
          <circle cx="14" cy="14" r="4" fill="#FFFFFF" />
        </svg>
        <span className="text-lg sm:text-xl tracking-tight font-black">SOCH TAK</span>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className={`font-black text-sm tracking-tight ${darkSurface ? "text-white" : "text-[#111111]"}`}>
            ಸೋಚ್ ಟಕ್
          </span>
          <span className="text-[10px] font-bold text-[#D71920] mt-0.5 tracking-wide">
            ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ!
          </span>
        </div>
      )}
    </div>
  );
};

export const BreakingTicker: React.FC<{ items: string[] }> = ({ items }) => {
  const { t } = useLanguage();
  const safeItems =
    items.length > 0
      ? items
      : [
          "ಈಗಿನ ಪ್ರಮುಖ ಸುದ್ದಿ! • SOCH TAKನಲ್ಲಿ ಇಂದಿನ ಪ್ರಮುಖ ಸುದ್ದಿಗಳು!",
          "ಕ್ಯಾಂಪಸ್ನಲ್ಲಿ ಹೊಸ ಸಂಚಲನ! • ಸ್ನೇಹಿತರ ನಡುವೆ ಭಾರೀ ಚರ್ಚೆ!",
        ];
  const doubled = [...safeItems, ...safeItems];

  return (
    <div className="bg-[#D71920] text-white border-t border-[#A80F17] flex items-stretch overflow-hidden h-9">
      <div className="bg-[#111111] text-white px-3.5 sm:px-4 flex items-center gap-2 font-black text-[11px] tracking-widest shrink-0 z-10 border-r-2 border-[#F4C542]">
        <span className="w-2 h-2 rounded-full bg-[#D71920] fnn-live-dot" />
        {t("breakingLabel")}
      </div>
      <div className="flex-1 overflow-hidden flex items-center relative">
        <div className="fnn-ticker-track text-xs font-bold tracking-wide text-white">
          {doubled.map((item, idx) => (
            <span key={idx} className="inline-flex items-center mx-6">
              <span className="text-[#F4C542] mr-3 font-black">◆</span>
              {item}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
