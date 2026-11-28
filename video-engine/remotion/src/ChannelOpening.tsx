import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export interface ChannelOpeningProps {
  headline: string;
  department: string;
  tagline: string;
}

export const ChannelOpening: React.FC<ChannelOpeningProps> = ({
  headline,
  department,
  tagline,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const barScale = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  const titleOpacity = interpolate(frame, [12, 35], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#07111F",
        color: "#FFFFFF",
        fontFamily: "Inter, Arial, sans-serif",
        justifyContent: "space-between",
        padding: 96,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div
          style={{
            backgroundColor: "#D71920",
            padding: "14px 28px",
            fontWeight: 900,
            fontSize: 34,
            letterSpacing: 3,
          }}
        >
          SOCH TAK • ಸೋಚ್ ಟಕ್
        </div>
        <div
          style={{
            backgroundColor: "#101B2B",
            borderLeft: "6px solid #F4C542",
            padding: "14px 24px",
            fontSize: 26,
            fontWeight: 700,
            color: "#F4C542",
            letterSpacing: 2,
          }}
        >
          {department.toUpperCase()}
        </div>
      </div>

      <div style={{ opacity: titleOpacity, transform: `scale(${0.95 + barScale * 0.05})` }}>
        <div style={{ fontSize: 24, letterSpacing: 4, color: "#E8EDF3", marginBottom: 20 }}>
          SOCH TAK TELEVISION NEWS • ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ!
        </div>
        <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1.12, maxWidth: 1500 }}>
          {headline}
        </div>
      </div>

      <div
        style={{
          borderTop: "4px solid #D71920",
          paddingTop: 22,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 22,
          color: "#F4C542",
          fontWeight: 700,
          letterSpacing: 2,
        }}
      >
        <span>{tagline}</span>
        <span>FICTIONAL COMEDY BROADCAST</span>
      </div>
    </AbsoluteFill>
  );
};
