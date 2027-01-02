const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const main = fs.readFileSync(path.join(root, "electron/main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(root, "electron/preload.cjs"), "utf8");
const cyberTools = fs.readFileSync(path.join(root, "electron/cyber-tools.cjs"), "utf8");
const appHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const agent = fs.readFileSync(path.join(root, "desktop-agent/ej_nexus_agent.py"), "utf8");

if (pkg.build?.productName !== "EJ Nexus" || pkg.build?.appId !== "app.ejnexus.desktop") {
  throw new Error("Desktop product identity is incorrect.");
}
for (const required of [
  "scheme: \"ejnexus\"", "standard: true", "secure: true", "allowServiceWorkers: true", "supportFetchAPI: true",
  "contextIsolation: true", "nodeIntegration: false", "sandbox: true",
  "window.loadURL(\"ejnexus://app/\")"
]) {
  if (!main.includes(required)) throw new Error("Missing desktop security requirement: " + required);
}
if (!preload.includes("isDesktop: true") || !preload.includes("platform: \"windows\"") || !preload.includes("runYaraScan") || !preload.includes("runForensicFileAnalysis")) {
  throw new Error("The desktop preload identity is missing.");
}
if (!appHtml.includes("localStorage.setItem(\"ej_device_type\",\"laptop\")") ||
    !appHtml.includes("localStorage.setItem(\"ej_device_class\",\"wide\")")) {
  throw new Error("The Windows app must select the laptop profile before onboarding.");
}
if (!preload.includes("runWifiAudit") || !preload.includes("ejNexusCyberTools")) {
  throw new Error("The restricted desktop Cyber Intelligence bridge is missing.");
}
if (!main.includes("cyber-tools:install") || !main.includes("cyber-tools:wifi-audit") || !main.includes("cyber-tools:yara") || !main.includes("cyber-tools:forensics") || !main.includes("isTrustedAppFrame")) {
  throw new Error("The desktop Cyber Intelligence IPC boundary is missing.");
}
if (!cyberTools.includes("winget.exe") || !cyberTools.includes("runNmapInventory") || !cyberTools.includes("runWifiAudit") || !cyberTools.includes("runLocalFolderScan") || !cyberTools.includes("runYaraScan") || !cyberTools.includes("runForensicFileAnalysis") || !cyberTools.includes("TOOL_CATALOG") ||
    !cyberTools.includes("Insecure.Nmap") || !cyberTools.includes("ZAP.ZAP")) {
  throw new Error("The approved local security tool catalogue is incomplete.");
}
if (!appHtml.includes("ejWifiSecurityHub") || !appHtml.includes("ejWifiLabGenerate")) {\n  throw new Error("The Wi-Fi audit and wireless lab UI is missing.");\n}\nif (!pkg.build.files.includes("cyber-intel.js")) {
  throw new Error("Cyber Intelligence module is not included in the Windows installer.");
}
if (!agent.includes("\"ejnexus://app\"")) throw new Error("Local Pilot must allow the packaged EJ Nexus origin.");
for (const file of ["index.html", "sw.js", "manifest.webmanifest", "icon-512.png"]) {
  if (!fs.existsSync(path.join(root, file))) throw new Error("Missing packaged app file: " + file);
}
const targets = pkg.build.win.target.map(item => item.target);
if (!targets.includes("nsis") || !targets.includes("portable")) {
  throw new Error("Windows must produce both an installer and a portable executable.");
}
console.log("PASS EJ Nexus Windows desktop packaging and security checks.");
