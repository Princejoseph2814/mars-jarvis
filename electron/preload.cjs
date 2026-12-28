const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("ejNexusDesktopApp", Object.freeze({
  isDesktop: true,
  platform: "windows"
}));
