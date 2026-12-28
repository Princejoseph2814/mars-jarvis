const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execFileAsync = promisify(execFile);

const TOOL_CATALOG = Object.freeze([
  { id: "Insecure.Nmap", name: "Nmap", group: "Network discovery", purpose: "Inventory authorised hosts and identify exposed services." },
  { id: "WiresharkFoundation.Wireshark", name: "Wireshark", group: "Network analysis", purpose: "Inspect packet captures and troubleshoot network traffic. Capture drivers may request elevation." },
  { id: "ZAP.ZAP", name: "OWASP ZAP", group: "Web application security", purpose: "Review web application security with passive scanning and baseline checks." },
  { id: "AquaSecurity.Trivy", name: "Trivy", group: "Software and cloud security", purpose: "Scan local filesystems, dependencies, containers and configuration." },
  { id: "Gitleaks.Gitleaks", name: "Gitleaks", group: "Secrets detection", purpose: "Find accidentally committed credentials in local repositories." },
  { id: "osquery.osquery", name: "osquery", group: "Endpoint investigation", purpose: "Query local Windows endpoint state using read-only SQL tables." },
  { id: "OWASP.Amass", name: "OWASP Amass", group: "Attack-surface inventory", purpose: "Map public assets and DNS relationships for an explicitly authorised organisation." }
]);

async function runWinget(args, timeout = 30000) {
  return execFileAsync("winget.exe", args, {
    windowsHide: true,
    timeout,
    maxBuffer: 2 * 1024 * 1024,
    encoding: "utf8"
  });
}

async function listCyberTools() {
  if (process.platform !== "win32") throw new Error("The bundled Cyber Intelligence tool manager is available only in the EJ Nexus Windows desktop app.");
  try {
    await runWinget(["--version"]);
  } catch (_) {
    throw new Error("Windows Package Manager (winget) is not available. Update or install App Installer from Microsoft, then restart EJ Nexus.");
  }
  const results = await Promise.all(TOOL_CATALOG.map(async tool => {
    try {
      const { stdout = "" } = await runWinget(["list", "--id", tool.id, "--exact", "--disable-interactivity"]);
      return { ...tool, installed: stdout.toLowerCase().includes(tool.id.toLowerCase()) };
    } catch (error) {
      const output = String(error.stdout || "") + String(error.stderr || "");
      return { ...tool, installed: output.toLowerCase().includes(tool.id.toLowerCase()) };
    }
  }));
  return results;
}

async function installCyberTool(id) {
  if (process.platform !== "win32") throw new Error("Tool installation is supported only on Windows desktop.");
  const tool = TOOL_CATALOG.find(item => item.id === id);
  if (!tool) throw new Error("That tool is not in the approved EJ Nexus tool catalogue.");
  try {
    const { stdout = "", stderr = "" } = await runWinget([
      "install", "--id", tool.id, "--exact",
      "--accept-source-agreements", "--accept-package-agreements"
    ], 20 * 60 * 1000);
    return { success: true, name: tool.name, output: (stdout + "\n" + stderr).trim().slice(-12000) };
  } catch (error) {
    const output = (String(error.stdout || "") + "\n" + String(error.stderr || "")).trim().slice(-12000);
    throw new Error(output || error.message || ("Installation failed for " + tool.name));
  }
}

module.exports = { listCyberTools, installCyberTool, TOOL_CATALOG };
