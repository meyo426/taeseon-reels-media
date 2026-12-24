import fs from "node:fs";
import path from "node:path";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const META_PATH = path.join(ROOT, "latest_meta.json");
const GRAPH = "https://graph.facebook.com/v21.0";

const IG_USER_ID = process.env.IG_USER_ID || "17841474245400400";
const ACCESS_TOKEN = process.env.IG_ACCESS_TOKEN || "";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  if (!ACCESS_TOKEN) {
    console.log("IG_ACCESS_TOKEN secret is not set yet. Skipping Instagram publish.");
    return;
  }

  const meta = JSON.parse(fs.readFileSync(META_PATH, "utf-8"));
  const { publicUrl, caption, date } = meta;
  if (!publicUrl) {
    throw new Error("publicUrl missing in latest_meta.json");
  }

  console.log(`[1/3] Creating Instagram Reels container for ${date}...`);
  const createParams = new URLSearchParams({
    media_type: "REELS",
    video_url: publicUrl,
    caption: caption || "",
    share_to_feed: "true",
    access_token: ACCESS_TOKEN,
  });

  const createRes = await fetch(`${GRAPH}/${IG_USER_ID}/media`, {
    method: "POST",
    body: createParams,
  });
  const createJson = await createRes.json();
  if (!createRes.ok || !createJson.id) {
    throw new Error(`Failed to create media container: ${JSON.stringify(createJson)}`);
  }
  const creationId = createJson.id;
  console.log(`Container created: ${creationId}`);

  console.log("[2/3] Waiting for Meta to finish processing the video...");
  let ready = false;
  for (let i = 1; i <= 36; i++) {
    await sleep(5000);
    const statusRes = await fetch(
      `${GRAPH}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(ACCESS_TOKEN)}`
    );
    const statusJson = await statusRes.json();
    console.log(`  [${i}/36] status_code=${statusJson.status_code} ${statusJson.status || ""}`);
    if (statusJson.status_code === "FINISHED") {
      ready = true;
      break;
    }
    if (statusJson.status_code === "ERROR") {
      throw new Error(`Instagram video processing failed: ${JSON.stringify(statusJson)}`);
    }
  }
  if (!ready) {
    throw new Error("Timed out waiting for Instagram video processing (FINISHED).");
  }

  console.log("[3/3] Publishing Reel to Instagram...");
  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: ACCESS_TOKEN,
  });
  const pubRes = await fetch(`${GRAPH}/${IG_USER_ID}/media_publish`, {
    method: "POST",
    body: pubParams,
  });
  const pubJson = await pubRes.json();
  if (!pubRes.ok || !pubJson.id) {
    throw new Error(`Failed to publish Reel: ${JSON.stringify(pubJson)}`);
  }
  console.log(`Published successfully! Media ID: ${pubJson.id}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
