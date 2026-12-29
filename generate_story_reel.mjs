import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const OUTPUT_DIR = path.join(ROOT, "videos");
const BUILD_DIR = path.join(ROOT, "build");
const STORY_DIR = path.join(ROOT, "assets", "story");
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

function buildStoryHtml(item, totalDuration, audioDuration, cues, dateLabel) {
  const dur = totalDuration.toFixed(2);
  const scenes = ["scene_1.png", "scene_2.png", "scene_3.png", "scene_4.png"];
  const seg = totalDuration / scenes.length;

  const sceneHtml = scenes
    .map((file, i) => {
      const start = (i * seg).toFixed(2);
      const sdur = (seg + (i < scenes.length - 1 ? 0.35 : 0)).toFixed(2);
      const kbClass = i % 2 === 0 ? "kb-zoom-in" : "kb-zoom-out";
      return `    <div id="scene-${i + 1}" class="clip scene-wrap" data-start="${start}" data-duration="${sdur}" data-track-index="1">
      <img class="scene-img ${kbClass}" src="./assets/story/${file}" alt="scene ${i + 1}" style="animation-duration: ${sdur}s;" />
    </div>`;
    })
    .join("\n");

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
  <title>태선상사 3D 스토리 릴스</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px; height: 1920px; overflow: hidden;
      background: #0a0e16;
      font-family: "NanumGothic", "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", "맑은 고딕", sans-serif;
      color: #ffffff;
    }
    #root { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #0a0e16; }
    .clip { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; }

    .scene-wrap { overflow: hidden; z-index: 1; }
    .scene-img {
      width: 100%; height: 100%; object-fit: cover; object-position: center;
      transform-origin: center center;
    }
    .kb-zoom-in { animation-name: kbIn; animation-timing-function: ease-out; animation-fill-mode: forwards; }
    .kb-zoom-out { animation-name: kbOut; animation-timing-function: ease-out; animation-fill-mode: forwards; }
    @keyframes kbIn {
      from { transform: scale(1.0) translateY(0px); }
      to { transform: scale(1.12) translateY(-18px); }
    }
    @keyframes kbOut {
      from { transform: scale(1.12) translateY(-12px); }
      to { transform: scale(1.02) translateY(8px); }
    }

    /* Cinematic top/bottom vignette for sharp text legibility */
    .vignette {
      position: absolute; inset: 0; z-index: 3; pointer-events: none;
      background:
        linear-gradient(180deg, rgba(6,10,18,0.78) 0%, rgba(6,10,18,0.18) 22%, rgba(6,10,18,0.0) 48%, rgba(6,10,18,0.55) 72%, rgba(6,10,18,0.92) 100%);
    }

    .progress-track { position: absolute; top: 0; left: 0; width: 100%; height: 10px; background: rgba(255,255,255,0.15); z-index: 20; }
    .progress-bar { height: 100%; width: 0%; background: linear-gradient(90deg, #f59e0b, #60a5fa); animation: fillBar ${dur}s linear forwards; }
    @keyframes fillBar { from { width: 0%; } to { width: 100%; } }

    .overlay-top {
      position: absolute; top: 96px; left: 64px; right: 64px; z-index: 10;
      display: flex; flex-direction: column; gap: 16px;
    }
    .header-row { display: flex; align-items: center; justify-content: space-between; }
    .brand {
      display: flex; align-items: center; gap: 14px;
      background: rgba(10,14,22,0.72); border: 2px solid rgba(255,255,255,0.22);
      padding: 14px 26px; border-radius: 999px;
    }
    .brand-dot { width: 16px; height: 16px; border-radius: 50%; background: #fbbf24; box-shadow: 0 0 14px #fbbf24; }
    .brand-name { font-size: 36px; font-weight: 900; }
    .top-pill {
      background: linear-gradient(135deg, #3b82f6, #1d4ed8);
      color: #ffffff; font-size: 26px; font-weight: 900;
      padding: 14px 24px; border-radius: 999px;
    }
    .sub-pill {
      align-self: flex-start;
      background: rgba(10,14,22,0.75); border: 2px solid rgba(96,165,250,0.75);
      color: #bfdbfe; font-size: 26px; font-weight: 800;
      padding: 10px 22px; border-radius: 16px;
    }

    .overlay-bottom {
      position: absolute; bottom: 205px; left: 64px; right: 64px; z-index: 10;
      display: flex; flex-direction: column; gap: 14px;
    }
    .parts-row {
      display: flex; flex-wrap: wrap; gap: 10px; justify-content: center;
    }
    .part-chip {
      background: rgba(10,14,22,0.82); border: 1.5px solid rgba(255,255,255,0.22);
      color: #ffffff; font-size: 24px; font-weight: 800;
      padding: 10px 18px; border-radius: 999px;
    }
    .part-chip.addon { border-color: #34d399; color: #a7f3d0; }
    .vin-chip {
      text-align: center;
      background: rgba(10,14,22,0.82); border: 2px solid rgba(251,191,36,0.65);
      color: #fde68a; font-size: 27px; font-weight: 800;
      padding: 12px 20px; border-radius: 16px;
    }
    .cta-box {
      background: linear-gradient(135deg, #f59e0b 0%, #ea580c 100%);
      border-radius: 26px; padding: 24px 32px; color: #0b0f17;
      box-shadow: 0 18px 40px rgba(0,0,0,0.5);
    }
    .cta-label { font-size: 26px; font-weight: 900; margin-bottom: 8px; text-align: center; }
    .phone-row { display: flex; align-items: center; justify-content: space-between; }
    .phone { font-size: 48px; font-weight: 900; letter-spacing: -1px; }
    .divider { width: 4px; height: 42px; background: rgba(11,15,23,0.3); border-radius: 999px; }

    .cue {
      display: flex; align-items: flex-end; justify-content: center;
      padding: 0 56px 56px 56px; z-index: 15; pointer-events: none;
    }
    .cue-text {
      display: inline-block; max-width: 940px; text-align: center;
      font-size: 33px; font-weight: 800; line-height: 1.32; color: #ffffff;
      background: rgba(0,0,0,0.82); border: 1.5px solid rgba(255,255,255,0.18);
      padding: 12px 26px; border-radius: 18px;
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="root" data-width="1080" data-height="1920" data-start="0" data-duration="${dur}" data-no-timeline>
${sceneHtml}
    <div class="vignette"></div>
    <div class="progress-track"><div class="progress-bar"></div></div>

    <div class="overlay-top">
      <div class="header-row">
        <div class="brand"><div class="brand-dot"></div><span class="brand-name">태선상사</span></div>
        <div class="top-pill">${escapeHtml(item.topTag)}</div>
      </div>
      <div class="sub-pill">${escapeHtml(dateLabel)} · 현대모비스 정품만 취급합니다</div>
    </div>

    <div class="overlay-bottom">
      <div class="parts-row">
        <span class="part-chip">엔진오일</span>
        <span class="part-chip">엔진오일필터</span>
        <span class="part-chip">에어필터</span>
        <span class="part-chip addon">+ 에어컨필터</span>
      </div>
      <div class="vin-chip">차대번호를 알고 계시면 더 빠른 구매가 가능합니다!</div>
      <div class="cta-box">
        <div class="cta-label">지금 바로 주문 · 문의 (태선상사)</div>
        <div class="phone-row">
          <div class="phone">042-527-2816</div>
          <div class="divider"></div>
          <div class="phone">042-527-2817</div>
        </div>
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
  const skipRender = process.argv.includes("--skip-render");
  const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, "story_scripts.json"), "utf-8"));
  const { date, dayIndex, dayOfYear } = getKstDateInfo();
  const kstDays = ["월", "화", "수", "목", "금", "토", "일"];
  const dateLabel = `${date.replace(/-/g, ".")} (${kstDays[dayIndex]})`;
  const item = scripts[Math.floor(dayOfYear / 2) % scripts.length];

  console.log(`[Story 1/4] Selected story: ${item.id} (${item.theme}) for ${date}`);

  const audioPath = path.join(BUILD_DIR, "narration.mp3");
  const srtPath = path.join(BUILD_DIR, "narration.srt");
  const edgeBin = process.platform === "win32" ? "edge-tts.exe" : "edge-tts";
  const ffprobeBin = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
  const ffmpegBin = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";

  console.log("[Story 2/4] Generating Edge-TTS voiceover...");
  execFileSync(
    edgeBin,
    ["--voice", item.voice, `--rate=${item.rate}`, "--text", item.script, "--write-media", audioPath, "--write-subtitles", srtPath],
    { stdio: "inherit" }
  );

  const audioDuration = parseFloat(
    execFileSync(ffprobeBin, ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", audioPath], {
      encoding: "utf-8",
    }).trim()
  );
  const totalDuration = Math.ceil((audioDuration + 1.0) * 10) / 10;
  const cues = fs.existsSync(srtPath) ? parseSrt(fs.readFileSync(srtPath, "utf-8")) : [];

  const html = buildStoryHtml(item, totalDuration, audioDuration, cues, dateLabel);
  fs.writeFileSync(path.join(ROOT, "index.html"), html, "utf-8");

  const stamp = Date.now().toString(36);
  const fileName = `taeseon-reel-${date}-story-${stamp}.mp4`;
  const outputMp4 = path.join(OUTPUT_DIR, fileName);
  const meta = {
    date,
    mode: "3d-story",
    scriptId: item.id,
    theme: item.theme,
    duration: totalDuration,
    audioDuration: Number(audioDuration.toFixed(2)),
    videoPath: outputMp4,
    publicUrl: `https://meyo426.github.io/taeseon-reels-media/videos/${fileName}`,
    caption: item.caption,
  };
  fs.writeFileSync(path.join(ROOT, "latest_meta.json"), JSON.stringify(meta, null, 2), "utf-8");

  if (skipRender) {
    console.log("[Story 4/4] Skipped render.");
    return;
  }

  console.log(`[Story 4/4] Rendering 3D story video to ${outputMp4}...`);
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
