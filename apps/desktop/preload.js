const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("verdentApi", {
  getStore: () => ipcRenderer.invoke("store:get"),
  addProject: (payload) => ipcRenderer.invoke("project:add", payload),
  deleteProject: (projectId) => ipcRenderer.invoke("project:delete", projectId),
  updateProject: (payload) => ipcRenderer.invoke("project:update", payload),
  indexProject: (projectId) => ipcRenderer.invoke("project:index", projectId),
  pickFolder: () => ipcRenderer.invoke("dialog:pickFolder"),
  pickFiles: (options) => ipcRenderer.invoke("dialog:pickFiles", options),
  listBranches: (projectId) => ipcRenderer.invoke("project:listBranches", projectId),
  setAiTool: (tool) => ipcRenderer.invoke("setting:setAiTool", tool),
  setPermissionMode: (mode) => ipcRenderer.invoke("setting:setPermissionMode", mode),
  createAgent: (payload) => ipcRenderer.invoke("agent:create", payload),
  deleteAgent: (agentId) => ipcRenderer.invoke("agent:delete", agentId),
  sendChat: (payload) => ipcRenderer.invoke("chat:send", payload),
  getChatHistory: (projectId) => ipcRenderer.invoke("chat:history", projectId),
  getProjectDiff: (projectId) => ipcRenderer.invoke("project:diff", projectId),
  createTask: (payload) => ipcRenderer.invoke("task:create", payload),
  updateTaskStatus: (payload) => ipcRenderer.invoke("task:updateStatus", payload),
  deleteTask: (taskId) => ipcRenderer.invoke("task:delete", taskId),
  addIntegration: (payload) => ipcRenderer.invoke("integration:add", payload),
  toggleIntegration: (payload) => ipcRenderer.invoke("integration:toggle", payload),
  deleteIntegration: (payload) => ipcRenderer.invoke("integration:delete", payload)
});
