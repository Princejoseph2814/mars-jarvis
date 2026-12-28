const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ejNexusDesktopApp", Object.freeze({
  isDesktop: true,
  platform: "windows"
}));

contextBridge.exposeInMainWorld("ejNexusCyberTools", Object.freeze({
  list: () => ipcRenderer.invoke("cyber-tools:list"),
  install: id => ipcRenderer.invoke("cyber-tools:install", id)
}));
