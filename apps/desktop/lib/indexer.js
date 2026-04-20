const fs = require("node:fs");
const path = require("node:path");

const EXTENSION_LANGUAGE_MAP = {
  ".js": "javascript",
  ".jsx": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".py": "python",
  ".go": "go",
  ".rs": "rust",
  ".java": "java",
  ".kt": "kotlin",
  ".c": "c",
  ".cpp": "cpp",
  ".swift": "swift",
  ".md": "markdown",
  ".json": "json",
  ".yml": "yaml",
  ".yaml": "yaml",
  ".html": "html",
  ".css": "css"
};

const IGNORED_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", ".idea", ".vscode"]);

function walkDirectory(rootPath, maxFiles = 5000) {
  const stack = [rootPath];
  const files = [];

  while (stack.length > 0 && files.length < maxFiles) {
    const current = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) stack.push(fullPath);
      } else if (entry.isFile()) {
        files.push(fullPath);
        if (files.length >= maxFiles) break;
      }
    }
  }

  return files;
}

function buildIndexSummary(workspacePath) {
  const startedAt = new Date().toISOString();
  const files = walkDirectory(workspacePath);
  const languageCounter = {};

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const lang = EXTENSION_LANGUAGE_MAP[ext] || "other";
    languageCounter[lang] = (languageCounter[lang] || 0) + 1;
  }

  const topLanguages = Object.entries(languageCounter)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    workspacePath,
    fileCount: files.length,
    topLanguages
  };
}

module.exports = {
  buildIndexSummary
};
