import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const OUTPUT_DIR = path.join(ROOT, "videos");
const BUILD_DIR = path.join(ROOT, "build");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(BUILD_DIR, { recursive: true });

// Ensure newly installed binaries are discoverable in PATH
const extraPaths = [
  "C:\\Program Files\\nodejs",
  "C:\\Users\\pc3\\AppData\\Roaming\\npm",
  "C:\\Users\\pc3\\AppData\\Local\\Programs\\Python\\Python312\\Scripts",
  "C:\\Users\\pc3\\AppData\\Local\\Programs\\Python\\Python312",
];
const currentPath = process.env.PATH || "";
for (const p of extraPaths) {
  if (process.platform === "win32" && !currentPath.toLowerCase().includes(p.toLowerCase())) {
    process.env.PATH = `${p};${process.env.PATH}`;
  }
}

function getKstDateInfo() {
  const now = new Date();
  const kstStr = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const weekdayStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    weekday: "short",
  }).format(now);
  const map = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  return { date: kstStr, dayIndex: map[weekdayStr] ?? 0 };
}

function parseSrtTime(t) {
  const [hms, ms] = t.trim().split(",");
  const [h, m, s] = hms.split(":").map(Number);
  return h * 3600 + m * 60 + s + Number(ms) / 1000;
}

function parseSrt(content) {
  const blocks = content.trim().split(/\r?\n\r?\n/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    if (lines.length < 3) continue;
    const m = lines[1].match(/(.+?)\s*-->\s*(.+)/);
    if (!m) continue;
    const start = parseSrtTime(m[1]);
    const end = parseSrtTime(m[2]);
    const text = lines.slice(2).join(" ").trim();
    if (text) cues.push({ start, end, text });
  }
  return cues;
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHtml(item, totalDuration, cues, dateLabel) {
  const ts = item.themeStyle || {};
  const bgStyle = ts.bg || "linear-gradient(165deg, #0a0e16 0%, #111927 48%, #090d14 100%)";
  const a1 = ts.accent1 || "#f59e0b";
  const a2 = ts.accent2 || "#ea580c";
  const badgeBg = ts.badgeBg || "linear-gradient(135deg, #f59e0b, #d97706)";
  const ctaText = ts.ctaText || "#0b0f17";
  const dur = totalDuration.toFixed(2);
  const cueHtml = cues
    .map((c, idx) => {
      const start = c.start.toFixed(2);
      const d = Math.max(0.4, c.end - c.start).toFixed(2);
      return `      <div class="clip cue" data-start="${start}" data-duration="${d}" data-track-index="4" id="cue-${idx}">
        <span class="cue-text">${escapeHtml(c.text)}</span>
      </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920, initial-scale=1.0" />
  <title>태선상사 릴스 - ${escapeHtml(item.theme)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px;
      height: 1920px;
      overflow: hidden;
      background: #0b0f17;
      font-family: "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", "맑은 고딕", sans-serif;
      color: #ffffff;
    }

    #root {
      position: relative;
      width: 1080px;
      height: 1920px;
      overflow: hidden;
      background: ${bgStyle};
    }

    /* Subtle automotive diagonal grid */
    .bg-grid {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
      background-size: 64px 64px;
      pointer-events: none;
    }

    .progress-track {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 10px;
      background: rgba(255, 255, 255, 0.08);
      z-index: 20;
    }
    .progress-bar {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, ${a1}, ${a2});
      animation: fillBar ${dur}s linear forwards;
    }
    @keyframes fillBar {
      from { width: 0%; }
      to { width: 100%; }
    }

    .clip {
      position: absolute;
      left: 0;
      top: 0;
      width: 1080px;
      height: 1920px;
    }

    /* Main safe-area container */
    .layout {
      position: absolute;
      top: 90px;
      bottom: 265px;
      left: 72px;
      right: 72px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      z-index: 5;
    }

    /* Header */
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      animation: fadeDown 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 16px;
      background: rgba(255,255,255,0.07);
      border: 1.5px solid rgba(255,255,255,0.14);
      padding: 16px 28px;
      border-radius: 999px;
      backdrop-filter: blur(8px);
    }
    .brand-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #fbbf24;
      box-shadow: 0 0 18px rgba(251,191,36,0.9);
    }
    .brand-name {
      font-size: 38px;
      font-weight: 800;
      letter-spacing: -0.5px;
      color: #ffffff;
    }
    .badge {
      background: ${badgeBg};
      color: #0b0f17;
      font-size: 30px;
      font-weight: 900;
      padding: 16px 28px;
      border-radius: 999px;
      letter-spacing: -0.3px;
      box-shadow: 0 10px 28px rgba(245,158,11,0.35);
    }

    /* Hero Hook */
    .hero {
      margin-top: 20px;
      animation: fadeUp 0.65s 0.08s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .mobis-strip {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      background: rgba(59, 130, 246, 0.16);
      border: 2px solid rgba(96, 165, 250, 0.65);
      border-radius: 18px;
      padding: 12px 24px;
      margin-bottom: 18px;
      box-shadow: 0 8px 24px rgba(37, 99, 235, 0.25);
    }
    .mobis-strip-text {
      font-size: 32px;
      font-weight: 900;
      color: #93c5fd;
      letter-spacing: -0.4px;
    }
    .hook {
      font-size: 70px;
      font-weight: 900;
      line-height: 1.16;
      letter-spacing: -2px;
      color: #ffffff;
      text-shadow: 0 10px 30px rgba(0,0,0,0.45);
    }
    .accent-line {
      margin-top: 20px;
      width: 140px;
      height: 8px;
      border-radius: 999px;
      background: linear-gradient(90deg, #60a5fa, #f59e0b, #10b981);
    }

    /* Product Cards */
    .cards {
      display: flex;
      flex-direction: column;
      gap: 18px;
      margin-top: 6px;
    }
    .section-label {
      font-size: 26px;
      font-weight: 800;
      color: #94a3b8;
      letter-spacing: 0.5px;
      margin-bottom: -4px;
    }
    .card {
      display: flex;
      align-items: center;
      gap: 26px;
      background: rgba(255,255,255,0.06);
      border: 2px solid rgba(255,255,255,0.12);
      border-radius: 26px;
      padding: 22px 30px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.28);
    }
    .card-1 { animation: slideIn 0.6s 0.35s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .card-2 { animation: slideIn 0.6s 0.65s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .card-3 { animation: slideIn 0.6s 0.95s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .card-addon {
      margin-top: 8px;
      background: linear-gradient(135deg, rgba(16,185,129,0.18), rgba(16,185,129,0.07));
      border: 2px solid rgba(16,185,129,0.55);
      animation: slideIn 0.65s 1.35s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .icon-box {
      width: 96px;
      height: 96px;
      border-radius: 24px;
      background: rgba(245,158,11,0.16);
      border: 1.5px solid rgba(251,191,36,0.38);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .card-addon .icon-box {
      background: rgba(16,185,129,0.22);
      border-color: rgba(52,211,153,0.55);
    }

    .card-body {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .card-title {
      font-size: 46px;
      font-weight: 900;
      color: #ffffff;
      letter-spacing: -1px;
    }
    .card-sub {
      font-size: 28px;
      font-weight: 600;
      color: #cbd5e1;
    }
    .pill-include {
      margin-left: auto;
      font-size: 24px;
      font-weight: 800;
      color: #fbbf24;
      background: rgba(245,158,11,0.16);
      padding: 10px 20px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .pill-addon {
      margin-left: auto;
      font-size: 24px;
      font-weight: 900;
      color: #052e16;
      background: #34d399;
      padding: 10px 20px;
      border-radius: 999px;
      flex-shrink: 0;
    }

    /* VIN Notice Banner */
    .vin-banner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      background: rgba(251, 191, 36, 0.14);
      border: 2px solid rgba(251, 191, 36, 0.58);
      border-radius: 22px;
      padding: 20px 28px;
      margin-bottom: 16px;
      animation: fadeUp 0.6s 1.55s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .vin-text {
      font-size: 31px;
      font-weight: 800;
      color: #fde68a;
      letter-spacing: -0.5px;
    }
    .vin-text strong {
      color: #ffffff;
      font-weight: 900;
    }

    /* CTA Box */
    .cta {
      background: linear-gradient(135deg, ${a1} 0%, ${a2} 100%);
      border-radius: 30px;
      padding: 30px 38px;
      box-shadow: 0 22px 54px rgba(0,0,0,0.42);
      color: ${ctaText};
      animation: fadeUp 0.65s 1.75s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .cta-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
    }
    .cta-label {
      font-size: 32px;
      font-weight: 900;
      letter-spacing: -0.5px;
    }
    .cta-brand {
      font-size: 30px;
      font-weight: 800;
      background: rgba(11,15,23,0.16);
      padding: 8px 20px;
      border-radius: 999px;
    }
    .phone-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
    }
    .phone {
      font-size: 54px;
      font-weight: 900;
      letter-spacing: -1.5px;
      color: ${ctaText};
    }
    .phone-divider {
      width: 4px;
      height: 50px;
      background: rgba(11,15,23,0.28);
      border-radius: 999px;
    }

    /* Synced Subtitles */
    .cue {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding: 0 60px 68px 60px;
      z-index: 15;
      pointer-events: none;
    }
    .cue-text {
      display: inline-block;
      max-width: 940px;
      text-align: center;
      font-size: 35px;
      font-weight: 800;
      line-height: 1.32;
      color: #ffffff;
      background: rgba(0, 0, 0, 0.78);
      border: 1.5px solid rgba(255,255,255,0.16);
      padding: 14px 28px;
      border-radius: 20px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.4);
    }

    @keyframes fadeDown {
      from { opacity: 0; transform: translateY(-28px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(36px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes slideIn {
      from { opacity: 0; transform: translateX(-40px); }
      to { opacity: 1; transform: translateX(0); }
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="root" data-width="1080" data-height="1920" data-start="0" data-duration="${dur}" data-no-timeline>
    <div class="bg-grid"></div>
    <div class="progress-track"><div class="progress-bar"></div></div>

    <div id="main-scene" class="clip" data-start="0" data-duration="${dur}" data-track-index="1">
      <div class="layout">
        <div>
          <div class="header">
            <div class="brand">
              <div class="brand-dot"></div>
              <div class="brand-name">태선상사</div>
            </div>
            <div class="badge">${escapeHtml(item.badge)}</div>
          </div>

          <div class="hero">
            <div class="mobis-strip">
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <path d="m9 12 2 2 4-4"></path>
              </svg>
              <span class="mobis-strip-text">${escapeHtml(dateLabel)} · 현대모비스 정품만 취급</span>
            </div>
            <h1 class="hook">${item.hook}</h1>
            <div class="accent-line"></div>
          </div>
        </div>

        <div class="cards">
          <div class="section-label">기본 세트 구성 (3종)</div>

          <div class="card card-1">
            <div class="icon-box">
              <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path>
              </svg>
            </div>
            <div class="card-body">
              <div class="card-title">엔진오일</div>
              <div class="card-sub">부드러운 주행 · 엔진 보호</div>
            </div>
            <div class="pill-include">포함</div>
          </div>

          <div class="card card-2">
            <div class="icon-box">
              <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="6" y="3" width="12" height="18" rx="3"></rect>
                <line x1="6" y1="8" x2="18" y2="8"></line>
                <line x1="6" y1="12" x2="18" y2="12"></line>
                <line x1="6" y1="16" x2="18" y2="16"></line>
              </svg>
            </div>
            <div class="card-body">
              <div class="card-title">엔진오일필터</div>
              <div class="card-sub">불순물 완벽 여과</div>
            </div>
            <div class="pill-include">포함</div>
          </div>

          <div class="card card-3">
            <div class="icon-box">
              <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9.59 4.59A2 2 0 1 1 11 8H2"></path>
                <path d="M12.59 19.41A2 2 0 1 0 14 16H2"></path>
                <path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"></path>
              </svg>
            </div>
            <div class="card-body">
              <div class="card-title">에어필터</div>
              <div class="card-sub">깨끗한 흡기 · 컨디션 유지</div>
            </div>
            <div class="pill-include">포함</div>
          </div>

          <div class="section-label" style="margin-top: 10px; color: #34d399;">선택 추가구성</div>
          <div class="card card-addon">
            <div class="icon-box">
              <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="12" y1="2" x2="12" y2="22"></line>
                <line x1="2" y1="12" x2="22" y2="12"></line>
                <path d="m4.93 4.93 14.14 14.14"></path>
                <path d="m19.07 4.93-14.14 14.14"></path>
              </svg>
            </div>
            <div class="card-body">
              <div class="card-title">에어컨필터</div>
              <div class="card-sub">실내 공기 케어 추가 가능</div>
            </div>
            <div class="pill-addon">+ 추가구성</div>
          </div>
        </div>

        <div>
          <div class="vin-banner">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
            <span class="vin-text"><strong>차대번호</strong>를 알고 계시면 더 빠른 구매가 가능합니다!</span>
          </div>

          <div class="cta">
            <div class="cta-top">
              <div class="cta-label">📞 지금 바로 주문 · 문의</div>
              <div class="cta-brand">태선상사</div>
            </div>
            <div class="phone-row">
              <div class="phone">042-527-2816</div>
              <div class="phone-divider"></div>
              <div class="phone">042-527-2817</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Narration Audio -->
    <audio id="narration-audio" src="./build/narration.mp3" data-start="0" data-duration="${Math.max(1, totalDuration - 1.2).toFixed(2)}" data-volume="1" data-track-index="2"></audio>

    <!-- Synced Subtitles -->
${cueHtml}
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    window.__timelines["root"] = { duration: () => ${dur}, seek: () => {}, play: () => {}, pause: () => {} };
  </script>
</body>
</html>
`;
}

function main() {
  const args = process.argv.slice(2);
  const dayArg = args.find((a) => a.startsWith("--day="));
  const skipRender = args.includes("--skip-render");
  const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts.json"), "utf-8"));
  const { date, dayIndex } = getKstDateInfo();
  const startOfYear = new Date(date.slice(0, 4) + "-01-01T00:00:00+09:00");
  const todayKst = new Date(date + "T00:00:00+09:00");
  const dayOfYear = Math.floor((todayKst - startOfYear) / 86400000);
  const idx = dayArg ? Number(dayArg.split("=")[1]) % scripts.length : dayOfYear % scripts.length;
  const item = scripts[idx];

  console.log(`[1/4] Selected script: ${item.id} (${item.theme}) for ${date}`);

  const audioPath = path.join(BUILD_DIR, "narration.mp3");
  const srtPath = path.join(BUILD_DIR, "narration.srt");

  // Generate TTS audio + SRT subtitles with Edge-TTS
  console.log("[2/4] Generating Edge-TTS voiceover...");
  execFileSync(
    process.platform === "win32" ? "edge-tts.exe" : "edge-tts",
    [
      "--voice", item.voice,
      `--rate=${item.rate}`,
      "--text", item.script,
      "--write-media", audioPath,
      "--write-subtitles", srtPath,
    ],
    { stdio: "inherit" }
  );

  // Probe audio duration via ffprobe
  const durOut = execFileSync(
    process.platform === "win32" ? "ffprobe.exe" : "ffprobe",
    [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      audioPath,
    ],
    { encoding: "utf-8" }
  ).trim();
  const audioDuration = parseFloat(durOut);
  const totalDuration = Math.ceil((audioDuration + 1.2) * 10) / 10;
  console.log(`[2/4] Audio duration: ${audioDuration.toFixed(2)}s (composition: ${totalDuration}s)`);

  let cues = [];
  if (fs.existsSync(srtPath)) {
    cues = parseSrt(fs.readFileSync(srtPath, "utf-8"));
  }

  // Write HyperFrames composition
  const kstDays = ["월", "화", "수", "목", "금", "토", "일"];
  const dateLabel = `${date.replace(/-/g, ".")} (${kstDays[dayIndex]})`;
  const html = buildHtml(item, totalDuration, cues, dateLabel);
  fs.writeFileSync(path.join(ROOT, "index.html"), html, "utf-8");
  console.log("[3/4] Wrote index.html");

  const outputMp4 = path.join(OUTPUT_DIR, `taeseon-reel-${date}.mp4`);
  const meta = {
    date,
    scriptId: item.id,
    theme: item.theme,
    duration: totalDuration,
    audioDuration: Number(audioDuration.toFixed(2)),
    videoPath: outputMp4,
    publicUrl: `https://meyo426.github.io/taeseon-reels-media/videos/taeseon-reel-${date}.mp4`,
    caption: item.caption,
  };
  fs.writeFileSync(path.join(ROOT, "latest_meta.json"), JSON.stringify(meta, null, 2), "utf-8");

  if (skipRender) {
    console.log("[4/4] Skipped render (--skip-render).");
    return;
  }

  console.log(`[4/4] Rendering video to ${outputMp4}...`);
  if (process.platform === "win32") {
    execFileSync("cmd.exe", ["/c", "hyperframes.cmd", "render", "-o", outputMp4], { cwd: ROOT, stdio: "inherit" });
  } else {
    execFileSync("hyperframes", ["render", "-o", outputMp4], { cwd: ROOT, stdio: "inherit" });
  }
  const fastMp4 = outputMp4.replace(/\.mp4$/i, ".faststart.mp4");
  const ffmpegBin = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  execFileSync(ffmpegBin, ["-y", "-i", outputMp4, "-c", "copy", "-movflags", "+faststart", fastMp4], { stdio: "ignore" });
  fs.renameSync(fastMp4, outputMp4);
  console.log(`Done! Output: ${outputMp4}`);
}

main();
