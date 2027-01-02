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
  { id: "OWASP.Amass", name: "OWASP Amass", group: "Attack-surface inventory", purpose: "Map public assets and DNS relationships for an explicitly authorised organisation." },
  { id: "VirusTotal.YARA", name: "YARA", group: "Malware research", purpose: "Match selected files against user-supplied YARA detection rules without executing samples." },
  { id: "OliverBetz.ExifTool", name: "ExifTool", group: "Digital forensics", purpose: "Extract file and media metadata for evidence review." },
  { id: "Microsoft.Sysinternals.ProcessExplorer", name: "Sysinternals Process Explorer", group: "Endpoint investigation", purpose: "Inspect running processes and their loaded modules on your own Windows device." },
  { id: "Microsoft.Sysinternals.Autoruns", name: "Sysinternals Autoruns", group: "Endpoint investigation", purpose: "Review programs configured to start automatically on your own Windows device." }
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

let lastWifiAuditAt = 0;

async function runWifiAudit() {
  if (process.platform !== "win32") throw new Error("The native Wi-Fi audit is available in the EJ Nexus Windows desktop app. Android uses its native Wi-Fi scan bridge when packaged.");
  if (Date.now() - lastWifiAuditAt < 20000) throw new Error("Please wait 20 seconds before running another Wi-Fi audit.");
  lastWifiAuditAt = Date.now();
  const directory = await ensureReportDirectory();
  const report = path.join(directory, "wifi-security-audit-" + Date.now() + ".txt");
  const commands = [
    ["netsh.exe", ["wlan", "show", "interfaces"]],
    ["netsh.exe", ["wlan", "show", "networks", "mode=bssid"]]
  ];
  const sections = [];
  for (const [exe, args] of commands) {
    try {
      const { stdout = "", stderr = "" } = await execFileAsync(exe, args, {
        windowsHide: true, timeout: 20000, maxBuffer: 2 * 1024 * 1024, encoding: "utf8"
      });
      sections.push("$ " + exe + " " + args.join(" ") + "\n" + (stdout + "\n" + stderr).trim());
    } catch (error) {
      const details = (String(error.stdout || "") + "\n" + String(error.stderr || "")).trim();
      sections.push("$ " + exe + " " + args.join(" ") + "\n" + (details || error.message || "Command unavailable."));
    }
  }
  const raw = sections.join("\n\n");
  const authMatches = [...raw.matchAll(/(?:Authentication|Authentifizierung|Authenticatie|Autenticazione|Autenticación)\s*:\s*([^\r\n]+)/gi)].map(m => m[1].trim());
  const cipherMatches = [...raw.matchAll(/(?:Cipher|Chiffrement|Verschlüsselung|Cifrado)\s*:\s*([^\r\n]+)/gi)].map(m => m[1].trim());
  const notes = [];
  if (/Open|None|No authentication/i.test(authMatches.join(" "))) notes.push("HIGH: An open network was detected. Use WPA2-AES or WPA3 with a unique passphrase.");
  if (/WEP|WPA-Personal|WPA2-TKIP/i.test(authMatches.join(" ") + " " + cipherMatches.join(" "))) notes.push("HIGH: Legacy or weak wireless security was detected. Prefer WPA3-Personal or WPA2-Personal with AES/CCMP.");
  if (/WPA3/i.test(authMatches.join(" "))) notes.push("POSITIVE: WPA3 is advertised for at least one visible network. Confirm this is your router and that all clients use the intended security mode.");
  if (!authMatches.length) notes.push("REVIEW: Windows did not expose a recognised authentication field. Check the router's admin page manually.");
  notes.push("This is passive local discovery only. No connection, deauthentication, password guessing, packet interception or access attempt was made.");
  notes.push("Nearby SSIDs/BSSIDs and signal levels are radio observations, not proof of ownership or vulnerability.");
  const output = "EJ NEXUS — WI-FI SECURITY AUDIT\nCaptured: " + new Date().toISOString() + "\nDevice: " + require("node:os").hostname() + "\n\n" + notes.join("\n") + "\n\n" + raw;
  await fs.writeFile(report, output, "utf8");
  return { success: true, report, output: output.slice(-24000), networksObserved: (raw.match(/SSID\s+\d+\s*:/gi) || []).length };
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

async function runYaraScan() {
  if (process.platform !== "win32") throw new Error("YARA analysis is available only in the Windows desktop app.");
  const rules = await dialog.showOpenDialog({
    title: "Select a trusted YARA rules file",
    properties: ["openFile"],
    filters: [{ name: "YARA rules", extensions: ["yar", "yara", "txt"] }]
  });
  if (rules.canceled || !rules.filePaths?.[0]) return { canceled: true };
  const target = await dialog.showOpenDialog({
    title: "Select a file or folder to analyse (sample is never executed)",
    properties: ["openFile", "openDirectory", "multiSelections"]
  });
  if (target.canceled || !target.filePaths?.length) return { canceled: true };
  if (target.filePaths.length > 1) throw new Error("Select one file or folder per YARA analysis.");
  const directory = await ensureReportDirectory();
  const report = path.join(directory, "yara-analysis-" + Date.now() + ".txt");
  try {
    const { stdout = "", stderr = "" } = await execFileAsync("yara.exe", ["-r", rules.filePaths[0], target.filePaths[0]], {
      windowsHide: true, timeout: 5 * 60 * 1000, maxBuffer: 4 * 1024 * 1024, encoding: "utf8"
    });
    const output = (stdout + "\n" + stderr).trim() || "No rule matches were reported.";
    await fs.writeFile(report, output, "utf8");
    return { success: true, report, output: output.slice(-20000) };
  } catch (error) {
    const output = (String(error.stdout || "") + "\n" + String(error.stderr || "")).trim();
    if (output) await fs.writeFile(report, output, "utf8");
    if (error.code === 1) {
      const noMatch = output || "No YARA rules matched the selected file or folder.";
      await fs.writeFile(report, noMatch, "utf8");
      return { success: true, report, output: noMatch };
    }
    throw new Error(output.slice(-12000) || error.message || "YARA analysis failed. Check the selected rules and install YARA.");
  }
}

async function runForensicFileAnalysis() {
  if (process.platform !== "win32") throw new Error("File evidence analysis is available only in the Windows desktop app.");
  const picked = await dialog.showOpenDialog({
    title: "Select one evidence file for local analysis",
    properties: ["openFile"]
  });
  if (picked.canceled || !picked.filePaths?.[0]) return { canceled: true };
  const file = picked.filePaths[0];
  const directory = await ensureReportDirectory();
  const report = path.join(directory, "file-evidence-" + Date.now() + ".json");
  const hash = require("node:crypto").createHash("sha256");
  const stream = require("node:fs").createReadStream(file);
  await new Promise((resolve, reject) => {
    stream.on("data", chunk => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  const evidence = { fileName: path.basename(file), sizeBytes: (await fs.stat(file)).size, sha256: hash.digest("hex"), metadata: null, metadataNote: "Install ExifTool to extract additional metadata." };
  try {
    const { stdout = "" } = await execFileAsync("exiftool.exe", ["-json", "-G", "-s", file], {
      windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024, encoding: "utf8"
    });
    evidence.metadata = JSON.parse(stdout);
    evidence.metadataNote = null;
  } catch (error) {
    if (error.code !== "ENOENT") evidence.metadataNote = String(error.stderr || error.message || "ExifTool metadata extraction failed.").slice(0, 2000);
  }
  await fs.writeFile(report, JSON.stringify(evidence, null, 2), "utf8");
  return { success: true, report, output: JSON.stringify(evidence, null, 2).slice(-20000) };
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

module.exports = { listCyberTools, installCyberTool, runNmapInventory, runWifiAudit, runLocalFolderScan, runYaraScan, runForensicFileAnalysis, TOOL_CATALOG };
