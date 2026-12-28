import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const AI_DIR = path.join(ROOT, "ai_videos");

function getDayInfoKst() {
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const dayOfMonth = Number(date.slice(8, 10));
  return { date, dayOfMonth };
}

function hasQueuedAiVideo() {
  if (!fs.existsSync(AI_DIR)) return false;
  return fs
    .readdirSync(AI_DIR)
    .some((f) => /\.mp4$/i.test(f) && fs.statSync(path.join(AI_DIR, f)).isFile());
}

function main() {
  const forceMode = process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1];
  const { date, dayOfMonth } = getDayInfoKst();
  const isEvenDay = dayOfMonth % 2 === 0;

  let scriptToRun = "generate_reel.mjs";
  if (forceMode === "ai") {
    scriptToRun = "process_ai_video.mjs";
  } else if (forceMode === "story") {
    scriptToRun = "generate_story_reel.mjs";
  } else if (forceMode === "info") {
    scriptToRun = "generate_reel.mjs";
  } else if (isEvenDay) {
    scriptToRun = hasQueuedAiVideo() ? "process_ai_video.mjs" : "generate_story_reel.mjs";
  }

  console.log(`[Daily Runner] Date=${date} dayOfMonth=${dayOfMonth} (${isEvenDay ? "짝수일→애니메이션" : "홀수일→정보형"}) -> running ${scriptToRun}`);
  execFileSync("node", [path.join(ROOT, scriptToRun)], { cwd: ROOT, stdio: "inherit" });
}

main();
