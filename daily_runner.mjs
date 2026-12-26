import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const AI_DIR = path.join(ROOT, "ai_videos");

function getDayOfYearKst() {
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const startOfYear = new Date(`${date.slice(0, 4)}-01-01T00:00:00+09:00`);
  const todayKst = new Date(`${date}T00:00:00+09:00`);
  return { date, dayOfYear: Math.floor((todayKst - startOfYear) / 86400000) };
}

function hasQueuedAiVideo() {
  if (!fs.existsSync(AI_DIR)) return false;
  return fs
    .readdirSync(AI_DIR)
    .some((f) => /\.mp4$/i.test(f) && fs.statSync(path.join(AI_DIR, f)).isFile());
}

function main() {
  const forceMode = process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1];
  const { date, dayOfYear } = getDayOfYearKst();
  const isEvenDay = dayOfYear % 2 === 0;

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

  console.log(`[Daily Runner] Date=${date} dayOfYear=${dayOfYear} -> running ${scriptToRun}`);
  execFileSync("node", [path.join(ROOT, scriptToRun)], { cwd: ROOT, stdio: "inherit" });
}

main();
