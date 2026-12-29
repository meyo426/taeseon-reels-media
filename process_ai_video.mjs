import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const AI_DIR = path.join(ROOT, "ai_videos");
const USED_DIR = path.join(AI_DIR, "used");
const OUTPUT_DIR = path.join(ROOT, "videos");
fs.mkdirSync(USED_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function getKstDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function findKoreanFont() {
  const candidates =
    process.platform === "win32"
      ? ["C:/Windows/Fonts/malgunbd.ttf", "C:/Windows/Fonts/malgun.ttf"]
      : [
          "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
          "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
          "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
          `${process.env.HOME}/.local/share/fonts/NanumGothic-Bold.ttf`, "/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf",
        ];
  for (const f of candidates) {
    if (fs.existsSync(f)) return f;
  }
  return null;
}

export function findNextAiVideo() {
  if (!fs.existsSync(AI_DIR)) return null;
  const files = fs
    .readdirSync(AI_DIR)
    .filter((f) => /\.mp4$/i.test(f) && fs.statSync(path.join(AI_DIR, f)).isFile())
    .sort();
  return files.length > 0 ? path.join(AI_DIR, files[0]) : null;
}

function main() {
  const inputVideo = findNextAiVideo();
  if (!inputVideo) {
    console.log("No queued AI video found in ai_videos/.");
    process.exit(2);
  }

  const date = getKstDate();
  const stamp = Date.now().toString(36);
  const fileName = `taeseon-reel-${date}-ai-${stamp}.mp4`;
  const outputMp4 = path.join(OUTPUT_DIR, fileName);
  const ffmpegBin = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const fontFile = findKoreanFont();

  const escapedFont = fontFile ? fontFile.replace(/:/g, "\\:") : "";
  const fontOpt = fontFile ? `fontfile='${escapedFont}':` : "";

  // Scale/crop to 1080x1920 and burn crisp Taeseon Sangsa genuine Mobis + VIN + phone CTA bar
  const vf = [
    "scale=1080:1920:force_original_aspect_ratio=increase",
    "crop=1080:1920",
    "drawbox=x=0:y=0:w=iw:h=160:color=black@0.55:t=fill",
    `drawtext=${fontOpt}text='태선상사  |  현대모비스 정품만 취급':fontcolor=white:fontsize=46:x=(w-text_w)/2:y=56`,
    "drawbox=x=40:y=1540:w=1000:h=290:color=black@0.72:t=fill",
    "drawbox=x=40:y=1540:w=1000:h=8:color=0xf59e0b@1.0:t=fill",
    `drawtext=${fontOpt}text='엔진오일 · 오일필터 · 에어필터 (+에어컨필터)':fontcolor=white:fontsize=38:x=(w-text_w)/2:y=1572`,
    `drawtext=${fontOpt}text='차대번호를 알고 계시면 더 빠른 구매가 가능합니다!':fontcolor=0xfde68a:fontsize=30:x=(w-text_w)/2:y=1636`,
    "drawbox=x=80:y=1698:w=920:h=96:color=0xf59e0b@1.0:t=fill",
    `drawtext=${fontOpt}text='주문 042-527-2816  |  042-527-2817':fontcolor=0x0b0f17:fontsize=44:x=(w-text_w)/2:y=1724`,
  ].join(",");

  console.log(`[AI Queue] Processing ${path.basename(inputVideo)} -> ${outputMp4}...`);
  execFileSync(
    ffmpegBin,
    [
      "-y",
      "-i", inputVideo,
      "-vf", vf,
      "-c:v", "libx264",
      "-preset", "fast",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "160k",
      "-ar", "48000",
      "-movflags", "+faststart",
      outputMp4,
    ],
    { stdio: "inherit" }
  );

  // Move processed video into ai_videos/used/ so it won't repeat
  const dest = path.join(USED_DIR, `${date}_${path.basename(inputVideo)}`);
  fs.renameSync(inputVideo, dest);

  const caption = [
    "현대모비스 정품, 태선상사에서 한 번에 챙기세요! 🚗✨",
    "",
    "🛡️ 태선상사는 현대모비스 정품만 취급합니다!",
    "",
    "✅ 기본 세트 (3종)",
    "• 엔진오일",
    "• 엔진오일필터",
    "• 에어필터",
    "",
    "➕ 추가구성 가능",
    "• 에어컨필터",
    "",
    "💡 차대번호를 알고 계시면 더 빠른 조회·구매가 가능합니다!",
    "",
    "📞 주문 · 문의 (태선상사)",
    "042-527-2816 / 042-527-2817",
    "",
    "#태선상사 #현대모비스정품 #자동차부품 #자동차소모품 #엔진오일 #엔진오일필터 #에어필터 #에어컨필터 #차대번호",
  ].join("\n");

  const meta = {
    date,
    mode: "ai-video-queue",
    sourceFile: path.basename(inputVideo),
    theme: "3D AI 애니메이션 릴스",
    videoPath: outputMp4,
    publicUrl: `https://meyo426.github.io/taeseon-reels-media/videos/${fileName}`,
    caption,
  };
  fs.writeFileSync(path.join(ROOT, "latest_meta.json"), JSON.stringify(meta, null, 2), "utf-8");
  console.log(`[AI Queue] Done! Moved source to ${dest}`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("process_ai_video.mjs")) {
  main();
}
