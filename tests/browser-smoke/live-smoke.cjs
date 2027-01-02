const { chromium } = require("playwright");

const BASE = "https://princejoseph2814.github.io/mars-jarvis/";
const EXPECTED_CACHE = "ej-nexus-shell-v297";

async function waitForDeployment() {
  for (let attempt = 0; attempt < 36; attempt++) {
    try {
      const response = await fetch(new URL("sw.js", BASE), { cache: "no-store" });
      const source = await response.text();
      if (response.ok && source.includes(EXPECTED_CACHE) && source.includes('"./ej-tools.js"')) return;
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error("The expected EJ Nexus deployment did not become available.");
}

(async () => {
  await waitForDeployment();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const runtimeErrors = [];
  page.on("pageerror", error => runtimeErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("mj_welcomed", "1");
    localStorage.setItem("ej_device_class", "phone");
    localStorage.setItem("ej_device_type", "phone");
  });

  try {
    const response = await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 90000 });
    if (!response || !response.ok()) throw new Error("EJ Nexus homepage did not return HTTP success.");
    await page.waitForSelector("#appMenu", { state: "attached", timeout: 30000 });
    if ((await page.title()).trim() !== "EJ Nexus") throw new Error("Unexpected homepage title.");

    // Seed a fresh phone profile so this smoke test checks the main app,
    // not the optional first-run onboarding or sign-in overlays.
    const menu = page.locator("#appMenu");
    if (!(await menu.isVisible())) {
      const toggle = page.locator("#menuToggle");
      if (await toggle.isVisible()) await toggle.click();
    }
    await menu.waitFor({ state: "visible", timeout: 30000 });
    const navigate = async (nav, section) => {
      const menu = page.locator("#appMenu");
      if (!(await menu.isVisible())) await page.locator("#menuToggle").click();
      await page.locator(`#appMenu button[data-s="${nav}"]`).click();
      await page.waitForFunction(sel => {
        const element = document.querySelector(sel);
        return !!element && element.classList.contains("on");
      }, section, { timeout: 10000 });
    };

    const sections = [
      ["cyber", "#cyber"],
      ["study", "#study"],
      ["devices", "#devices"],
      ["settings", "#settings"],
      ["commands", "#commands"]
    ];
    for (const [nav, section] of sections) await navigate(nav, section);

    await navigate("cyber", "#cyber");
    const wifiDetails = page.locator("#ejWifiNativeScan").locator("xpath=ancestor::details");
    if (!(await wifiDetails.getAttribute("open"))) await wifiDetails.locator("summary").click();
    await page.locator("#ejWifiNativeScan").waitFor({ state: "visible", timeout: 10000 });
    await navigate("home", "#home");
    await page.locator("#homeChat").click();
    await page.locator("#nxInput").waitFor({ state: "visible", timeout: 10000 });

    await page.waitForFunction(() => !!navigator.serviceWorker, null, { timeout: 10000 });
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 20000 });
    const cached = await page.evaluate(async cacheName => {
      const cache = await caches.open(cacheName);
      return !!(await cache.match(new URL("ej-tools.js", location.href).href));
    }, EXPECTED_CACHE);
    if (!cached) throw new Error("The on-device tools module is missing from the installed offline app shell.");
    if (runtimeErrors.length) throw new Error("Browser runtime errors: " + runtimeErrors.join(" | "));
    process.stdout.write("PASS EJ Nexus live page, navigation, Wi-Fi UI, chat UI, and offline ej-tools.js cache.\n");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
