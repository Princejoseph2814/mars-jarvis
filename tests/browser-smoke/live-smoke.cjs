const { chromium, firefox, webkit } = require("playwright");

const BASE = "http://127.0.0.1:4173/";
const EXPECTED_CACHE = "ej-nexus-shell-v318";

(async () => {
  const browserName = String(process.env.EJ_BROWSER || "chromium").toLowerCase();
  const engines = { chromium, firefox, webkit };
  const engine = engines[browserName];
  if (!engine) throw new Error(`Unsupported EJ_BROWSER: ${browserName}`);
  const browser = await engine.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const runtimeErrors = [];
  page.on("pageerror", error => runtimeErrors.push(error.message));
  try {
    const response = await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 90000 });
    if (!response || !response.ok()) throw new Error("EJ Nexus homepage did not return HTTP success.");
    await page.waitForSelector("#appMenu", { state: "attached", timeout: 30000 });
    if ((await page.title()).trim() !== "EJ Nexus") throw new Error("Unexpected homepage title.");
    const memoryRanking = await page.evaluate(() => {
      const rank = window.ejRankAgentMemoriesForQuery;
      if (typeof rank !== "function") return { available: false };
      const rows = [
        { memory_type: "preference", importance: 5, updated_at: new Date().toISOString(), content: "User wants offline Pilot to work on capable devices without internet." },
        { memory_type: "preference", importance: 5, updated_at: new Date().toISOString(), content: "User prefers a blue interface theme." }
      ];
      return { available: true, top: rank("offline Pilot without internet", rows, 1)[0]?.content || "" };
    });
    if (!memoryRanking.available || !memoryRanking.top.includes("offline Pilot")) {
      throw new Error("Long-term memory relevance ranking did not prioritise the matching memory.");
    }

    // Seed a fresh phone profile, then reload so the app boots without its
    // first-run welcome overlay. This keeps the smoke test focused on the app.
    await page.evaluate(() => {
      localStorage.setItem("mj_welcomed", "1");
      localStorage.setItem("ej_device_class", "phone");
      localStorage.setItem("ej_device_type", "phone");
      localStorage.setItem("ej_nexus_section_guides_seen_v1", JSON.stringify(["home", "cyber", "study", "devices", "settings", "commands"]));
      document.body.classList.remove("welcome-open");
      const welcome = document.getElementById("welcome");
      if (welcome) welcome.style.display = "none";
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const intro = document.getElementById("ejIntro");
      return !intro || (getComputedStyle(intro).visibility === "hidden" && getComputedStyle(intro).pointerEvents === "none");
    }, null, { timeout: 12000 });
    const loginSkip = page.locator("#loginSkip");
    if (await loginSkip.isVisible().catch(() => false)) await loginSkip.click();
    const navDebug = await page.evaluate(() => {
      const toggle = document.getElementById("menuToggle");
      const menu = document.getElementById("appMenu");
      const style = element => element ? {
        display: getComputedStyle(element).display,
        visibility: getComputedStyle(element).visibility,
        opacity: getComputedStyle(element).opacity,
        rect: element.getBoundingClientRect().toJSON()
      } : null;
      return {
        bodyClass: document.body.className,
        welcomed: localStorage.getItem("mj_welcomed"),
        deviceType: localStorage.getItem("ej_device_type"),
        welcomeOpen: document.body.classList.contains("welcome-open"),
        toggle: style(toggle),
        menu: style(menu)
      };
    });
    console.log("NAV_DEBUG", JSON.stringify(navDebug));
    const menu = page.locator("#appMenu");
    const openMenu = async () => {
      if (await menu.evaluate(element => element.classList.contains("menu-open"))) return;
      const isOrb = await page.locator("body").evaluate(element => element.classList.contains("nx-on"));
      if (isOrb) {
        await page.locator("#nxMenu").click();
        await page.waitForTimeout(150);
        console.log("NX_CLICK_DEBUG", JSON.stringify(await page.evaluate(() => {
          const info = id => {
            const element = document.getElementById(id);
            if (!element) return null;
            const style = getComputedStyle(element);
            return { display: style.display, visibility: style.visibility, pointerEvents: style.pointerEvents, rect: element.getBoundingClientRect().toJSON(), ariaExpanded: element.getAttribute("aria-expanded"), onclick: typeof element.onclick };
          };
          return {
            bodyClass: document.body.className,
            nxMenuClicked: document.body.dataset.nxMenuClicked || null,
            menuClass: document.getElementById("appMenu")?.className,
            shadeClass: document.getElementById("menuShade")?.className,
            nxMenu: info("nxMenu"),
            menuToggle: info("menuToggle")
          };
        })));
      } else {
        const toggleState = await page.evaluate(() => {
          const element = document.getElementById("menuToggle");
          if (!element) return null;
          const style = getComputedStyle(element);
          return { display: style.display, visibility: style.visibility, pointerEvents: style.pointerEvents, rect: element.getBoundingClientRect().toJSON() };
        });
        if (toggleState && toggleState.display !== "none" && toggleState.visibility !== "hidden") {
          await page.evaluate(() => document.getElementById("menuToggle")?.click());
        } else {
          const chatMenu = page.locator("#chatMenuTrigger");
          if (await chatMenu.isVisible()) await chatMenu.click();
        }
      }
      await page.waitForFunction(() => document.getElementById("appMenu")?.classList.contains("menu-open"), null, { timeout: 10000 });
      console.log("MENU_OPEN_DEBUG", JSON.stringify(await page.evaluate(() => ({
        bodyClass: document.body.className,
        menuClass: document.getElementById("appMenu")?.className,
        menuStyle: {
          display: getComputedStyle(document.getElementById("appMenu")).display,
          visibility: getComputedStyle(document.getElementById("appMenu")).visibility,
          pointerEvents: getComputedStyle(document.getElementById("appMenu")).pointerEvents
        },
        cyberStyle: {
          display: getComputedStyle(document.querySelector('#appMenu button[data-s="cyber"]')).display,
          visibility: getComputedStyle(document.querySelector('#appMenu button[data-s="cyber"]')).visibility
        }
      }))));
    };
    await openMenu();
    const navigate = async (nav, section) => {
      await openMenu();
      const navButton = page.locator(`#appMenu button[data-s="${nav}"]`);
      if (!(await navButton.isVisible())) {
        const moreState = await page.evaluate(() => ({
          toggleExists: !!document.getElementById("ejMenuMoreToggle"),
          groupHidden: !!document.getElementById("ejMenuMoreGroup")?.hidden,
          toggleText: document.getElementById("ejMenuMoreToggle")?.textContent || null
        }));
        console.log("MORE_DEBUG", JSON.stringify(moreState));
        if (moreState.groupHidden) {
          await page.evaluate(() => document.getElementById("ejMenuMoreToggle")?.click());
        }
      }
      await navButton.waitFor({ state: "visible", timeout: 10000 });
      await navButton.click();
      await page.waitForFunction(sel => {
        const element = document.querySelector(sel);
        return !!element && element.classList.contains("on");
      }, section, { timeout: 10000 });
      const sectionTour = page.locator("#ejSectionTour");
      if (await sectionTour.isVisible().catch(() => false)) {
        await page.locator("#ejstSkip").click();
      }
    };

    const sections = [
      ["cyber", "#cyber"],
      ["study", "#study"],
      ["devices", "#devices"],
      ["settings", "#settings"],
      ["commands", "#commands"]
    ];
    for (const [nav, section] of sections) await navigate(nav, section);

    const voiceSafetyCheck = await page.evaluate(() => {
      const wakeOption = document.querySelector('#sMode option[value="wake"]');
      const enroll = document.getElementById("ejVoiceEnroll");
      const verify = document.getElementById("ejVoiceVerify");
      const profileHelper = typeof window.ejVoiceIdentityProfileId === "function";
      const nativeTtsHelper = typeof window.ejNativeSpeak === "function";
      if (typeof window.startWake === "function") window.startWake();
      return {
        wakeOptionDisabled: !!wakeOption?.disabled,
        nativeTtsHelper,
        browserEnrollmentDisabled: !!enroll?.disabled,
        browserVerificationDisabled: !!verify?.disabled,
        profileHelper,
        wakeStatus: document.getElementById("vTxt")?.textContent || ""
      };
    });
    if (!voiceSafetyCheck.wakeOptionDisabled || !voiceSafetyCheck.browserEnrollmentDisabled ||
        !voiceSafetyCheck.browserVerificationDisabled || !voiceSafetyCheck.profileHelper ||
        !voiceSafetyCheck.nativeTtsHelper || !/Tap to talk/.test(voiceSafetyCheck.wakeStatus)) {
      throw new Error("Unverified browser hands-free voice activation was not safely blocked: " + JSON.stringify(voiceSafetyCheck));
    }

    const cameraWireCheck = await page.evaluate(async () => {
      const originalRequest = window.ejAIRequest;
      let captured = null;
      try {
        window.ejAIRequest = async (body, action, model) => {
          captured = { body, action, model };
          return new Response(JSON.stringify({
            candidates: [{ content: { parts: [{ text: "A test image description." }] } }]
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        };
        const canvas = document.createElement("canvas");
        canvas.width = 8;
        canvas.height = 8;
        const context = canvas.getContext("2d");
        context.fillStyle = "#224466";
        context.fillRect(0, 0, 8, 8);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        const file = new File([blob], "camera-smoke.png", { type: "image/png" });
        const result = await window.ejAnalyzeImageWithSharedChatAI(file, "Describe this test image.", false);
        const imagePart = captured?.body?.contents?.[0]?.parts?.find(part => part.inlineData);
        return {
          answer: result.answer,
          action: captured?.action,
          hasImage: !!imagePart,
          mimeType: imagePart?.inlineData?.mimeType,
          rawBase64: typeof imagePart?.inlineData?.data === "string" &&
            !imagePart.inlineData.data.startsWith("data:") &&
            /^[A-Za-z0-9+/]+=*$/.test(imagePart.inlineData.data)
        };
      } finally {
        window.ejAIRequest = originalRequest;
      }
    });
    if (cameraWireCheck.action !== "generate" || !cameraWireCheck.hasImage ||
        cameraWireCheck.mimeType !== "image/jpeg" || !cameraWireCheck.rawBase64 ||
        cameraWireCheck.answer !== "A test image description.") {
      throw new Error("Camera image-to-AI payload failed its browser integration check: " + JSON.stringify(cameraWireCheck));
    }

    await navigate("cyber", "#cyber");
    const wifiDetails = page.locator("#ejWifiNativeScan").locator("xpath=ancestor::details");
    if (!(await wifiDetails.getAttribute("open"))) await wifiDetails.locator("summary").click();
    await page.locator("#ejWifiNativeScan").waitFor({ state: "visible", timeout: 10000 });
    await navigate("home", "#home");
    await page.locator("#homeChat").click();
    await page.locator("#homeChatInput").waitFor({ state: "visible", timeout: 10000 });

    // Offline Pilot chat commands must route to local native actions, while
    // purchase/payment requests must be rejected before any local action fires.
    const offlinePilotCheck = await page.evaluate(async () => {
      let calls = 0;
      window.EJNative = { postMessage(raw) {
        calls++;
        const request = JSON.parse(raw);
        const type = request.action === "pilotInspect" ? "inspection" : "status";
        setTimeout(() => window.dispatchEvent(new CustomEvent("ej-native-pilot", {
          detail: { type, data: { controls: [{ label: "Safe test control", clickable: true }], enabled: true, active: true } }
        })), 0);
      }};
      const blocked = await window.ejOfflineTryLocalAction("buy now");
      const purchaseCalls = calls;
      const inspected = await window.ejOfflineTryLocalAction("inspect screen");
      delete window.EJNative;
      return { blocked: blocked?.handled === true && /can't make purchases/i.test(blocked.answer), purchaseCalls, inspected: inspected?.handled === true && /Safe test control/.test(inspected.answer) };
    });
    if (!offlinePilotCheck.blocked || offlinePilotCheck.purchaseCalls !== 0 || !offlinePilotCheck.inspected) {
      throw new Error("Offline Pilot local command or purchase safety check failed: " + JSON.stringify(offlinePilotCheck));
    }

    await page.waitForFunction(() => !!navigator.serviceWorker, null, { timeout: 10000 });
    // Start from a clean browser profile for this assertion. Otherwise a
    // previously activated worker can control the page while update() merely
    // schedules a replacement, making an empty cache created by the test look
    // like an installed app shell (especially in WebKit).
    await page.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(registration => registration.unregister()));
      await Promise.all((await caches.keys()).map(cacheName => caches.delete(cacheName)));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 25000 });
    await page.waitForFunction(async cacheName => {
      if (!(await caches.keys()).includes(cacheName)) return false;
      const cache = await caches.open(cacheName);
      return !!(await cache.match(new URL("ej-tools.js", location.href).href));
    }, EXPECTED_CACHE, { timeout: 25000 });
    const cacheDiagnostic = await page.evaluate(async cacheName => {
      const cache = await caches.open(cacheName);
      const absoluteUrl = new URL("ej-tools.js", location.href).href;
      const absoluteMatch = await cache.match(absoluteUrl);
      const relativeMatch = await cache.match("./ej-tools.js");
      const keys = (await cache.keys()).map(request => request.url);
      const liveResponse = await fetch(absoluteUrl).catch(() => null);
      const registration = await navigator.serviceWorker.getRegistration();
      const workerInfo = worker => worker ? { scriptURL: worker.scriptURL, state: worker.state } : null;
      return {
        absoluteUrl,
        absoluteMatch: !!absoluteMatch,
        relativeMatch: !!relativeMatch,
        keys,
        cacheNames: await caches.keys(),
        controller: workerInfo(navigator.serviceWorker.controller),
        registration: registration ? {
          scope: registration.scope,
          active: workerInfo(registration.active),
          waiting: workerInfo(registration.waiting),
          installing: workerInfo(registration.installing)
        } : null,
        liveStatus: liveResponse?.status ?? null,
        liveType: liveResponse?.headers.get("content-type") ?? null
      };
    }, EXPECTED_CACHE);
    if (!cacheDiagnostic.absoluteMatch && !cacheDiagnostic.relativeMatch) {
      throw new Error("The on-device tools module is missing from the installed offline app shell: " + JSON.stringify(cacheDiagnostic));
    }
    if (runtimeErrors.length) throw new Error("Browser runtime errors: " + runtimeErrors.join(" | "));
    process.stdout.write("PASS EJ Nexus live page, navigation, Wi-Fi UI, chat UI, and offline ej-tools.js cache.\n");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
