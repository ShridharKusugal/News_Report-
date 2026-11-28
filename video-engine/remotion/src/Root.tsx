import React from "react";
import { Composition } from "remotion";
import { ChannelOpening } from "./ChannelOpening";
import { ChannelClosing } from "./ChannelClosing";
import { LowerThirdOverlay } from "./LowerThirdOverlay";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ChannelOpening"
        component={ChannelOpening as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={240}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          headline: "SOCH TAK: ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ!",
          department: "BREAKING NEWS",
          tagline: "Every Friend Has a Story. Every Story Makes Headlines.",
        }}
      />
      <Composition
        id="ChannelClosing"
        component={ChannelClosing as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={240}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          credits: ["Aarav Mehta (Main Anchor)", "Neha Kapoor (Field Reporter)"],
          disclaimer:
            "SOCH TAK (ಸೋಚ್ ಟಕ್) — FICTIONAL COMEDY BROADCAST produced with consenting human presenters.",
        }}
      />
      <Composition
        id="LowerThirdOverlay"
        component={LowerThirdOverlay as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          presenterName: "Aarav Mehta",
          presenterRole: "Main News Anchor",
          headline: "The Great Late Arrival Incident",
          ticker: "FNN 24x7 COMEDY DESK +++ DEVELOPING FRIENDSHIP COVERAGE +++",
          department: "Breaking News",
        }}
      />
    </>
  );
};
