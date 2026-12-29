import fs from "node:fs";
import path from "node:path";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const META_PATH = path.join(ROOT, "latest_meta.json");
const AI_DIR = path.join(ROOT, "ai_videos");
const GRAPH = "https://graph.facebook.com/v21.0";

const IG_USER_ID = process.env.IG_USER_ID || "17841474245400400";
const ACCESS_TOKEN = process.env.IG_ACCESS_TOKEN || "";
const PUBLISH_OUTCOME = process.env.PUBLISH_OUTCOME || "unknown";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY || "meyo426/taeseon-reels-media";
const RUN_ID = process.env.GITHUB_RUN_ID || "";
const SUMMARY_FILE = process.env.GITHUB_STEP_SUMMARY || "";

function getKstNow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());
}

async function checkUrl(url) {
  if (!url) return { ok: false, status: 0, contentType: "", sizeBytes: 0, note: "publicUrl 없음" };
  try {
    const res = await fetch(url, { method: "HEAD" });
    const contentType = res.headers.get("content-type") || "";
    const sizeBytes = Number(res.headers.get("content-length") || 0);
    const ok = res.ok && contentType.toLowerCase().includes("video") && sizeBytes > 500_000;
    return {
      ok,
      status: res.status,
      contentType,
      sizeBytes,
      note: ok ? "정상" : `HTTP ${res.status} / ${contentType} / ${Math.round(sizeBytes / 1024)}KB`,
    };
  } catch (err) {
    return { ok: false, status: 0, contentType: "", sizeBytes: 0, note: err.message };
  }
}

async function checkLatestInstagramPost(todayDate) {
  if (!ACCESS_TOKEN) {
    return { ok: false, permalink: "", id: "", note: "IG_ACCESS_TOKEN 없음" };
  }
  try {
    const url = `${GRAPH}/${IG_USER_ID}/media?fields=id,media_type,permalink,timestamp,caption&limit=3&access_token=${encodeURIComponent(ACCESS_TOKEN)}`;
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        permalink: "",
        id: "",
        note: `Graph API 오류: ${json?.error?.message || res.status} (subcode: ${json?.error?.error_subcode ?? "none"})`,
      };
    }
    const items = json.data || [];
    if (items.length === 0) {
      return { ok: false, permalink: "", id: "", note: "게시물 없음" };
    }
    const latest = items[0];
    const postDateKst = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(latest.timestamp));
    const isToday = postDateKst === todayDate;
    return {
      ok: isToday,
      id: latest.id,
      permalink: latest.permalink || "",
      postDateKst,
      mediaType: latest.media_type,
      note: isToday ? `오늘(${todayDate}) 게시 확인됨` : `최근 게시일 불일치 (최근: ${postDateKst})`,
    };
  } catch (err) {
    return { ok: false, permalink: "", id: "", note: err.message };
  }
}

function countQueuedAiVideos() {
  if (!fs.existsSync(AI_DIR)) return 0;
  return fs
    .readdirSync(AI_DIR)
    .filter((f) => /\.mp4$/i.test(f) && fs.statSync(path.join(AI_DIR, f)).isFile()).length;
}

async function postGitHubIssueReport(title, body, labels) {
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) return;
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title, body, labels }),
    });
    if (!res.ok) {
      const txt = await res.text();
      console.warn(`Issue creation skipped/failed: HTTP ${res.status} ${txt}`);
    } else {
      const data = await res.json();
      console.log(`QA Report Issue created: ${data.html_url}`);
    }
  } catch (err) {
    console.warn(`Issue creation error: ${err.message}`);
  }
}

async function main() {
  const kstNow = getKstNow();
  const todayDate = kstNow.slice(0, 10);
  const weekdayMap = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const weekdayLabels = ["월", "화", "수", "목", "금", "토", "일"];
  const expectedIds = ["day0-mon", "day1-tue", "day2-wed", "day3-thu", "day4-fri", "day5-sat", "day6-sun"];
  const kstWeekdayShort = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", weekday: "short" }).format(new Date());
  const kstWeekdayIdx = weekdayMap[kstWeekdayShort] ?? 0;
  const expectedWeekdayLabel = weekdayLabels[kstWeekdayIdx];
  const expectedScriptId = expectedIds[kstWeekdayIdx];

  const metaExists = fs.existsSync(META_PATH);
  const meta = metaExists ? JSON.parse(fs.readFileSync(META_PATH, "utf-8")) : {};
  const urlCheck = await checkUrl(meta.publicUrl);
  const igCheck = await checkLatestInstagramPost(todayDate);
  const queuedAi = countQueuedAiVideos();

  // Check Seoul timezone date + weekday script alignment + even/odd day mode alignment
  const dateMatch = meta.date === todayDate;
  const dayOfMonth = Number(todayDate.slice(8, 10));
  const expectEvenAnimation = dayOfMonth % 2 === 0;
  const isInfoMode = !meta.mode || meta.mode === "info";
  const isAnimMode = meta.mode === "3d-story" || meta.mode === "ai-video-queue";
  const modeDayMatch = expectEvenAnimation ? isAnimMode : isInfoMode;
  const scriptDayMatch = !isInfoMode || meta.scriptId === expectedScriptId;
  const captionText = meta.caption || "";
  const isWeekdayMonThu = kstWeekdayIdx >= 0 && kstWeekdayIdx <= 3;
  const hasBadWeekendWord = isWeekdayMonThu && captionText.includes("주말");
  const seoulSyncOk = dateMatch && modeDayMatch && scriptDayMatch && !hasBadWeekendWord;
  const seoulSyncNote = !dateMatch
    ? `날짜 불일치 (메타: ${meta.date}, KST: ${todayDate})`
    : !modeDayMatch
    ? `격일 유형 불일치 (${dayOfMonth}일=${expectEvenAnimation ? "짝수→애니메이션" : "홀수→정보형"}, 실제: ${meta.mode || "info"})`
    : !scriptDayMatch
    ? `요일 대본 불일치 (기대: ${expectedScriptId} [${expectedWeekdayLabel}], 실제: ${meta.scriptId})`
    : hasBadWeekendWord
    ? `평일(${expectedWeekdayLabel}) 캡션에 '주말' 표현 포함`
    : `KST ${todayDate} (${expectedWeekdayLabel}, ${expectEvenAnimation ? "짝수→애니" : "홀수→정보"}) 일치 (${meta.scriptId || meta.mode})`;

  const publishStepOk = PUBLISH_OUTCOME === "success";
  const allOk = metaExists && seoulSyncOk && urlCheck.ok && igCheck.ok && (publishStepOk || PUBLISH_OUTCOME === "skipped");

  const modeLabel =
    meta.mode === "ai-video-queue"
      ? "Gemini 3D AI 영상 (큐)"
      : meta.mode === "3d-story"
      ? "픽사풍 3D 스토리텔링"
      : "정보형 모션그래픽";

  const runUrl = RUN_ID ? `https://github.com/${GITHUB_REPOSITORY}/actions/runs/${RUN_ID}` : "";
  const statusEmoji = allOk ? "✅ PASS (정상 완료)" : "⚠️ FAIL (점검 필요)";

  const reportLines = [
    `## 태선상사 릴스 자동화 검수 보고서`,
    `- **검수 시각**: ${kstNow} (KST)`,
    `- **종합 판정**: **${statusEmoji}**`,
    runUrl ? `- **실행 로그**: ${runUrl}` : "",
    "",
    `| 검수 항목 | 결과 | 상세 |`,
    `| --- | --- | --- |`,
    `| 메타데이터 (\`latest_meta.json\`) | ${metaExists ? "✅ 정상" : "❌ 없음"} | 날짜: ${meta.date || "-"} / 유형: ${modeLabel} |`,
    `| 서울 시간(KST) · 요일 멘트 검수 | ${seoulSyncOk ? "✅ 일치" : "❌ 불일치"} | ${seoulSyncNote} |`,
    `| 영상 호스팅 (GitHub Pages) | ${urlCheck.ok ? "✅ 정상" : "❌ 이상"} | ${urlCheck.note} (${(urlCheck.sizeBytes / 1024 / 1024).toFixed(2)} MB) |`,
    `| 게시 단계 결과 | ${publishStepOk ? "✅ 성공" : `❌ ${PUBLISH_OUTCOME}`} | publish_ig.mjs 실행 결과 |`,
    `| 인스타그램 실제 게시 교차검증 | ${igCheck.ok ? "✅ 확인" : "❌ 미확인"} | ${igCheck.note} |`,
    `| AI 영상 큐 잔여량 | ℹ️ ${queuedAi}개 | ${queuedAi > 0 ? "다음 짝수날 AI 영상 우선 게시" : "비어 있음 → 3D 스토리 자동 제작"} |`,
    "",
    meta.publicUrl ? `- **영상 URL**: ${meta.publicUrl}` : "",
    igCheck.permalink ? `- **인스타그램 게시물**: ${igCheck.permalink} (ID: \`${igCheck.id}\`)` : "",
  ].filter(Boolean);

  const report = reportLines.join("\n");
  console.log("\n" + report + "\n");

  if (SUMMARY_FILE) {
    fs.appendFileSync(SUMMARY_FILE, report + "\n", "utf-8");
  }

  const issueTitle = allOk
    ? `[검수 완료] ${todayDate} 태선상사 릴스 (${modeLabel})`
    : `[검수 경고] ${todayDate} 태선상사 릴스 점검 필요`;
  const labels = allOk ? ["qa-report"] : ["qa-alert"];
  await postGitHubIssueReport(issueTitle, report, labels);
}

main().catch((err) => {
  console.error(err);
  process.exit(0); // Never hide the original publish step error
});
