const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { routeMessage } = require("./lib/orchestrator");
const { runAiTool } = require("./lib/cliAdapters");
const { buildIndexSummary } = require("./lib/indexer");
const { getProjectDiff, listBranches } = require("./lib/gitTools");

const STORE_FILE = "local-state.json";

function getStorePath() {
  return path.join(app.getPath("userData"), STORE_FILE);
}

function defaultState() {
  return {
    projects: [],
    settings: {
      selectedAiTool: "claude-code",
      permissionMode: "auto-run"
    },
    integrations: {
      skills: [],
      mcpServers: [],
      lspServers: []
    },
    builtInAgents: [
      {
        id: "general-verdent",
        name: "General Verdent",
        model: "default",
        description: "A versatile agent for research and multi-step tasks.",
        prompt: "You are General Verdent."
      },
      {
        id: "verifier-verdent",
        name: "Verifier Verdent",
        model: "default",
        description: "Quick code checks and validation.",
        prompt: "You are Verifier Verdent."
      },
      {
        id: "fast-context-verdent",
        name: "Fast Context Verdent",
        model: "default",
        description: "Fast code location and context evidence.",
        prompt: "You are Fast Context Verdent."
      },
      {
        id: "verdent-helper",
        name: "Verdent Helper Verdent",
        model: "default",
        description: "Documentation and usage guidance for Verdent.",
        prompt: "You are Verdent Helper Verdent."
      },
      {
        id: "reviewer-verdent",
        name: "Reviewer Verdent",
        model: "default",
        description: "Finds errors, risks, and suggested fixes.",
        prompt: "You are Reviewer Verdent."
      },
      {
        id: "multi-model-planner",
        name: "Multi-Model Planner Verdent",
        model: "default",
        description: "Cross-validates plans with multiple models.",
        prompt: "You are Multi-Model Planner Verdent."
      }
    ],
    customAgents: [],
    sessions: [],
    chatSessions: [],
    tasks: []
  };
}

function readState() {
  const p = getStorePath();
  if (!fs.existsSync(p)) return defaultState();
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return defaultState();
  }
}

function writeState(state) {
  fs.writeFileSync(getStorePath(), JSON.stringify(state, null, 2), "utf8");
}

function ensureStateShape(state) {
  if (!state.settings) state.settings = { selectedAiTool: "claude-code" };
  if (!state.settings.permissionMode) state.settings.permissionMode = "auto-run";
  if (!state.integrations) {
    state.integrations = { skills: [], mcpServers: [], lspServers: [] };
  }
  if (!Array.isArray(state.integrations.skills)) state.integrations.skills = [];
  if (!Array.isArray(state.integrations.mcpServers)) state.integrations.mcpServers = [];
  if (!Array.isArray(state.integrations.lspServers)) state.integrations.lspServers = [];
  if (!Array.isArray(state.customAgents)) state.customAgents = [];
  if (!Array.isArray(state.builtInAgents)) state.builtInAgents = defaultState().builtInAgents;
  if (!Array.isArray(state.sessions)) state.sessions = [];
  if (!Array.isArray(state.chatSessions)) state.chatSessions = [];
  if (!Array.isArray(state.tasks)) state.tasks = [];
  if (!Array.isArray(state.projects)) state.projects = [];
  return state;
}

function ensureChatSession(state, projectId) {
  let session = state.chatSessions.find((item) => item.projectId === projectId);
  if (!session) {
    session = {
      id: `chat_${Date.now()}`,
      projectId,
      tool: state.settings.selectedAiTool,
      turns: []
    };
    state.chatSessions.unshift(session);
  }
  return session;
}

function hasDangerousCommand(text) {
  const lowered = text.toLowerCase();
  return [
    "rm -rf",
    "sudo ",
    "chmod 777",
    "mkfs",
    "dd if=",
    "shutdown",
    "reboot"
  ].some((bad) => lowered.includes(bad));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, "../ui/index.html"));
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("store:get", async () => ensureStateShape(readState()));

ipcMain.handle("project:add", async (_evt, payload) => {
  const state = ensureStateShape(readState());
  const project = {
    id: `proj_${Date.now()}`,
    name: payload.name,
    folderPath: payload.folderPath,
    workspacePath: payload.workspacePath || payload.folderPath,
    indexedAt: null,
    indexSummary: null
  };
  state.projects.unshift(project);
  writeState(state);
  return state;
});

ipcMain.handle("project:delete", async (_evt, projectId) => {
  const state = ensureStateShape(readState());
  state.projects = state.projects.filter((p) => p.id !== projectId);
  writeState(state);
  return state;
});

ipcMain.handle("project:update", async (_evt, payload) => {
  const state = ensureStateShape(readState());
  state.projects = state.projects.map((p) =>
    p.id === payload.id ? { ...p, ...payload } : p
  );
  writeState(state);
  return state;
});

ipcMain.handle("project:index", async (_evt, projectId) => {
  const state = ensureStateShape(readState());
  let summary = null;

  state.projects = state.projects.map((p) =>
    p.id === projectId
      ? {
          ...p,
          indexedAt: new Date().toISOString(),
          indexSummary: (() => {
            try {
              summary = buildIndexSummary(p.workspacePath || p.folderPath);
              return summary;
            } catch (error) {
              return {
                error: error.message,
                completedAt: new Date().toISOString()
              };
            }
          })()
        }
      : p
  );

  if (summary) {
    state.sessions.unshift({
      id: `session_${Date.now()}`,
      type: "indexing",
      projectId,
      createdAt: new Date().toISOString(),
      detail: `Indexed ${summary.fileCount} files`
    });
  }
  writeState(state);
  return state;
});

ipcMain.handle("dialog:pickFolder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory"]
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle("dialog:pickFiles", async (_evt, options = {}) => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile", "multiSelections"],
    filters: options.filters || [
      { name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp"] },
      { name: "All", extensions: ["*"] }
    ]
  });
  if (result.canceled || result.filePaths.length === 0) return [];
  return result.filePaths;
});

function buildPromptWithContext(message, opts = {}) {
  const lines = [];
  if (opts.branch) lines.push(`[Branch: ${opts.branch}]`);
  if (opts.workspaceName) lines.push(`[Workspace: ${opts.workspaceName}]`);
  if (opts.runMode) lines.push(`[RunMode: ${opts.runMode}]`);
  if (opts.thinkingLevel) lines.push(`[Thinking: ${opts.thinkingLevel}]`);
  if (opts.selectedTool) lines.push(`[AI-Tool: ${opts.selectedTool}]`);
  if (opts.selectedSkill) lines.push(`[Skill: ${opts.selectedSkill}]`);
  if (opts.subAgentHint) lines.push(`[SubAgent: ${opts.subAgentHint}]`);
  if (opts.planHint) lines.push(`[Plan: ${opts.planHint}]`);
  if (opts.skillHint) lines.push(`[SkillTag: ${opts.skillHint}]`);
  if (opts.attachments?.length) {
    lines.push(`[Attachments: ${opts.attachments.join(" | ")}]`);
  }
  lines.push(message);
  return lines.join("\n");
}

ipcMain.handle("setting:setAiTool", async (_evt, tool) => {
  const state = ensureStateShape(readState());
  state.settings.selectedAiTool = tool;
  writeState(state);
  return state;
});

ipcMain.handle("setting:setPermissionMode", async (_evt, mode) => {
  const state = ensureStateShape(readState());
  state.settings.permissionMode = mode;
  writeState(state);
  return state;
});

ipcMain.handle("agent:create", async (_evt, payload) => {
  const state = ensureStateShape(readState());
  const newAgent = {
    id: `custom_${Date.now()}`,
    name: payload.name,
    model: payload.model,
    description: payload.description,
    prompt: payload.prompt
  };
  state.customAgents.push(newAgent);
  writeState(state);
  return state;
});

ipcMain.handle("agent:delete", async (_evt, agentId) => {
  const state = ensureStateShape(readState());
  state.customAgents = state.customAgents.filter((agent) => agent.id !== agentId);
  writeState(state);
  return state;
});

ipcMain.handle("chat:send", async (_evt, payload) => {
  const state = ensureStateShape(readState());
  const permissionMode = state.settings.permissionMode || "auto-run";
  if (permissionMode !== "skip-permission" && hasDangerousCommand(payload.message)) {
    return {
      route: { agent: "Permission Guard", confidence: 0.99, reason: "Dangerous command pattern" },
      toolResult: {
        ok: false,
        mode: "blocked",
        summary: `Blocked by permission mode "${permissionMode}". Dangerous command detected.`
      },
      session: null
    };
  }

  const opts = payload.options || {};
  const expandedMessage = buildPromptWithContext(payload.message, opts);
  const route = routeMessage(payload.message, state.customAgents);
  const chatSession = ensureChatSession(state, payload.projectId || "global");
  chatSession.tool = state.settings.selectedAiTool;
  chatSession.turns.push({
    role: "user",
    content: payload.message,
    meta: opts,
    createdAt: new Date().toISOString()
  });

  const toolResult = await runAiTool(
    state.settings.selectedAiTool,
    expandedMessage,
    chatSession.turns
  );
  const assistantText =
    toolResult.assistantText || `[${route.agent}] I processed your request with ${state.settings.selectedAiTool}.`;
  chatSession.turns.push({
    role: "assistant",
    content: assistantText,
    createdAt: new Date().toISOString()
  });

  const entry = {
    id: `session_${Date.now()}`,
    type: "chat",
    projectId: payload.projectId || null,
    createdAt: new Date().toISOString(),
    detail: `Agent=${route.agent}; Tool=${state.settings.selectedAiTool}; Mode=${toolResult.mode}; Run=${opts.runMode || "agent"}; Think=${opts.thinkingLevel || "middle"}`,
    message: payload.message
  };
  state.sessions.unshift(entry);
  state.sessions = state.sessions.slice(0, 100);
  writeState(state);

  return {
    route,
    toolResult,
    session: entry
  };
});

ipcMain.handle("chat:history", async (_evt, projectId) => {
  const state = ensureStateShape(readState());
  const chatSession = state.chatSessions.find((item) => item.projectId === projectId);
  return chatSession ? chatSession.turns : [];
});

ipcMain.handle("project:diff", async (_evt, projectId) => {
  const state = ensureStateShape(readState());
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, summary: "Project not found.", content: "" };
  }
  const root = project.workspacePath || project.folderPath;
  return getProjectDiff(root);
});

ipcMain.handle("project:listBranches", async (_evt, projectId) => {
  const state = ensureStateShape(readState());
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) return ["main"];
  const root = project.workspacePath || project.folderPath;
  return listBranches(root);
});

ipcMain.handle("task:create", async (_evt, payload) => {
  const state = ensureStateShape(readState());
  const task = {
    id: `task_${Date.now()}`,
    projectId: payload.projectId || null,
    title: payload.title,
    status: payload.status || "todo",
    priority: payload.priority || "medium",
    assignee: payload.assignee || "orchestrator",
    createdAt: new Date().toISOString()
  };
  state.tasks.unshift(task);
  writeState(state);
  return state;
});

ipcMain.handle("task:updateStatus", async (_evt, payload) => {
  const state = ensureStateShape(readState());
  state.tasks = state.tasks.map((task) =>
    task.id === payload.id ? { ...task, status: payload.status } : task
  );
  writeState(state);
  return state;
});

ipcMain.handle("task:delete", async (_evt, taskId) => {
  const state = ensureStateShape(readState());
  state.tasks = state.tasks.filter((task) => task.id !== taskId);
  writeState(state);
  return state;
});

function addIntegrationItem(kind, payload) {
  const state = ensureStateShape(readState());
  const fieldMap = {
    skill: "skills",
    mcp: "mcpServers",
    lsp: "lspServers"
  };
  const field = fieldMap[kind];
  if (!field) return state;

  state.integrations[field].push({
    id: `${kind}_${Date.now()}`,
    name: payload.name,
    command: payload.command || "",
    description: payload.description || "",
    enabled: true
  });
  writeState(state);
  return state;
}

function toggleIntegrationItem(kind, id, enabled) {
  const state = ensureStateShape(readState());
  const fieldMap = {
    skill: "skills",
    mcp: "mcpServers",
    lsp: "lspServers"
  };
  const field = fieldMap[kind];
  if (!field) return state;

  state.integrations[field] = state.integrations[field].map((item) =>
    item.id === id ? { ...item, enabled } : item
  );
  writeState(state);
  return state;
}

function deleteIntegrationItem(kind, id) {
  const state = ensureStateShape(readState());
  const fieldMap = {
    skill: "skills",
    mcp: "mcpServers",
    lsp: "lspServers"
  };
  const field = fieldMap[kind];
  if (!field) return state;

  state.integrations[field] = state.integrations[field].filter((item) => item.id !== id);
  writeState(state);
  return state;
}

ipcMain.handle("integration:add", async (_evt, payload) => {
  return addIntegrationItem(payload.kind, payload);
});

ipcMain.handle("integration:toggle", async (_evt, payload) => {
  return toggleIntegrationItem(payload.kind, payload.id, payload.enabled);
});

ipcMain.handle("integration:delete", async (_evt, payload) => {
  return deleteIntegrationItem(payload.kind, payload.id);
});
