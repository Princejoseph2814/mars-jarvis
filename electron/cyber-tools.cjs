const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs/promises");
const path = require("node:path");
const net = require("node:net");
const { app, dialog } = require("electron");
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

let lastNmapRunAt = 0;

function validateSingleTarget(raw) {
  const target = String(raw || "").trim().toLowerCase();
  if (!target || target.length > 253 || /[\s\/:@*?#]/.test(target) || target.includes("\\")) {
    throw new Error("Enter one exact hostname or IP address. Ranges, URLs and wildcard targets are not accepted.");
  }
  if (net.isIP(target)) return target;
  const validDomain = target.split(".").length >= 2 &&
    target.split(".").every(label => label.length > 0 && label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label));
  if (!validDomain && target !== "localhost") throw new Error("The target must be one valid hostname or IP address.");
  return target;
}

async function ensureReportDirectory() {
  const directory = path.join(app.getPath("userData"), "CyberReports");
  await fs.mkdir(directory, { recursive: true });
  return directory;
}

async function runNmapInventory(target, authorised) {
  if (process.platform !== "win32") throw new Error("Local security scans are available only in the Windows desktop app.");
  if (authorised !== true) throw new Error("Confirm that you own this exact target or have written permission before scanning.");
  const host = validateSingleTarget(target);
  if (Date.now() - lastNmapRunAt < 60000) throw new Error("Please wait one minute between network inventory scans.");
  lastNmapRunAt = Date.now();
  const directory = await ensureReportDirectory();
  const report = path.join(directory, "nmap-inventory-" + Date.now() + ".txt");
  const args = [
    "-sV", "--top-ports", "100", "-T2", "--max-retries", "1",
    "--host-timeout", "180s", "-oN", report, host
  ];
  try {
    const { stdout = "", stderr = "" } = await execFileAsync("nmap.exe", args, {
      windowsHide: true, timeout: 210000, maxBuffer: 2 * 1024 * 1024, encoding: "utf8"
    });
    return { success: true, report, output: (stdout + "\n" + stderr).trim().slice(-16000) || "Scan completed. Open the saved report for details." };
  } catch (error) {
    const output = (String(error.stdout || "") + "\n" + String(error.stderr || "")).trim().slice(-16000);
    throw new Error(output || error.message || "Nmap inventory scan failed. Confirm Nmap is installed and restart EJ Nexus.");
  }
}

async function runLocalFolderScan(toolId) {
  if (process.platform !== "win32") throw new Error("Local file scans are available only in the Windows desktop app.");
  if (!["trivy", "gitleaks"].includes(toolId)) throw new Error("That local scan is not in the approved tool list.");
  const picked = await dialog.showOpenDialog({
    title: toolId === "trivy" ? "Choose a folder for local Trivy scanning" : "Choose a repository for Gitleaks scanning",
    properties: ["openDirectory"]
  });
  if (picked.canceled || !picked.filePaths?.[0]) return { canceled: true };
  const folder = picked.filePaths[0];
  const directory = await ensureReportDirectory();
  const report = path.join(directory, toolId + "-" + Date.now() + (toolId === "gitleaks" ? ".json" : ".txt"));
  let executable, args;
  if (toolId === "trivy") {
    executable = "trivy.exe";
    args = ["fs", "--scanners", "vuln,misconfig,secret", "--format", "table", "--no-progress", folder];
  } else {
    executable = "gitleaks.exe";
    args = ["dir", "--redact", "--no-banner", "--report-format", "json", "--report-path", report, "--exit-code", "0", folder];
  }
  try {
    const { stdout = "", stderr = "" } = await execFileAsync(executable, args, {
      windowsHide: true, timeout: 10 * 60 * 1000, maxBuffer: 5 * 1024 * 1024, encoding: "utf8"
    });
    if (toolId === "trivy") await fs.writeFile(report, (stdout + "\n" + stderr).trim(), "utf8");
    return { success: true, tool: toolId, report, output: (stdout + "\n" + stderr).trim().slice(-20000) || "Scan completed. Open the saved report for details." };
  } catch (error) {
    const output = (String(error.stdout || "") + "\n" + String(error.stderr || "")).trim().slice(-20000);
    throw new Error(output || error.message || (toolId + " scan failed. Confirm the tool is installed and restart EJ Nexus."));
  }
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

module.exports = { listCyberTools, installCyberTool, runNmapInventory, runLocalFolderScan, TOOL_CATALOG };
