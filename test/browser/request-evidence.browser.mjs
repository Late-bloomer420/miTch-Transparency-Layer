// Real-browser check for request evidence, activity log and mode persistence.
// Not part of `npm test`. Needs Playwright with its bundled Chromium:
//   npm i -D playwright && npx playwright install --no-shell chromium
//   node test/browser/server.mjs &   # serves the synthetic page on 127.0.0.1:8080
//   node test/browser/request-evidence.browser.mjs . ./browser-out
// Hosts are mapped to 127.0.0.1; run without an HTTP proxy in the environment.
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const ext = path.resolve(process.argv[2] || ".");
const outDir = path.resolve(process.argv[3] || "browser-out");
fs.mkdirSync(outDir, { recursive: true });
const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "mitch-pw-")), {
  channel: "chromium", headless: true,
  args: ["--no-proxy-server", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`,
    "--host-resolver-rules=MAP www.facebook.com 127.0.0.1, MAP shop.test 127.0.0.1, MAP cdn.vendor.test 127.0.0.1, MAP new.tracker.test 127.0.0.1"]
});
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent("serviceworker");
const extId = sw.url().split("/")[2];
const out = {};
out.browser = ctx.browser()?.version?.() ?? "persistent";
const ui = await ctx.newPage(); const errs = []; ui.on("pageerror", e => errs.push(String(e))); ui.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await ui.goto(`chrome-extension://${extId}/popup.html`);
out.enable = await ui.evaluate(() => chrome.runtime.sendMessage({ type: "MITCH_ACTIVITY_LOG_SET_ENABLED", enabled: true }));
const page = await ctx.newPage();
await page.goto("http://shop.test:8080/index.html?order=777");
await page.waitForTimeout(2500);
const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: "http://shop.test:8080/*" }))[0].id);
out.load1 = await ui.evaluate((t) => chrome.runtime.sendMessage({ type: "MITCH_GET_TAB_REQUESTS", tabId: t }), tabId);
await page.reload(); await page.waitForTimeout(2500);
out.load2 = await ui.evaluate((t) => chrome.runtime.sendMessage({ type: "MITCH_GET_TAB_REQUESTS", tabId: t }), tabId);
out.site = await ui.evaluate((t) => chrome.runtime.sendMessage({ type: "MITCH_ACTIVITY_LOG_GET_SITE", tabId: t }), tabId);
out.storageDump = JSON.stringify(await sw.evaluate(() => chrome.storage.local.get(null)));
// render the popup sections with this tab's data (popup's own active-tab scan cannot target another tab here)
await ui.evaluate(async ({ t, data }) => { currentTabId = t; latestRequestData = data; document.getElementById("requestDetailBox").open = true; renderRequestEndpoints(); await renderActivityLog(); }, { t: tabId, data: out.load2 });
await ui.waitForTimeout(400);
await ui.setViewportSize({ width: 460, height: 900 });
await (await ui.$("#requestDetailBox")).screenshot({ path: outDir + "/endpoints.png" });
await (await ui.$("section[aria-labelledby=activity-title]")).screenshot({ path: outDir + "/activity.png" });
// German
await ui.evaluate(async () => { currentLocale = "de"; applyStaticTranslations("de"); renderRequestEndpoints(); await renderActivityLog(); });
await ui.waitForTimeout(300);
await (await ui.$("#requestDetailBox")).screenshot({ path: outDir + "/endpoints-de.png" });
await (await ui.$("section[aria-labelledby=activity-title]")).screenshot({ path: outDir + "/activity-de.png" });
await ui.evaluate(async () => { await renderStoredData(); document.querySelector("section[aria-labelledby=stored-title] details").open = true; });
await ui.waitForTimeout(300);
await (await ui.$("section[aria-labelledby=stored-title]")).screenshot({ path: outDir + "/stored-de.png" });
out.storedRows = await ui.evaluate(() => Array.from(document.querySelectorAll("#storedList li")).map((li) => li.textContent));
// mode persistence
out.setOnDemand = await ui.evaluate(() => chrome.runtime.sendMessage({ type: "MITCH_SET_COLLECTION_MODE", collectionMode: "on-demand" }));
out.modeStored = await sw.evaluate(() => chrome.storage.local.get("mitch_collection_mode"));
await page.reload(); await page.waitForTimeout(2000);
out.onDemandTab = await ui.evaluate((t) => chrome.runtime.sendMessage({ type: "MITCH_GET_TAB_REQUESTS", tabId: t }), tabId);
// disable log -> everything deleted
out.disable = await ui.evaluate(() => chrome.runtime.sendMessage({ type: "MITCH_ACTIVITY_LOG_SET_ENABLED", enabled: false }));
out.storageAfterDisable = await sw.evaluate(() => chrome.storage.local.get(null));
out.reenable = await ui.evaluate(() => chrome.runtime.sendMessage({ type: "MITCH_ACTIVITY_LOG_SET_ENABLED", enabled: true, retentionDays: 1 }));
out.clearAll = await ui.evaluate(() => chrome.runtime.sendMessage({ type: "MITCH_STORAGE_CLEAR_ALL" }));
out.storageAfterClearAll = await sw.evaluate(() => chrome.storage.local.get(null));
out.consoleErrors = errs;
await ctx.close();
const leaks = ["secretvalue", "12345", "48213377", "777", "topsecret", "jane", "PageView", "second", "999"].filter((v) => out.storageDump.includes(v));
const checks = {
  endpointsSecondLoad: out.load2.endpoints.length === 4,
  metaPixelKnown: out.load2.endpoints.some((e) => e.known && e.known.id === "meta-pixel-event"),
  pathMasked: out.load2.endpoints.some((e) => e.path === "/users/:num/collect"),
  twoSeparateLoads: out.site.loads.length === 2,
  newEndpointDetected: out.site.comparison.newEndpoints.some((e) => e.host === "new.tracker.test"),
  noValuesStored: leaks.length === 0,
  modePersisted: out.modeStored.mitch_collection_mode === "on-demand",
  nothingRecordedOnDemand: out.onDemandTab.endpoints.length === 0,
  logDeletedOnDisable: !("mitch_activity_log_v1" in out.storageAfterDisable),
  retentionDefaultSevenDays: out.site.status && out.site.status.retentionDays === 7 && out.site.status.count === 2,
  storedSectionListsLog: out.storedRows.some((t) => t.includes("2 Aufrufe")) && !out.storedRows.some((t) => t.includes("⚠")),
  clearAllKeepsOnlyMode: JSON.stringify(Object.keys(out.storageAfterClearAll)) === JSON.stringify(["mitch_collection_mode"]),
  noPopupErrors: out.consoleErrors.length === 0
};
fs.writeFileSync(path.join(outDir, "result.json"), JSON.stringify({ checks, leaks, ...out }, null, 1));
console.log(JSON.stringify(checks, null, 1));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
