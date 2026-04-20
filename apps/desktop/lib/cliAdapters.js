const { spawn } = require("node:child_process");

const TOOL_MAP = {
  "claude-code": { bin: "claude", args: ["--print"] },
  "open-code": { bin: "open-code", args: [] },
  codex: { bin: "codex", args: [] },
  "cursor-cli": { bin: "cursor", args: ["--help"] }
};

function executeCommand(bin, args, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { shell: false });
    let stdout = "";
    let stderr = "";
    let done = false;

    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill("SIGTERM");
      resolve({
        ok: false,
        exitCode: null,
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

    child.on("error", (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: null,
        stdout,
        stderr: `${stderr}\n${err.message}`
      });
    });

    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({
        ok: code === 0,
        exitCode: code,
        stdout,
        stderr
      });
    });
  });
}

async function runAiTool(toolId, prompt, sessionContext = []) {
  const cfg = TOOL_MAP[toolId];
  if (!cfg) {
    return {
      ok: false,
      mode: "unsupported",
      summary: `Unsupported tool: ${toolId}`
    };
  }

  const args = [...cfg.args];
  const contextSlice = sessionContext.slice(-6).map((turn) => `${turn.role}: ${turn.content}`);
  const sessionPrompt = [
    "Continue this coding session with context:",
    ...contextSlice,
    `user: ${prompt}`
  ].join("\n");

  if (toolId === "codex") args.push(sessionPrompt);
  if (toolId === "open-code") args.push(sessionPrompt);
  if (toolId === "cursor-cli") args.push(sessionPrompt);
  if (toolId === "claude-code") args.push(sessionPrompt);

  const result = await executeCommand(cfg.bin, args, 12000);
  const text = result.stdout.trim() || result.stderr.trim();

  if (!result.ok) {
    return {
      ok: false,
      mode: "fallback",
      summary: `CLI ${cfg.bin} unavailable or failed, switched to local orchestrator fallback.`,
      raw: text
    };
  }

  return {
    ok: true,
    mode: "cli",
    summary: text.slice(0, 1200),
    assistantText: text.slice(0, 4000)
  };
}

module.exports = {
  runAiTool
};
