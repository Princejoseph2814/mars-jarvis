const { app, BrowserWindow, protocol, shell, ipcMain } = require("electron");
const { listCyberTools, installCyberTool, runNmapInventory, runWifiAudit, runLocalFolderScan, runYaraScan, runForensicFileAnalysis } = require("./cyber-tools.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "ejnexus",
    privileges: {
      standard: true,
      secure: true,
      allowServiceWorkers: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true
    }
  }
]);

const APP_SCHEME = "ejnexus:";
const APP_HOST = "app";
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8"
};

function appFilePath(requestUrl) {
  const url = new URL(requestUrl);
  if (url.protocol !== APP_SCHEME || url.hostname !== APP_HOST) {
    throw new Error("Blocked an unexpected application URL.");
  }
  let pathname = decodeURIComponent(url.pathname || "/");
  if (pathname === "/") pathname = "/index.html";
  const root = path.resolve(app.getAppPath());
  const target = path.resolve(root, "." + pathname);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("Blocked a path outside the EJ Nexus application.");
  }
  return target;
}

async function serveAppFile(request) {
  try {
    const filePath = appFilePath(request.url);
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) return new Response("Not found", { status: 404 });
    const body = await fs.readFile(filePath);
    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-cache"
      }
    });
  } catch (_) {
    return new Response("EJ Nexus application resource not found.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
}

function openExternalIfSafe(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol === "https:" || url.protocol === "http:") shell.openExternal(url.href);
  } catch (_) {}
}

function isTrustedAppFrame(event) {
  try {
    const url = new URL(event.senderFrame.url);
    return url.protocol === APP_SCHEME && url.hostname === APP_HOST;
  } catch (_) {
    return false;
  }
}

ipcMain.handle("cyber-tools:list", event => {
  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted tool-manager request.");
  return listCyberTools();
});
ipcMain.handle("cyber-tools:install", (event, id) => {
  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted tool-manager request.");
  return installCyberTool(id);
});
ipcMain.handle("cyber-tools:nmap-inventory", (event, target, authorised) => {
  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted scan request.");
  return runNmapInventory(target, authorised);
});
ipcMain.handle("cyber-tools:wifi-audit", event => {\n  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted Wi-Fi audit request.");\n  return runWifiAudit();\n});\nipcMain.handle("cyber-tools:local-scan", (event, toolId) => {
  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted scan request.");
  return runLocalFolderScan(toolId);
});
ipcMain.handle("cyber-tools:yara", event => {
  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted analysis request.");
  return runYaraScan();
});
ipcMain.handle("cyber-tools:forensics", event => {
  if (!isTrustedAppFrame(event)) throw new Error("Blocked an untrusted analysis request.");
  return runForensicFileAnalysis();
});

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#020817",
    title: "EJ Nexus",
    icon: path.join(app.getAppPath(), "icon-512.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });

  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternalIfSafe(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, targetUrl) => {
    try {
      const target = new URL(targetUrl);
      if (target.protocol === APP_SCHEME && target.hostname === APP_HOST) return;
    } catch (_) {}
    event.preventDefault();
    openExternalIfSafe(targetUrl);
  });
  window.webContents.on("will-attach-webview", event => event.preventDefault());
  window.loadURL("ejnexus://app/");
}

app.whenReady().then(() => {
  protocol.handle("ejnexus", serveAppFile);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
