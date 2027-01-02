const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ejNexusDesktopApp", Object.freeze({
  isDesktop: true,
  platform: "windows"
}));

contextBridge.exposeInMainWorld("ejNexusCyberTools", Object.freeze({
  list: () => ipcRenderer.invoke("cyber-tools:list"),
  install: id => ipcRenderer.invoke("cyber-tools:install", id),
  runNmapInventory: (target, authorised) => ipcRenderer.invoke("cyber-tools:nmap-inventory", target, authorised),\n  runWifiAudit: () => ipcRenderer.invoke("cyber-tools:wifi-audit"),
  runLocalScan: toolId => ipcRenderer.invoke("cyber-tools:local-scan", toolId),
  runYaraScan: () => ipcRenderer.invoke("cyber-tools:yara"),
  runForensicFileAnalysis: () => ipcRenderer.invoke("cyber-tools:forensics")
}));
