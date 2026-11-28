export function downloadBroadcastNewsCard(opts: {
  code: string;
  department: string;
  subjectName: string;
  headline: string;
  summary: string;
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Navy studio backdrop
  ctx.fillStyle = "#101B2B";
  ctx.fillRect(0, 0, 1200, 630);

  // Red top band
  ctx.fillStyle = "#D71920";
  ctx.fillRect(0, 0, 1200, 88);
  ctx.fillStyle = "#F4C542";
  ctx.fillRect(0, 88, 1200, 6);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 38px Inter, Arial, sans-serif";
  ctx.fillText("SOCH TAK | ಸೋಚ್ ಟಕ್", 48, 58);

  ctx.fillStyle = "#111111";
  ctx.fillRect(880, 22, 272, 44);
  ctx.fillStyle = "#F4C542";
  ctx.font = "800 18px Inter, Arial, sans-serif";
  ctx.fillText("FICTIONAL COMEDY", 914, 51);

  // Department & Code
  ctx.fillStyle = "#D71920";
  ctx.fillRect(48, 130, 360, 42);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 20px Inter, Arial, sans-serif";
  ctx.fillText(`${opts.code} • ${opts.department.toUpperCase()}`.slice(0, 34), 64, 158);

  ctx.fillStyle = "#F4C542";
  ctx.font = "800 24px Inter, Arial, sans-serif";
  ctx.fillText(`SPOTLIGHT: ${opts.subjectName.toUpperCase()}`, 48, 218);

  // Wrapped headline
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 44px Inter, Arial, sans-serif";
  const words = opts.headline.split(" ");
  let line = "";
  let y = 282;
  let lineCount = 0;
  for (const w of words) {
    const test = `${line} ${w}`.trim();
    if (ctx.measureText(test).width > 1100 && line) {
      ctx.fillText(line, 48, y);
      y += 54;
      line = w;
      lineCount += 1;
      if (lineCount >= 3) break;
    } else {
      line = test;
    }
  }
  if (line && lineCount < 4) ctx.fillText(line, 48, y);

  // Summary
  ctx.fillStyle = "#E8EDF3";
  ctx.font = "500 22px Inter, Arial, sans-serif";
  ctx.fillText(opts.summary.slice(0, 95) + (opts.summary.length > 95 ? "..." : ""), 48, 490);

  // Footer
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 548, 1200, 82);
  ctx.fillStyle = "#F4C542";
  ctx.font = "700 20px Inter, Arial, sans-serif";
  ctx.fillText("ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! • Every Friend Has a Story. Every Story Makes Headlines.", 48, 596);

  const link = document.createElement("a");
  link.download = `sochtak_${opts.code.toLowerCase()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
