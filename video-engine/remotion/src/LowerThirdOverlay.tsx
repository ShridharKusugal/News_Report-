import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

export interface LowerThirdProps {
  presenterName: string;
  presenterRole: string;
  headline: string;
  ticker: string;
  department: string;
}

export const LowerThirdOverlay: React.FC<LowerThirdProps> = ({
  presenterName,
  presenterRole,
  headline,
  ticker,
  department,
}) => {
  const frame = useCurrentFrame();
  const slideX = interpolate(frame, [0, 18], [-120, 0], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ fontFamily: "Inter, Arial, sans-serif", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: 42,
          left: 56,
          backgroundColor: "#D71920",
          color: "#FFFFFF",
          padding: "10px 22px",
          fontWeight: 900,
          fontSize: 22,
          letterSpacing: 2,
        }}
      >
        SOCH TAK | {department.toUpperCase()}
      </div>

      <div
        style={{
          position: "absolute",
          top: 42,
          right: 56,
          backgroundColor: "rgba(16,27,43,0.90)",
          color: "#F4C542",
          padding: "10px 22px",
          fontWeight: 800,
          fontSize: 20,
          letterSpacing: 2,
        }}
      >
        SOCH TAK • ಸೋಚ್ ಟಕ್ • COMEDY
      </div>

      <div
        style={{
          position: "absolute",
          bottom: 98,
          left: 56,
          right: 56,
          transform: `translateX(${slideX}px)`,
          borderLeft: "12px solid #D71920",
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(13,27,42,0.92)",
            color: "#FFFFFF",
            padding: "14px 24px",
            fontSize: 28,
            fontWeight: 800,
          }}
        >
          {presenterName} — {presenterRole}
        </div>
        <div
          style={{
            backgroundColor: "rgba(232,237,243,0.95)",
            color: "#07111F",
            padding: "10px 24px",
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          {headline}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 64,
          display: "flex",
          alignItems: "center",
          backgroundColor: "#07111F",
          color: "#F4C542",
          fontWeight: 700,
          fontSize: 21,
        }}
      >
        <div
          style={{
            backgroundColor: "#D71920",
            color: "#FFFFFF",
            height: "100%",
            display: "flex",
            alignItems: "center",
            padding: "0 28px",
            fontWeight: 900,
            letterSpacing: 2,
          }}
        >
          BREAKING NEWS
        </div>
        <div style={{ padding: "0 28px", whiteSpace: "nowrap", overflow: "hidden" }}>{ticker}</div>
      </div>
    </AbsoluteFill>
  );
};
