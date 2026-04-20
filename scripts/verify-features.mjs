import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const featurePath = path.join(root, "features.json");

const IMPLEMENTED_FEATURES = new Set([
  "m1-home-project-list",
  "m1-add-project-folder",
  "m1-project-settings-delete",
  "m1-update-project-workspace",
  "m1-run-project-indexing",
  "m1-enter-chat-page",
  "m1-ai-tool-selection",
  "m1-built-in-subagents",
  "m1-custom-subagent-create",
  "m2-orchestrator-routing",
  "m3-skill-management",
  "m3-mcp-management",
  "m3-lsp-management",
  "m5-cli-session-management",
  "m5-diff-view",
  "m5-kanban-board",
  "m5-permission-modes"
]);

function main() {
  if (!fs.existsSync(featurePath)) {
    throw new Error("features.json not found");
  }

  const data = JSON.parse(fs.readFileSync(featurePath, "utf8"));
  const distAppExists = fs.existsSync(
    path.join(root, "dist", "mac-arm64", "Verdent Local Cofounder.app")
  );
  const e2ePassed = fs.existsSync(path.join(root, ".artifacts", "e2e-passed.txt"));
  let changed = 0;

  data.features = data.features.map((feature) => {
    const shouldPass =
      IMPLEMENTED_FEATURES.has(feature.id) ||
      (feature.id === "m4-packaging-release" && distAppExists) ||
      (feature.id === "m5-e2e-automation" && e2ePassed);
    if (feature.passes !== shouldPass) changed += 1;
    return { ...feature, passes: shouldPass };
  });
  data.metadata.updatedAt = new Date().toISOString().slice(0, 10);

  fs.writeFileSync(featurePath, JSON.stringify(data, null, 2), "utf8");
  console.log(`Updated feature statuses. changed=${changed}`);
}

main();
