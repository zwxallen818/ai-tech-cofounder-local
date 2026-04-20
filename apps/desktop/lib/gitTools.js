const { spawn } = require("node:child_process");

function runGit(projectPath, args, timeoutMs = 10000) {
  return new Promise((resolve) => {
    const child = spawn("git", ["-C", projectPath, ...args], { shell: false });
    let stdout = "";
    let stderr = "";
    let done = false;

    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill("SIGTERM");
      resolve({
        ok: false,
        stdout,
        stderr: `${stderr}\nTimed out after ${timeoutMs}ms`
      });
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        stdout,
        stderr: `${stderr}\n${error.message}`
      });
    });
    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({
        ok: code === 0,
        stdout,
        stderr
      });
    });
  });
}

async function getProjectDiff(projectPath) {
  const status = await runGit(projectPath, ["status", "--short"]);
  if (!status.ok) {
    return {
      ok: false,
      summary: "Not a git repository or git unavailable.",
      content: status.stderr || status.stdout
    };
  }

  const diff = await runGit(projectPath, ["diff", "--", "."]);
  const stat = await runGit(projectPath, ["diff", "--stat", "--", "."]);
  return {
    ok: true,
    summary: stat.stdout.trim() || "No unstaged changes.",
    content: diff.stdout.trim() || "Working tree clean."
  };
}

module.exports = {
  getProjectDiff
};
