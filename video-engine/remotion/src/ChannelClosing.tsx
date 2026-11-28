import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

export interface ChannelClosingProps {
  credits: string[];
  disclaimer: string;
}

export const ChannelClosing: React.FC<ChannelClosingProps> = ({ credits, disclaimer }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#07111F",
        color: "#FFFFFF",
        fontFamily: "Inter, Arial, sans-serif",
        padding: 96,
        justifyContent: "space-between",
        opacity,
      }}
    >
      <div style={{ borderBottom: "4px solid #D71920", paddingBottom: 24 }}>
        <span
          style={{
            backgroundColor: "#D71920",
            padding: "10px 22px",
            fontWeight: 900,
            fontSize: 28,
            letterSpacing: 3,
          }}
        >
          SOCH TAK • ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!
        </span>
      </div>

      <div>
        <div style={{ fontSize: 42, fontWeight: 800, marginBottom: 28 }}>
          HUMAN BROADCAST TEAM
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          {credits.map((c, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor: "#0D1B2A",
                borderLeft: "5px solid #F4C542",
                padding: "16px 24px",
                fontSize: 26,
              }}
            >
              {c}
            </div>
          ))}
        </div>
      </div>

      <div style={{ fontSize: 20, color: "#E8EDF3", borderTop: "2px solid #1E3A5F", paddingTop: 18 }}>
        {disclaimer}
      </div>
    </AbsoluteFill>
  );
};
