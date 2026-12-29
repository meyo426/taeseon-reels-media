import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const OUTPUT_DIR = path.join(ROOT, "videos");
const BUILD_DIR = path.join(ROOT, "build");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(BUILD_DIR, { recursive: true });

if (process.platform === "win32") {
  const extraPaths = [
    "C:\\Program Files\\nodejs",
    "C:\\Users\\pc3\\AppData\\Roaming\\npm",
    "C:\\Users\\pc3\\AppData\\Local\\Programs\\Python\\Python312\\Scripts",
    "C:\\Users\\pc3\\AppData\\Local\\Programs\\Python\\Python312",
  ];
  const currentPath = process.env.PATH || "";
  for (const p of extraPaths) {
    if (!currentPath.toLowerCase().includes(p.toLowerCase())) {
      process.env.PATH = `${p};${process.env.PATH}`;
    }
  }
}

function getKstDateInfo() {
  const now = new Date();
  const date = new Intl.DateTimeFormat("sv-SE", {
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
  const startOfYear = new Date(`${date.slice(0, 4)}-01-01T00:00:00+09:00`);
  const todayKst = new Date(`${date}T00:00:00+09:00`);
  const dayOfYear = Math.floor((todayKst - startOfYear) / 86400000);
  return { date, dayIndex: map[weekdayStr] ?? 0, dayOfYear };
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
    const text = lines.slice(2).join(" ").trim();
    if (text) cues.push({ start: parseSrtTime(m[1]), end: parseSrtTime(m[2]), text });
  }
  return cues;
}

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildHtml(item, totalDuration, audioDuration, cues, dateLabel) {
  const dur = totalDuration.toFixed(2);
  const ts = item.themeStyle || {};
  const bgStyle = ts.bg || "radial-gradient(circle at 80% 18%, rgba(245,158,11,0.28), transparent 45%), linear-gradient(165deg, #070b12 0%, #111927 52%, #070a10 100%)";
  const a1 = ts.accent1 || "#f59e0b";
  const a2 = ts.accent2 || "#ea580c";
  const ctaText = ts.ctaText || "#0b0f17";

  // 4 punchy dynamic scenes scaled proportionally to audio length
  const s1Start = 0;
  const s1Dur = totalDuration * 0.25;
  const s2Start = s1Dur;
  const s2Dur = totalDuration * 0.35;
  const s3Start = s2Start + s2Dur;
  const s3Dur = totalDuration * 0.19;
  const s4Start = s3Start + s3Dur;
  const s4Dur = totalDuration - s4Start;

  const cueHtml = cues
    .map((c, idx) => {
      const start = c.start.toFixed(2);
      const d = Math.max(0.4, c.end - c.start).toFixed(2);
      return `    <div id="cue-${idx}" class="clip cue" data-start="${start}" data-duration="${d}" data-track-index="4">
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
      background: #070b12;
      font-family: "NanumGothic", "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", "맑은 고딕", sans-serif;
      color: #ffffff;
    }

    #root {
      position: relative;
      width: 1080px;
      height: 1920px;
      overflow: hidden;
      background: ${bgStyle};
    }

    /* Animated Ambient Background */
    .ambient-orb {
      position: absolute;
      border-radius: 50%;
      filter: blur(90px);
      opacity: 0.35;
      pointer-events: none;
    }
    .orb-1 {
      width: 680px; height: 680px;
      top: -120px; right: -140px;
      background: ${a1};
      animation: drift1 ${dur}s ease-in-out forwards;
    }
    .orb-2 {
      width: 620px; height: 620px;
      bottom: 80px; left: -180px;
      background: ${a2};
      animation: drift2 ${dur}s ease-in-out forwards;
    }
    @keyframes drift1 {
      0% { transform: translate(0, 0) scale(1); }
      50% { transform: translate(-80px, 140px) scale(1.18); }
      100% { transform: translate(-20px, 260px) scale(0.95); }
    }
    @keyframes drift2 {
      0% { transform: translate(0, 0) scale(0.95); }
      50% { transform: translate(110px, -130px) scale(1.15); }
      100% { transform: translate(40px, -210px) scale(1); }
    }

    /* Subtle moving diagonal speed stripes */
    .speed-lines {
      position: absolute;
      inset: -40%;
      background: repeating-linear-gradient(
        -28deg,
        transparent 0px,
        transparent 110px,
        rgba(255,255,255,0.025) 110px,
        rgba(255,255,255,0.025) 113px
      );
      animation: slideLines ${dur}s linear forwards;
      pointer-events: none;
    }
    @keyframes slideLines {
      from { transform: translateY(0px); }
      to { transform: translateY(260px); }
    }

    .progress-track {
      position: absolute; top: 0; left: 0; width: 100%; height: 10px;
      background: rgba(255,255,255,0.1); z-index: 30;
    }
    .progress-bar {
      height: 100%; width: 0%;
      background: linear-gradient(90deg, ${a1}, ${a2});
      animation: fillBar ${dur}s linear forwards;
    }
    @keyframes fillBar { from { width: 0%; } to { width: 100%; } }

    .clip { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; }

    /* Persistent Clean Top Brand Header */
    .top-bar {
      position: absolute; top: 84px; left: 72px; right: 72px; z-index: 20;
      display: flex; align-items: center; justify-content: space-between;
    }
    .brand-chip {
      display: flex; align-items: center; gap: 14px;
      background: rgba(10, 14, 22, 0.72);
      border: 1.5px solid rgba(255,255,255,0.18);
      padding: 14px 28px; border-radius: 999px;
    }
    .brand-dot {
      width: 16px; height: 16px; border-radius: 50%;
      background: ${a1}; box-shadow: 0 0 18px ${a1};
    }
    .brand-name { font-size: 36px; font-weight: 900; letter-spacing: -0.5px; }
    .date-chip {
      font-size: 26px; font-weight: 700; color: #cbd5e1;
      background: rgba(10, 14, 22, 0.65);
      border: 1.5px solid rgba(255,255,255,0.14);
      padding: 12px 24px; border-radius: 999px;
    }

    /* Scene Shared Stage (safe vertical center above subtitles) */
    .stage {
      display: flex; flex-direction: column;
      justify-content: center; align-items: center;
      padding: 200px 72px 320px 72px;
      text-align: center;
      z-index: 10;
    }

    /* ===== SCENE 1: HOOK SLAM ===== */
    .shield-ring {
      width: 176px; height: 176px; border-radius: 44px;
      background: linear-gradient(135deg, rgba(59,130,246,0.28), rgba(16,185,129,0.16));
      border: 3px solid rgba(96,165,250,0.75);
      display: flex; align-items: center; justify-content: center;
      margin-bottom: 42px;
      box-shadow: 0 24px 60px rgba(37,99,235,0.35);
      animation: popIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .s1-badge {
      display: inline-block;
      background: linear-gradient(135deg, ${a1}, ${a2});
      color: ${ctaText};
      font-size: 36px; font-weight: 900;
      padding: 16px 38px; border-radius: 999px;
      margin-bottom: 36px;
      letter-spacing: -0.5px;
      box-shadow: 0 14px 36px rgba(0,0,0,0.35);
      animation: fadeUp 0.55s 0.12s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .s1-hook {
      font-size: 86px; font-weight: 900; line-height: 1.18;
      letter-spacing: -3px; color: #ffffff;
      text-shadow: 0 14px 40px rgba(0,0,0,0.55);
      animation: slamIn 0.65s 0.22s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .s1-sub {
      margin-top: 38px;
      font-size: 36px; font-weight: 800; color: #93c5fd;
      background: rgba(15, 23, 42, 0.72);
      border: 2px solid rgba(96,165,250,0.55);
      padding: 18px 36px; border-radius: 22px;
      animation: fadeUp 0.6s 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    /* ===== SCENE 2: 3+1 PRODUCT SHOWCASE ===== */
    .s2-wrap { width: 100%; display: flex; flex-direction: column; gap: 22px; text-align: left; }
    .s2-title {
      font-size: 56px; font-weight: 900; letter-spacing: -1.5px; text-align: center;
      margin-bottom: 10px;
      animation: fadeDown 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .s2-title span { color: ${a1}; }
    .p-card {
      display: flex; align-items: center; gap: 28px;
      background: rgba(255,255,255,0.08);
      border: 2px solid rgba(255,255,255,0.16);
      border-radius: 30px; padding: 30px 36px;
      box-shadow: 0 18px 44px rgba(0,0,0,0.34);
    }
    .p-1 { animation: slideRight 0.5s 0.10s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .p-2 { animation: slideRight 0.5s 0.45s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .p-3 { animation: slideRight 0.5s 0.80s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .p-addon {
      margin-top: 10px;
      background: linear-gradient(135deg, rgba(16,185,129,0.28), rgba(16,185,129,0.10));
      border: 2.5px solid #34d399;
      animation: popUp 0.6s 1.35s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .p-num {
      font-size: 46px; font-weight: 900; color: ${a1};
      width: 78px; text-align: center; flex-shrink: 0;
    }
    .p-addon .p-num { color: #34d399; font-size: 56px; }
    .p-name { font-size: 52px; font-weight: 900; letter-spacing: -1px; }
    .p-desc { font-size: 28px; font-weight: 600; color: #cbd5e1; margin-top: 4px; }
    .p-tag {
      margin-left: auto; font-size: 26px; font-weight: 900;
      padding: 12px 24px; border-radius: 999px; flex-shrink: 0;
      background: rgba(255,255,255,0.14); color: #ffffff;
    }
    .p-addon .p-tag { background: #34d399; color: #052e16; }

    /* ===== SCENE 3: VIN SPOTLIGHT ===== */
    .vin-card {
      width: 100%;
      background: rgba(15, 23, 42, 0.78);
      border: 3px solid rgba(251, 191, 36, 0.78);
      border-radius: 42px;
      padding: 72px 54px;
      box-shadow: 0 30px 70px rgba(0,0,0,0.45);
      animation: popIn 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .vin-pill {
      display: inline-block;
      background: #fbbf24; color: #0b0f17;
      font-size: 32px; font-weight: 900;
      padding: 14px 36px; border-radius: 999px;
      margin-bottom: 34px; letter-spacing: 1px;
    }
    .vin-big {
      font-size: 74px; font-weight: 900; line-height: 1.24;
      letter-spacing: -2px; color: #ffffff;
    }
    .vin-big span { color: #fde047; }
    .vin-bar {
      margin: 44px auto 34px auto;
      width: 82%; height: 14px; border-radius: 999px;
      background: rgba(255,255,255,0.12); overflow: hidden;
    }
    .vin-bar-fill {
      height: 100%; width: 0%;
      background: linear-gradient(90deg, #fbbf24, #34d399);
      animation: scanBar 2.2s 0.25s ease-out forwards;
    }
    @keyframes scanBar { from { width: 0%; } to { width: 100%; } }
    .vin-sub {
      font-size: 34px; font-weight: 700; color: #cbd5e1;
    }

    /* ===== SCENE 4: BIG PHONE OUTRO ===== */
    .outro-wrap {
      width: 100%; display: flex; flex-direction: column; align-items: center; gap: 30px;
    }
    .outro-brand {
      font-size: 76px; font-weight: 900; letter-spacing: -2px;
      animation: popIn 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .outro-sub {
      font-size: 34px; font-weight: 800; color: #93c5fd;
      background: rgba(15,23,42,0.72);
      border: 2px solid rgba(96,165,250,0.55);
      padding: 14px 34px; border-radius: 999px;
      animation: fadeUp 0.5s 0.12s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .phone-card {
      width: 100%;
      background: linear-gradient(135deg, ${a1} 0%, ${a2} 100%);
      color: ${ctaText};
      border-radius: 34px;
      padding: 36px 40px;
      box-shadow: 0 22px 54px rgba(0,0,0,0.45);
      animation: popUp 0.55s 0.22s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .phone-card.p2 { animation-delay: 0.38s; }
    .phone-label { font-size: 28px; font-weight: 800; opacity: 0.85; margin-bottom: 6px; }
    .phone-num { font-size: 86px; font-weight: 900; letter-spacing: -2px; line-height: 1.08; }
    .outro-note {
      margin-top: 8px; font-size: 30px; font-weight: 700; color: #fde68a;
      animation: fadeUp 0.5s 0.5s both;
    }

    /* Synced Subtitles (Generous clearance at bottom) */
    .cue {
      display: flex; align-items: flex-end; justify-content: center;
      padding: 0 60px 92px 60px; z-index: 25; pointer-events: none;
    }
    .cue-text {
      display: inline-block; max-width: 940px; text-align: center;
      font-size: 36px; font-weight: 800; line-height: 1.35; color: #ffffff;
      background: rgba(0,0,0,0.82);
      border: 1.5px solid rgba(255,255,255,0.18);
      padding: 16px 32px; border-radius: 22px;
      box-shadow: 0 12px 30px rgba(0,0,0,0.45);
    }

    @keyframes popIn { from { opacity: 0; transform: scale(0.84); } to { opacity: 1; transform: scale(1); } }
    @keyframes slamIn { from { opacity: 0; transform: scale(1.14) translateY(18px); } to { opacity: 1; transform: scale(1) translateY(0); } }
    @keyframes fadeUp { from { opacity: 0; transform: translateY(34px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes fadeDown { from { opacity: 0; transform: translateY(-28px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes slideRight { from { opacity: 0; transform: translateX(-60px); } to { opacity: 1; transform: translateX(0); } }
    @keyframes popUp { from { opacity: 0; transform: translateY(44px) scale(0.94); } to { opacity: 1; transform: translateY(0) scale(1); } }
  </style>
</head>
<body>
  <div id="root" data-composition-id="root" data-width="1080" data-height="1920" data-start="0" data-duration="${dur}" data-no-timeline>
    <div class="ambient-orb orb-1"></div>
    <div class="ambient-orb orb-2"></div>
    <div class="speed-lines"></div>
    <div class="progress-track"><div class="progress-bar"></div></div>

    <div class="top-bar">
      <div class="brand-chip"><div class="brand-dot"></div><span class="brand-name">태선상사</span></div>
      <div class="date-chip">${escapeHtml(dateLabel)}</div>
    </div>

    <!-- SCENE 1: HOOK -->
    <div id="scene-1" class="clip stage" data-start="${s1Start.toFixed(2)}" data-duration="${s1Dur.toFixed(2)}" data-track-index="1">
      <div class="shield-ring">
        <svg width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <path d="m9 12 2 2 4-4"></path>
        </svg>
      </div>
      <div class="s1-badge">현대모비스 정품</div>
      <h1 class="s1-hook">${item.hook}</h1>
      <div class="s1-sub">태선상사는 100% 현대모비스 정품만 취급합니다</div>
    </div>

    <!-- SCENE 2: 3+1 PRODUCT SHOWCASE -->
    <div id="scene-2" class="clip stage" data-start="${s2Start.toFixed(2)}" data-duration="${s2Dur.toFixed(2)}" data-track-index="1">
      <div class="s2-wrap">
        <div class="s2-title">정품 <span>3종 세트</span> 구성</div>
        <div class="p-card p-1">
          <div class="p-num">01</div>
          <div><div class="p-name">엔진오일</div><div class="p-desc">부드러운 주행 · 엔진 보호</div></div>
          <div class="p-tag">포함</div>
        </div>
        <div class="p-card p-2">
          <div class="p-num">02</div>
          <div><div class="p-name">엔진오일필터</div><div class="p-desc">불순물 완벽 여과</div></div>
          <div class="p-tag">포함</div>
        </div>
        <div class="p-card p-3">
          <div class="p-num">03</div>
          <div><div class="p-name">에어필터</div><div class="p-desc">깨끗한 흡기 · 컨디션 유지</div></div>
          <div class="p-tag">포함</div>
        </div>
        <div class="p-card p-addon">
          <div class="p-num">+</div>
          <div><div class="p-name">에어컨필터</div><div class="p-desc">실내 공기 케어 추가 가능</div></div>
          <div class="p-tag">추가구성</div>
        </div>
      </div>
    </div>

    <!-- SCENE 3: VIN FAST ORDER -->
    <div id="scene-3" class="clip stage" data-start="${s3Start.toFixed(2)}" data-duration="${s3Dur.toFixed(2)}" data-track-index="1">
      <div class="vin-card">
        <div class="vin-pill">빠른 주문 팁</div>
        <div class="vin-big"><span>차대번호</span>를 알면<br/>더 빠른 구매!</div>
        <div class="vin-bar"><div class="vin-bar-fill"></div></div>
        <div class="vin-sub">정확한 부품 조회로 빠르게 준비해 드립니다</div>
      </div>
    </div>

    <!-- SCENE 4: BIG PHONE OUTRO -->
    <div id="scene-4" class="clip stage" data-start="${s4Start.toFixed(2)}" data-duration="${s4Dur.toFixed(2)}" data-track-index="1">
      <div class="outro-wrap">
        <div class="outro-brand">태선상사</div>
        <div class="outro-sub">현대모비스 정품 취급 전문점</div>
        <div class="phone-card">
          <div class="phone-label">주문 · 문의 직통 1</div>
          <div class="phone-num">042-527-2816</div>
        </div>
        <div class="phone-card p2">
          <div class="phone-label">주문 · 문의 직통 2</div>
          <div class="phone-num">042-527-2817</div>
        </div>
        <div class="outro-note">차대번호를 알려주시면 더 빠르게 안내됩니다</div>
      </div>
    </div>

    <audio id="narration-audio" src="./build/narration.mp3" data-start="0" data-duration="${audioDuration.toFixed(2)}" data-volume="1" data-track-index="2"></audio>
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
  const { date, dayIndex, dayOfYear } = getKstDateInfo();
  const kstDays = ["월", "화", "수", "목", "금", "토", "일"];
  const dateLabel = `${date.replace(/-/g, ".")} (${kstDays[dayIndex]})`;
  const weekIndex = Math.floor(dayOfYear / 7);
  const idx = dayArg ? Number(dayArg.split("=")[1]) % scripts.length : dayIndex % scripts.length;
  const themeIdx = (dayIndex + weekIndex) % scripts.length;
  const item = { ...scripts[idx], themeStyle: scripts[themeIdx].themeStyle };

  console.log(`[1/4] Selected script: ${item.id} (${item.theme}) for ${date}`);

  const audioPath = path.join(BUILD_DIR, "narration.mp3");
  const srtPath = path.join(BUILD_DIR, "narration.srt");
  const edgeBin = process.platform === "win32" ? "edge-tts.exe" : "edge-tts";
  const ffprobeBin = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
  const ffmpegBin = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";

  // Slightly brisker Reels pace (+12%)
  const rate = "+12%";
  console.log("[2/4] Generating Edge-TTS voiceover...");
  execFileSync(
    edgeBin,
    ["--voice", item.voice, `--rate=${rate}`, "--text", item.script, "--write-media", audioPath, "--write-subtitles", srtPath],
    { stdio: "inherit" }
  );

  const audioDuration = parseFloat(
    execFileSync(ffprobeBin, ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", audioPath], {
      encoding: "utf-8",
    }).trim()
  );
  const totalDuration = Math.ceil((audioDuration + 1.0) * 10) / 10;
  console.log(`[2/4] Audio duration: ${audioDuration.toFixed(2)}s (composition: ${totalDuration}s)`);

  const cues = fs.existsSync(srtPath) ? parseSrt(fs.readFileSync(srtPath, "utf-8")) : [];
  const html = buildHtml(item, totalDuration, audioDuration, cues, dateLabel);
  fs.writeFileSync(path.join(ROOT, "index.html"), html, "utf-8");

  const stamp = Date.now().toString(36);
  const fileName = `taeseon-reel-${date}-info-${stamp}.mp4`;
  const outputMp4 = path.join(OUTPUT_DIR, fileName);
  const meta = {
    date,
    weekdayKst: kstDays[dayIndex],
    mode: "info",
    scriptId: item.id,
    theme: item.theme,
    colorTheme: item.themeStyle?.name || "",
    duration: totalDuration,
    audioDuration: Number(audioDuration.toFixed(2)),
    videoPath: outputMp4,
    publicUrl: `https://meyo426.github.io/taeseon-reels-media/videos/${fileName}`,
    caption: item.caption,
  };
  fs.writeFileSync(path.join(ROOT, "latest_meta.json"), JSON.stringify(meta, null, 2), "utf-8");

  if (skipRender) {
    console.log("[4/4] Skipped render.");
    return;
  }

  console.log(`[4/4] Rendering 4-scene dynamic Reel to ${outputMp4}...`);
  if (process.platform === "win32") {
    execFileSync("cmd.exe", ["/c", "hyperframes.cmd", "render", "-o", outputMp4], { cwd: ROOT, stdio: "inherit" });
  } else {
    execFileSync("hyperframes", ["render", "-o", outputMp4], { cwd: ROOT, stdio: "inherit" });
  }
  const fastMp4 = outputMp4.replace(/\.mp4$/i, ".faststart.mp4");
  execFileSync(ffmpegBin, ["-y", "-i", outputMp4, "-c", "copy", "-movflags", "+faststart", fastMp4], { stdio: "ignore" });
  fs.renameSync(fastMp4, outputMp4);
  console.log(`Done! Output: ${outputMp4}`);
}

main();
