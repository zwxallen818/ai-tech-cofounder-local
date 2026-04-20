const state = {
  store: null,
  activeProjectId: null,
  editingProjectId: null,
  activeTab: "chat",
  openProjectMenuId: null,
  runMode: "agent",
  thinking: "middle",
  attachments: []
};

const $ = (id) => document.getElementById(id);

function basename(p) {
  const parts = (p || "").split(/[/\\]/);
  return parts[parts.length - 1] || p;
}

function workspaceStorageKey() {
  return state.activeProjectId ? `verdent-ws-${state.activeProjectId}` : null;
}

function defaultWorkspaceUi() {
  return {
    branch: "main",
    workspaces: [{ id: "base", name: "Base", branch: "main", mode: "branch", setupScript: "" }],
    activeWorkspaceId: "base"
  };
}

function loadWorkspaceUi() {
  const key = workspaceStorageKey();
  if (!key) return defaultWorkspaceUi();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultWorkspaceUi();
    return { ...defaultWorkspaceUi(), ...JSON.parse(raw) };
  } catch {
    return defaultWorkspaceUi();
  }
}

function saveWorkspaceUi(ui) {
  const key = workspaceStorageKey();
  if (!key) return;
  localStorage.setItem(key, JSON.stringify(ui));
}

function getActiveWorkspace(ui) {
  const list = ui.workspaces || [];
  const w = list.find((x) => x.id === ui.activeWorkspaceId) || list[0];
  return w || { id: "base", name: "Base", branch: "main", mode: "branch" };
}

function applyWorkspaceChrome() {
  const ui = loadWorkspaceUi();
  const w = getActiveWorkspace(ui);
  $("ws-active-chip").textContent = w.name;
  $("task-rail-workspace-label").textContent = w.name;
  const branchSel = $("ws-branch-select");
  if (branchSel && ui.branch && [...branchSel.options].some((o) => o.value === ui.branch)) {
    branchSel.value = ui.branch;
  }
}

function moveGlobalControls(view) {
  const ai = $("ai-tool-select");
  const perm = $("perm-wrap");
  if (!ai || !perm) return;
  if (view === "home") {
    $("ai-tool-home-wrap").appendChild(ai);
    $("perm-home-slot").appendChild(perm);
  } else {
    $("ai-tool-anchor").appendChild(ai);
    $("perm-workspace-slot").appendChild(perm);
  }
}

function renderProjectList() {
  const list = $("project-list");
  list.innerHTML = "";
  const projects = state.store.projects || [];

  if (projects.length === 0) {
    list.innerHTML = "<p>还没有项目，请先添加本地项目文件夹。</p>";
    return;
  }

  for (const p of projects) {
    const card = document.createElement("div");
    card.className = `project-card modern ${state.openProjectMenuId === p.id ? "menu-open" : ""}`;
    const dropdown =
      state.openProjectMenuId === p.id
        ? `
      <div class="project-dropdown">
        <button data-card-settings="${p.id}">设置</button>
        <button data-card-delete="${p.id}">删除</button>
      </div>
    `
        : "";
    card.innerHTML = `
      <strong>${p.name}</strong>
      <div class="meta">~/Desktop/${(p.workspacePath || p.folderPath).split("/").pop()}</div>
      <div class="card-actions">
        <button data-open="${p.id}">进入项目</button>
      </div>
      <button class="project-menu-trigger" data-toggle-menu="${p.id}">...</button>
      ${dropdown}
    `;
    list.appendChild(card);
  }
}

function renderProjectQuickList() {
  const node = $("project-quick-list");
  if (!node) return;
  node.innerHTML = "";
  const projects = state.store.projects || [];
  if (projects.length === 0) {
    node.innerHTML = "<p class=\"meta\">暂无项目</p>";
    return;
  }
  for (const p of projects) {
    const div = document.createElement("div");
    div.className = "project-quick-item";
    div.setAttribute("data-open-quick", p.id);
    div.innerHTML = `
      <strong>${p.name}</strong>
      <div class="meta">${p.workspacePath || p.folderPath}</div>
    `;
    node.appendChild(div);
  }
}

function renderAgents() {
  const builtin = $("builtin-agent-list");
  const custom = $("custom-agent-list");
  builtin.innerHTML = "";
  custom.innerHTML = "";

  for (const a of state.store.builtInAgents || []) {
    const item = document.createElement("li");
    item.textContent = `${a.name} - ${a.description}`;
    builtin.appendChild(item);
  }
  for (const a of state.store.customAgents || []) {
    const item = document.createElement("li");
    item.innerHTML = `
      <span>${a.name} (${a.model})</span>
      <span class="inline-actions">
        <button data-delete-agent="${a.id}">删除</button>
      </span>
    `;
    custom.appendChild(item);
  }
}

function renderIntegrationList(kind, nodeId, sourceKey) {
  const node = $(nodeId);
  node.innerHTML = "";
  const items = state.store.integrations?.[sourceKey] || [];
  if (kind === "mcp") {
    $("mcp-empty-state").classList.toggle("hidden", items.length !== 0);
  }
  if (items.length === 0) {
    node.innerHTML = "<li>暂无配置</li>";
    return;
  }

  for (const item of items) {
    const li = document.createElement("li");
    li.innerHTML = `
      <span>${item.name} ${item.enabled ? "(启用)" : "(停用)"}</span>
      <span class="inline-actions">
        <button data-toggle-kind="${kind}" data-toggle-id="${item.id}" data-toggle-enabled="${item.enabled ? "0" : "1"}">${item.enabled ? "停用" : "启用"}</button>
        <button data-delete-kind="${kind}" data-delete-id="${item.id}">删除</button>
      </span>
    `;
    node.appendChild(li);
  }
}

function renderIntegrations() {
  renderIntegrationList("skill", "skill-list", "skills");
  renderIntegrationList("mcp", "mcp-list", "mcpServers");
  renderIntegrationList("lsp", "lsp-list", "lspServers");
  renderComposerSkills();
}

function renderSessions() {
  const node = $("session-log");
  const sessions = state.store.sessions || [];
  node.innerHTML = "";
  if (sessions.length === 0) {
    node.innerHTML = "<p>暂无执行日志</p>";
    return;
  }
  for (const session of sessions.slice(0, 8)) {
    const row = document.createElement("p");
    row.textContent = `${new Date(session.createdAt).toLocaleTimeString()} | ${session.detail}`;
    node.appendChild(row);
  }
}

function renderChatHistory(history = []) {
  const log = $("chat-log");
  log.innerHTML = "";
  for (const turn of history.slice(-30)) {
    addChatLog(`${turn.role === "user" ? "你" : "助手"}：${turn.content}`);
  }
}

function renderKanban() {
  const node = $("kanban-columns");
  const tasks = (state.store.tasks || []).filter(
    (task) => task.projectId === state.activeProjectId || task.projectId === null
  );
  const columns = [
    { id: "todo", title: "待处理" },
    { id: "in_progress", title: "进行中" },
    { id: "review", title: "待审核" },
    { id: "done", title: "已完成" }
  ];
  node.innerHTML = "";
  for (const col of columns) {
    const wrapper = document.createElement("div");
    wrapper.className = "kanban-column";
    wrapper.innerHTML = `<h4>${col.title}</h4>`;
    for (const task of tasks.filter((item) => item.status === col.id)) {
      const card = document.createElement("div");
      card.className = "kanban-task";
      card.innerHTML = `
        <strong>${task.title}</strong>
        <div class="meta">priority=${task.priority}</div>
        <div class="inline-actions">
          <button data-task-next="${task.id}">下一列</button>
          <button data-task-del="${task.id}">删除</button>
        </div>
      `;
      wrapper.appendChild(card);
    }
    node.appendChild(wrapper);
  }
}

function setMainTab(tab) {
  state.activeTab = tab;
  for (const btn of document.querySelectorAll(".workspace-chrome [data-tab]")) {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
  }
  const chatVisible = tab === "chat";
  $("chat-hero").classList.toggle("hidden", !chatVisible);
  $("chat-log").classList.toggle("hidden", !chatVisible);
  $("session-log").classList.toggle("hidden", !chatVisible);
  const composer = $("workspace-composer");
  if (composer) composer.classList.toggle("hidden", !chatVisible);
  $("diff-panel").classList.toggle("hidden", tab !== "diff");
  $("kanban-panel").classList.toggle("hidden", tab !== "kanban");
  if (tab === "kanban") renderKanban();
}

function setSettingsPanel(panelKey) {
  const titleMap = {
    agents: "子代理",
    skills: "技能",
    mcp: "MCP",
    lsp: "LSP"
  };
  $("settings-title").textContent = titleMap[panelKey] || "设置";
  for (const panel of document.querySelectorAll("[data-settings-panel]")) {
    panel.classList.toggle("hidden", panel.getAttribute("data-settings-panel") !== panelKey);
  }
  for (const item of document.querySelectorAll(".settings-nav-item[data-settings-target]")) {
    item.classList.toggle("active", item.getAttribute("data-settings-target") === panelKey);
  }
}

function setProjectSettingsPanel(panelKey) {
  const titleMap = {
    basic: "基本信息",
    rules: "项目规则",
    workspace: "工作区",
    index: "索引"
  };
  $("project-settings-title").textContent = titleMap[panelKey] || "项目设置";
  for (const panel of document.querySelectorAll("[data-project-settings-panel]")) {
    panel.classList.toggle("hidden", panel.getAttribute("data-project-settings-panel") !== panelKey);
  }
  for (const item of document.querySelectorAll("[data-project-settings-target]")) {
    item.classList.toggle("active", item.getAttribute("data-project-settings-target") === panelKey);
  }
}

function loadProjectSettings(project) {
  if (!project) return;
  $("project-settings-name").textContent = project.name;
  $("ps-name").value = project.name || "";
  $("ps-folder").value = project.folderPath || "";
  $("ps-workspace").value = project.workspacePath || "";
  $("ps-rules").value =
    project.rulesText ||
    "# Sample AGENTS.md file\n\n## Dev tips\n- Keep changes small and reversible.\n- Validate with tests before merging.";
  $("ps-script").value =
    project.setupScript ||
    "# 安装依赖\npnpm i\n\n# 构建\npnpm run build";
  const summary = project.indexSummary
    ? `已索引 ${project.indexSummary.fileCount} 个文件（${project.indexedAt || "刚刚"}）`
    : "尚未索引";
  $("ps-index-summary").textContent = summary;
}

function setView(view) {
  $("home-view").classList.toggle("hidden", view !== "home");
  $("chat-view").classList.toggle("hidden", view !== "chat");
  $("app-main").classList.toggle("is-chat-view", view === "chat");
  moveGlobalControls(view);
  if (view === "chat") renderSessions();
}

async function refreshBranchSelectors() {
  if (!state.activeProjectId) return;
  const branches = await window.verdentApi.listBranches(state.activeProjectId);
  const ws = $("ws-branch-select");
  const nw = $("nw-branch-from");
  if (!ws || !nw) return;
  ws.innerHTML = "";
  nw.innerHTML = "";
  for (const b of branches) {
    ws.add(new Option(b, b));
    nw.add(new Option(b, b));
  }
  const ui = loadWorkspaceUi();
  const pick = ui.branch && branches.includes(ui.branch) ? ui.branch : branches[0];
  ws.value = pick;
  nw.value = pick;
  ui.branch = pick;
  saveWorkspaceUi(ui);
}

function renderComposerSkills() {
  const sel = $("composer-skill");
  if (!sel) return;
  const prev = sel.value;
  const skills = state.store?.integrations?.skills || [];
  sel.innerHTML = '<option value="">（未选择）</option>';
  for (const s of skills) {
    if (s.enabled === false) continue;
    const opt = document.createElement("option");
    opt.value = s.name;
    opt.textContent = s.name;
    sel.appendChild(opt);
  }
  if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

function renderComposerSubagents() {
  const sel = $("composer-subagent");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">（未选择）</option>';
  const built = state.store?.builtInAgents || [];
  const custom = state.store?.customAgents || [];
  for (const a of [...built, ...custom]) {
    const opt = document.createElement("option");
    const label = `${a.name}`;
    opt.value = a.name;
    opt.textContent = label;
    sel.appendChild(opt);
  }
  if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

function renderAttachmentChips() {
  const host = $("attachment-chips");
  if (!host) return;
  host.innerHTML = "";
  state.attachments.forEach((item, idx) => {
    const chip = document.createElement("span");
    chip.className = "attach-chip";
    chip.innerHTML = `<span>${item.name}</span><button type="button" data-rm-attach="${idx}" aria-label="移除">×</button>`;
    host.appendChild(chip);
  });
}

function collectSendOptions() {
  const ui = loadWorkspaceUi();
  const w = getActiveWorkspace(ui);
  return {
    branch: $("ws-branch-select")?.value || ui.branch,
    workspaceName: w.name,
    runMode: state.runMode,
    thinkingLevel: state.thinking,
    selectedTool: $("ai-tool-select")?.value,
    selectedSkill: $("composer-skill")?.value || "",
    subAgentHint: $("composer-subagent")?.value || "",
    planHint: $("composer-plan")?.value.trim() || "",
    skillHint: $("composer-skill-tag")?.value.trim() || "",
    attachments: state.attachments.map((a) => a.path)
  };
}

function wireWorkspaceChrome() {
  $("btn-new-workspace").onclick = () => {
    refreshBranchSelectors().then(() => {
      $("nw-name").value = "";
      $("nw-name-count").textContent = "0/100";
      $("nw-setup-script").value = "";
      document.querySelector('input[name="nw-mode"][value="branch"]').checked = true;
      $("new-workspace-dialog").showModal();
    });
  };
  $("close-new-workspace").onclick = () => $("new-workspace-dialog").close();
  $("nw-cancel").onclick = () => $("new-workspace-dialog").close();
  $("nw-name").oninput = (e) => {
    $("nw-name-count").textContent = `${e.target.value.length}/100`;
  };
  $("nw-confirm").onclick = () => {
    const name = $("nw-name").value.trim() || "workspace";
    const mode = document.querySelector('input[name="nw-mode"]:checked')?.value || "branch";
    const ui = loadWorkspaceUi();
    const id = `ws_${Date.now()}`;
    const branchFrom = $("nw-branch-from").value;
    const setupScript = $("nw-setup-script").value.trim();
    ui.workspaces.push({
      id,
      name: name.slice(0, 100),
      branch: branchFrom,
      mode,
      setupScript
    });
    ui.activeWorkspaceId = id;
    if (mode === "branch") ui.branch = branchFrom;
    saveWorkspaceUi(ui);
    applyWorkspaceChrome();
    $("new-workspace-dialog").close();
  };
  $("ws-branch-select").onchange = () => {
    const ui = loadWorkspaceUi();
    ui.branch = $("ws-branch-select").value;
    saveWorkspaceUi(ui);
  };
  $("open-verdent-settings-ws").onclick = () => $("verdent-settings-dialog").showModal();
  $("ws-search-btn").onclick = () => $("chat-message").focus();
  $("chat-fab").onclick = () => $("chat-message").focus();
  $("btn-new-task").onclick = () => {
    $("page-task-title").textContent = "新建任务";
    $("chat-message").focus();
  };
  $("composer-attach").onclick = async () => {
    const paths = await window.verdentApi.pickFiles({});
    if (!paths?.length) return;
    for (const p of paths) {
      state.attachments.push({ path: p, name: basename(p) });
    }
    renderAttachmentChips();
  };
  $("attachment-chips").onclick = (e) => {
    const idx = e.target.getAttribute("data-rm-attach");
    if (idx == null) return;
    state.attachments.splice(Number(idx), 1);
    renderAttachmentChips();
  };
  for (const btn of document.querySelectorAll("[data-run-mode]")) {
    btn.onclick = () => {
      state.runMode = btn.getAttribute("data-run-mode");
      for (const b of document.querySelectorAll("[data-run-mode]")) {
        b.classList.toggle("active", b.getAttribute("data-run-mode") === state.runMode);
      }
    };
  }
  for (const btn of document.querySelectorAll("[data-think]")) {
    btn.onclick = () => {
      state.thinking = btn.getAttribute("data-think");
      for (const b of document.querySelectorAll("[data-think]")) {
        b.classList.toggle("active", b.getAttribute("data-think") === state.thinking);
      }
    };
  }
  $("chat-message").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      $("send-message").click();
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
      const chatOpen = !$("chat-view").classList.contains("hidden");
      if (chatOpen) {
        e.preventDefault();
        $("btn-new-task").click();
      }
    }
  });
}

function currentProject() {
  return (state.store.projects || []).find((p) => p.id === state.activeProjectId);
}

async function enterProject(projectId) {
  state.activeProjectId = projectId;
  state.attachments = [];
  renderAttachmentChips();
  const p = currentProject();
  $("active-project-name").textContent = p ? p.name : "未选择项目";
  setView("chat");
  await refreshBranchSelectors();
  applyWorkspaceChrome();
  renderComposerSubagents();
  renderComposerSkills();
  const history = await window.verdentApi.getChatHistory(projectId);
  renderChatHistory(history);
  setMainTab("chat");
  renderSessions();
}

function addChatLog(text) {
  const line = document.createElement("p");
  line.textContent = text;
  $("chat-log").appendChild(line);
}

async function boot() {
  state.store = await window.verdentApi.getStore();
  $("ai-tool-select").value = state.store.settings.selectedAiTool || "claude-code";
  $("permission-mode-select").value = state.store.settings.permissionMode || "auto-run";
  renderProjectList();
  renderProjectQuickList();
  renderAgents();
  renderIntegrations();
  renderSessions();
  moveGlobalControls("home");
  wireWorkspaceChrome();

  $("go-home").onclick = () => setView("home");
  $("open-verdent-settings").onclick = () => $("verdent-settings-dialog").showModal();
  $("close-verdent-settings").onclick = () => $("verdent-settings-dialog").close();
  for (const item of document.querySelectorAll(".settings-nav-item[data-settings-target]")) {
    item.onclick = () => setSettingsPanel(item.getAttribute("data-settings-target"));
  }
  for (const btn of document.querySelectorAll(".workspace-chrome [data-tab]")) {
    btn.onclick = () => setMainTab(btn.getAttribute("data-tab"));
  }

  $("pick-folder").onclick = async () => {
    const p = await window.verdentApi.pickFolder();
    if (p) $("project-folder").value = p;
  };

  $("add-project").onclick = async () => {
    const name = $("project-name").value.trim();
    const folderPath = $("project-folder").value.trim();
    if (!name || !folderPath) return;
    state.store = await window.verdentApi.addProject({ name, folderPath });
    $("project-name").value = "";
    $("project-folder").value = "";
    renderProjectList();
    renderProjectQuickList();
  };

  $("project-list").onclick = async (evt) => {
    const open = evt.target.getAttribute("data-open");
    const toggleMenu = evt.target.getAttribute("data-toggle-menu");
    const cardSettings = evt.target.getAttribute("data-card-settings");
    const cardDelete = evt.target.getAttribute("data-card-delete");

    if (open) {
      await enterProject(open);
      return;
    }

    if (toggleMenu) {
      state.openProjectMenuId = state.openProjectMenuId === toggleMenu ? null : toggleMenu;
      renderProjectList();
      return;
    }

    if (cardSettings) {
      state.editingProjectId = cardSettings;
      const p = (state.store.projects || []).find((x) => x.id === cardSettings);
      loadProjectSettings(p);
      setProjectSettingsPanel("basic");
      $("project-settings-dialog").showModal();
      state.openProjectMenuId = null;
      renderProjectList();
      return;
    }

    if (cardDelete) {
      state.store = await window.verdentApi.deleteProject(cardDelete);
      state.openProjectMenuId = null;
      renderProjectList();
      renderProjectQuickList();
    }
  };

  $("project-quick-list").onclick = async (evt) => {
    const open = evt.target.getAttribute("data-open-quick") || evt.target.closest("[data-open-quick]")?.getAttribute("data-open-quick");
    if (!open) return;
    await enterProject(open);
  };

  $("custom-agent-list").onclick = async (evt) => {
    const id = evt.target.getAttribute("data-delete-agent");
    if (!id) return;
    state.store = await window.verdentApi.deleteAgent(id);
    renderAgents();
    renderComposerSubagents();
  };

  document.body.addEventListener("click", (evt) => {
    if (!evt.target.closest(".project-card.modern")) {
      if (state.openProjectMenuId !== null) {
        state.openProjectMenuId = null;
        renderProjectList();
      }
    }
  });

  $("close-project-settings").onclick = () => $("project-settings-dialog").close();
  for (const item of document.querySelectorAll("[data-project-settings-target]")) {
    item.onclick = () => setProjectSettingsPanel(item.getAttribute("data-project-settings-target"));
  }

  $("save-workspace-btn").onclick = async () => {
    if (!state.editingProjectId) return;
    state.store = await window.verdentApi.updateProject({
      id: state.editingProjectId,
      workspacePath: $("ps-workspace").value.trim(),
      setupScript: $("ps-script").value.trim()
    });
    renderProjectList();
    renderProjectQuickList();
    loadProjectSettings((state.store.projects || []).find((p) => p.id === state.editingProjectId));
  };

  $("run-index").onclick = async () => {
    if (!state.editingProjectId) return;
    state.store = await window.verdentApi.indexProject(state.editingProjectId);
    renderProjectList();
    renderProjectQuickList();
    renderSessions();
    loadProjectSettings((state.store.projects || []).find((p) => p.id === state.editingProjectId));
  };

  $("refresh-index-btn").onclick = () => {
    const p = (state.store.projects || []).find((x) => x.id === state.editingProjectId);
    loadProjectSettings(p);
  };

  $("save-rules-btn").onclick = async () => {
    if (!state.editingProjectId) return;
    state.store = await window.verdentApi.updateProject({
      id: state.editingProjectId,
      rulesText: $("ps-rules").value
    });
  };

  $("delete-project-danger").onclick = async () => {
    if (!state.editingProjectId) return;
    state.store = await window.verdentApi.deleteProject(state.editingProjectId);
    state.editingProjectId = null;
    $("project-settings-dialog").close();
    renderProjectList();
    renderProjectQuickList();
  };

  $("ai-tool-select").onchange = async (evt) => {
    state.store = await window.verdentApi.setAiTool(evt.target.value);
  };
  $("permission-mode-select").onchange = async (evt) => {
    state.store = await window.verdentApi.setPermissionMode(evt.target.value);
  };

  $("create-agent").onclick = async () => {
    const payload = {
      name: $("agent-name").value.trim(),
      model: $("agent-model").value.trim(),
      description: $("agent-desc").value.trim(),
      prompt: $("agent-prompt").value.trim()
    };
    if (!payload.name || !payload.model) return;
    state.store = await window.verdentApi.createAgent(payload);
    $("agent-name").value = "";
    $("agent-model").value = "";
    $("agent-desc").value = "";
    $("agent-prompt").value = "";
    renderAgents();
    renderComposerSubagents();
  };

  $("send-message").onclick = async () => {
    const msg = $("chat-message").value.trim();
    if (!msg) return;
    if (!state.activeProjectId) {
      addChatLog("系统：请先从项目列表进入一个项目再聊天。");
      return;
    }
    const options = collectSendOptions();
    addChatLog(`你：${msg}`);
    const result = await window.verdentApi.sendChat({
      projectId: state.activeProjectId,
      message: msg,
      options
    });
    addChatLog(
      `编排器：路由到 ${result.route.agent}（置信度 ${result.route.confidence.toFixed(2)}）`
    );
    addChatLog(`执行器：${result.toolResult.summary}`);
    state.store = await window.verdentApi.getStore();
    const history = await window.verdentApi.getChatHistory(state.activeProjectId);
    renderChatHistory(history);
    renderSessions();
    $("chat-message").value = "";
    state.attachments = [];
    renderAttachmentChips();
  };

  $("refresh-diff").onclick = async () => {
    if (!state.activeProjectId) return;
    const diff = await window.verdentApi.getProjectDiff(state.activeProjectId);
    $("diff-summary").textContent = diff.summary || "";
    $("diff-content").textContent = diff.content || "";
  };

  $("add-task").onclick = async () => {
    const title = $("task-title").value.trim();
    if (!title || !state.activeProjectId) return;
    state.store = await window.verdentApi.createTask({
      projectId: state.activeProjectId,
      title,
      priority: $("task-priority").value,
      status: "todo"
    });
    $("task-title").value = "";
    renderKanban();
  };

  $("kanban-columns").onclick = async (evt) => {
    const delId = evt.target.getAttribute("data-task-del");
    const nextId = evt.target.getAttribute("data-task-next");
    if (delId) {
      state.store = await window.verdentApi.deleteTask(delId);
      renderKanban();
      return;
    }
    if (!nextId) return;
    const order = ["todo", "in_progress", "review", "done"];
    const task = (state.store.tasks || []).find((item) => item.id === nextId);
    if (!task) return;
    const idx = order.indexOf(task.status);
    const next = order[Math.min(idx + 1, order.length - 1)];
    state.store = await window.verdentApi.updateTaskStatus({ id: nextId, status: next });
    renderKanban();
  };

  function wireIntegrationActions(nodeId) {
    $(nodeId).onclick = async (evt) => {
      const toggleKind = evt.target.getAttribute("data-toggle-kind");
      const toggleId = evt.target.getAttribute("data-toggle-id");
      const toggleEnabled = evt.target.getAttribute("data-toggle-enabled");
      const deleteKind = evt.target.getAttribute("data-delete-kind");
      const deleteId = evt.target.getAttribute("data-delete-id");

      if (toggleKind && toggleId) {
        state.store = await window.verdentApi.toggleIntegration({
          kind: toggleKind,
          id: toggleId,
          enabled: toggleEnabled === "1"
        });
        renderIntegrations();
      }

      if (deleteKind && deleteId) {
        state.store = await window.verdentApi.deleteIntegration({
          kind: deleteKind,
          id: deleteId
        });
        renderIntegrations();
      }
    };
  }

  $("add-skill").onclick = async () => {
    const name = $("skill-name").value.trim();
    const command = $("skill-command").value.trim();
    if (!name) return;
    state.store = await window.verdentApi.addIntegration({
      kind: "skill",
      name,
      command
    });
    $("skill-name").value = "";
    $("skill-command").value = "";
    renderIntegrations();
  };

  $("add-mcp").onclick = async () => {
    const name = $("mcp-name").value.trim();
    const command = $("mcp-command").value.trim();
    if (!name) return;
    state.store = await window.verdentApi.addIntegration({
      kind: "mcp",
      name,
      command
    });
    $("mcp-name").value = "";
    $("mcp-command").value = "";
    renderIntegrations();
  };

  $("add-lsp").onclick = async () => {
    const name = $("lsp-name").value.trim();
    const command = $("lsp-command").value.trim();
    if (!name) return;
    state.store = await window.verdentApi.addIntegration({
      kind: "lsp",
      name,
      command
    });
    $("lsp-name").value = "";
    $("lsp-command").value = "";
    renderIntegrations();
  };

  wireIntegrationActions("skill-list");
  wireIntegrationActions("mcp-list");
  wireIntegrationActions("lsp-list");
  setSettingsPanel("agents");
}

boot();
