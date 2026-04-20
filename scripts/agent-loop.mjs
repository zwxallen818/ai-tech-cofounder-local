import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const featureFile = path.join(root, "features.json");
const progressFile = path.join(root, "progress.md");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function appendProgress(line) {
  fs.appendFileSync(progressFile, `\n- ${line}\n`, "utf8");
}

function pickNextFeature(features) {
  return features.find((f) => !f.passes) || null;
}

function main() {
  const verify = spawnSync("node", ["scripts/verify-features.mjs"], {
    cwd: root,
    stdio: "pipe",
    encoding: "utf8"
  });
  if (verify.status === 0 && verify.stdout) {
    appendProgress(`[agent-loop] ${verify.stdout.trim()}`);
  }

  if (!fs.existsSync(featureFile)) {
    throw new Error("features.json not found");
  }

  const data = readJson(featureFile);
  const next = pickNextFeature(data.features);

  if (!next) {
    console.log("All features are marked as done.");
    appendProgress(`[agent-loop] All features done at ${new Date().toISOString()}`);
    return;
  }

  const msg = `[agent-loop] next feature: ${next.id} - ${next.description}`;
  console.log(msg);
  appendProgress(`${msg} (${new Date().toISOString()})`);
}

main();
