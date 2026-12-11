if (typeof importScripts === "function") {
  try {
    importScripts("domain-boundary.js", "request-evidence.js");
  } catch {
    // Fallback below if running in test environment
  }
}

const domainBoundary =
  (typeof globalThis !== "undefined" && globalThis.MitchDomainBoundary) ||
  (typeof require === "function" ? require("./domain-boundary.js") : null);

const requestEvidence =
  (typeof globalThis !== "undefined" && globalThis.MitchRequestEvidence) ||
  (typeof require === "function" ? require("./request-evidence.js") : null);

const tabRequests = new Map();
const MAX_DOMAINS_PER_TAB = 80;
const MODE_STORAGE_KEY = "mitch_collection_mode";
const PERSIST_DEBOUNCE_MS = 1000;

const storageArea =
  typeof chrome !== "undefined" && chrome.storage && chrome.storage.local ? chrome.storage.local : null;
const activityLog = storageArea && requestEvidence ? requestEvidence.createActivityLog(storageArea) : null;
let activityLogEnabled = false;
const persistTimers = new Map();
// "continuous" | "on-demand". Until the stored choice is loaded, nothing is
// recorded, so a service-worker restart can never fall back to continuous
// against the user's choice.
let collectionMode = storageArea ? "loading" : "continuous";

if (storageArea) {
  storageArea
    .get([MODE_STORAGE_KEY, requestEvidence ? requestEvidence.LOG_ENABLED_KEY : "_"])
    .then((got) => {
      if (collectionMode === "loading") {
        collectionMode = got[MODE_STORAGE_KEY] === "on-demand" ? "on-demand" : "continuous";
      }
      activityLogEnabled = requestEvidence ? got[requestEvidence.LOG_ENABLED_KEY] === true : false;
      // Expired page loads are deleted at every service-worker start.
      if (activityLogEnabled && activityLog) activityLog.purgeExpired().catch(() => {});
    })
    .catch(() => {
      if (collectionMode === "loading") collectionMode = "on-demand";
    });
}

if (typeof chrome !== "undefined" && chrome.webRequest && chrome.tabs && chrome.runtime) {
  chrome.webRequest.onCompleted.addListener(
    (details) => recordRequest(details),
    { urls: ["http://*/*", "https://*/*"] }
  );

  chrome.webRequest.onErrorOccurred.addListener(
    (details) => recordRequest(details),
    { urls: ["http://*/*", "https://*/*"] }
  );

  chrome.tabs.onRemoved.addListener((tabId) => {
    finalizeTabLoad(tabId);
    tabRequests.delete(tabId);
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === "loading") {
      finalizeTabLoad(tabId);
      tabRequests.delete(tabId);
      clearTabBadge(tabId);
      const url = changeInfo.url || (tab && tab.url);
      if (url && collectionMode === "continuous") {
        getEntry(tabId, { pageUrl: url });
      }
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "MITCH_GET_COLLECTION_MODE") {
      sendResponse({ collectionMode: collectionMode === "loading" ? "on-demand" : collectionMode });
      return true;
    }

    if (message.type === "MITCH_SET_COLLECTION_MODE") {
      collectionMode = message.collectionMode === "on-demand" ? "on-demand" : "continuous";
      if (storageArea) {
        storageArea.set({ [MODE_STORAGE_KEY]: collectionMode }).catch(() => {});
      }
      if (collectionMode === "on-demand") {
        for (const tabId of tabRequests.keys()) {
          finalizeTabLoad(tabId);
          clearTabBadge(tabId);
        }
        tabRequests.clear();
      }
      broadcastModeToTabs(collectionMode);
      sendResponse({ ok: true, collectionMode });
      return true;
    }

    if (message.type === "MITCH_ACTIVITY_LOG_STATUS") {
      respondAsync(sendResponse, async () =>
        activityLog ? { available: true, ...(await activityLog.status()) } : { available: false, enabled: false }
      );
      return true;
    }

    if (message.type === "MITCH_ACTIVITY_LOG_SET_RETENTION") {
      respondAsync(sendResponse, async () =>
        activityLog ? { available: true, ...(await activityLog.setRetentionDays(message.retentionDays)) } : { available: false }
      );
      return true;
    }

    if (message.type === "MITCH_STORAGE_DUMP") {
      respondAsync(sendResponse, async () => ({
        available: Boolean(storageArea),
        stored: storageArea ? await storageArea.get(null) : {}
      }));
      return true;
    }

    if (message.type === "MITCH_STORAGE_CLEAR_ALL") {
      respondAsync(sendResponse, async () => {
        if (!storageArea) return { cleared: false };
        for (const timer of persistTimers.values()) clearTimeout(timer);
        persistTimers.clear();
        activityLogEnabled = false;
        await storageArea.clear();
        // The mode is a setting, not collected data; it is written back so a
        // restart keeps honouring the user's choice.
        if (collectionMode === "continuous" || collectionMode === "on-demand") {
          await storageArea.set({ [MODE_STORAGE_KEY]: collectionMode });
        }
        return { cleared: true, keptKeys: [MODE_STORAGE_KEY] };
      });
      return true;
    }

    if (message.type === "MITCH_ACTIVITY_LOG_SET_ENABLED") {
      respondAsync(sendResponse, async () => {
        if (!activityLog) return { available: false, enabled: false };
        activityLogEnabled = await activityLog.setEnabled(Boolean(message.enabled), message.retentionDays);
        if (activityLogEnabled) {
          for (const tabId of tabRequests.keys()) schedulePersist(tabId, 0);
        }
        return { available: true, enabled: activityLogEnabled };
      });
      return true;
    }

    if (message.type === "MITCH_ACTIVITY_LOG_GET_SITE") {
      respondAsync(sendResponse, async () => {
        if (!activityLog) return { available: false, enabled: false, loads: [] };
        const tabEntry = Number.isInteger(message.tabId) ? tabRequests.get(message.tabId) : null;
        if (tabEntry && tabEntry.load) await persistTabLoad(message.tabId);
        const siteKey = message.siteKey || (tabEntry && tabEntry.load ? tabEntry.load.siteKey : null);
        const enabled = await activityLog.isEnabled();
        const loads = siteKey ? await activityLog.getLoads({ siteKey, limit: 20 }) : [];
        const comparison = loads.length > 1 ? requestEvidence.compareLoads(loads[1], loads[0]) : null;
        const status = await activityLog.status();
        return { available: true, enabled, siteKey, loads, comparison, status };
      });
      return true;
    }

    if (message.type === "MITCH_ACTIVITY_LOG_CLEAR") {
      respondAsync(sendResponse, async () => (activityLog ? activityLog.clear() : { cleared: false }));
      return true;
    }

    if (message.type === "MITCH_ACTIVITY_LOG_EXPORT") {
      respondAsync(sendResponse, async () => ({ json: activityLog ? await activityLog.exportJson() : null }));
      return true;
    }

    if (message.type === "MITCH_GET_TAB_REQUESTS") {
      const entry = tabRequests.get(message.tabId);
      if (!entry) {
        sendResponse({
          available: true,
          collectionMode,
          hasContentPush: false,
          thirdPartyRequestCount: 0,
          thirdPartyDomains: [],
          domainCounts: {},
          unattributedRequestCount: 0,
          observationWindowMs: 0,
          endpoints: [],
          droppedRequestCount: 0,
          loadStartedAt: null
        });
        return true;
      }
      sendResponse({
        available: true,
        collectionMode,
        hasContentPush: Boolean(entry.hasContentPush),
        thirdPartyRequestCount: entry.thirdPartyCount,
        thirdPartyDomains: Array.from(entry.domainCounts.keys()).sort(),
        domainCounts: Object.fromEntries(entry.domainCounts),
        unattributedRequestCount: entry.unattributedCount,
        observationWindowMs: Math.max(0, Date.now() - entry.startedAt),
        endpoints: entry.load && requestEvidence ? requestEvidence.listEndpoints(entry.load) : [],
        droppedRequestCount: entry.load ? entry.load.droppedRequestCount : 0,
        loadStartedAt: entry.load ? entry.load.startedAt : null,
        siteKey: entry.load ? entry.load.siteKey : null
      });
      return true;
    }

    if (message.type === "MITCH_PAGE_SURFACES" && sender.tab && sender.tab.id >= 0) {
      if (collectionMode === "on-demand") {
        sendResponse({ ok: true, skipped: true });
        return true;
      }
      const tabId = sender.tab.id;
      const entry = getEntry(tabId);
      entry.hasContentPush = true;
      entry.pageSurfaces = message.payload || {};
      if (entry.pageSurfaces.requests) {
        const reqs = entry.pageSurfaces.requests;
        if (reqs.domainCounts && typeof reqs.domainCounts === "object") {
          for (const [domain, count] of Object.entries(reqs.domainCounts)) {
            if (entry.domainCounts.has(domain) || entry.domainCounts.size < MAX_DOMAINS_PER_TAB) {
              const prev = entry.domainCounts.get(domain) || 0;
              const next = Number.isFinite(count) && count > 0 ? Math.floor(count) : 1;
              entry.domainCounts.set(domain, Math.max(prev, next));
            }
          }
        } else if (Array.isArray(reqs.thirdPartyDomains)) {
          reqs.thirdPartyDomains.forEach((domain) => {
            if (entry.domainCounts.has(domain) || entry.domainCounts.size < MAX_DOMAINS_PER_TAB) {
              entry.domainCounts.set(domain, Math.max(entry.domainCounts.get(domain) || 0, 1));
            }
          });
        }
      }
      updateTabBadge(tabId);
      sendResponse({ ok: true });
      return true;
    }

    return false;
  });
}

function recordRequest(details) {
  if (collectionMode !== "continuous") return;
  if (!details || details.tabId < 0) return;

  if (domainBoundary && typeof domainBoundary.classifyRequestRelation === "function") {
    const rel = domainBoundary.classifyRequestRelation({
      requestUrl: details.url,
      initiator: details.initiator,
      documentUrl: details.documentUrl
    });
    if (rel.relation === "invalid" || rel.relation === "first-party") {
      return;
    }
    const entry = getEntry(details.tabId, { siteKey: rel.contextRegistrableDomain, pageUrl: details.documentUrl });
    if (rel.relation === "unattributed") {
      entry.unattributedCount += 1;
      if (entry.load) entry.load.unattributedRequestCount += 1;
      return;
    }
    if (rel.relation === "third-party" && rel.requestHost) {
      entry.thirdPartyCount += 1;
      if (entry.domainCounts.has(rel.requestHost) || entry.domainCounts.size < MAX_DOMAINS_PER_TAB) {
        entry.domainCounts.set(rel.requestHost, (entry.domainCounts.get(rel.requestHost) || 0) + 1);
      }
      recordEndpoint(details.tabId, entry, details);
      updateTabBadge(details.tabId);
    }
    return;
  }

  if (!details.initiator || details.initiator === "null") {
    const entry = getEntry(details.tabId);
    entry.unattributedCount += 1;
    return;
  }

  let requestHost;
  let initiatorHost;
  try {
    requestHost = new URL(details.url).hostname.toLowerCase();
    initiatorHost = new URL(details.initiator).hostname.toLowerCase();
  } catch {
    return;
  }

  if (!requestHost || !initiatorHost || sameSite(requestHost, initiatorHost)) return;

  const entry = getEntry(details.tabId);
  entry.thirdPartyCount += 1;
  if (entry.domainCounts.has(requestHost) || entry.domainCounts.size < MAX_DOMAINS_PER_TAB) {
    entry.domainCounts.set(requestHost, (entry.domainCounts.get(requestHost) || 0) + 1);
  }
  updateTabBadge(details.tabId);
}

function getEntry(tabId, context = {}) {
  if (!tabRequests.has(tabId)) {
    const startedAt = Date.now();
    const page = pageIdentity(context);
    tabRequests.set(tabId, {
      startedAt,
      hasContentPush: false,
      thirdPartyCount: 0,
      unattributedCount: 0,
      domainCounts: new Map(),
      pageSurfaces: {},
      load: requestEvidence
        ? requestEvidence.createPageLoad({
            loadId: `load_${startedAt}_${tabId}_${Math.random().toString(36).slice(2, 8)}`,
            startedAt,
            siteKey: page.siteKey,
            origin: page.origin
          })
        : null
    });
  }
  const entry = tabRequests.get(tabId);
  if (entry.load && entry.load.siteKey === "unknown") {
    const page = pageIdentity(context);
    if (page.siteKey !== "unknown") {
      entry.load.siteKey = page.siteKey;
      entry.load.origin = page.origin;
    }
  }
  return entry;
}

/** Site of the visited page: registrable domain and origin only, never path or query. */
function pageIdentity({ siteKey, pageUrl } = {}) {
  let origin = null;
  let site = siteKey || null;
  if (pageUrl) {
    try {
      const u = new URL(pageUrl);
      if (u.protocol === "http:" || u.protocol === "https:") {
        origin = u.origin;
        site = registrableApproximation(u.hostname) || u.hostname;
      }
    } catch {
      // ignore
    }
  }
  return { siteKey: site || "unknown", origin };
}

function recordEndpoint(tabId, entry, details) {
  if (!entry.load || !requestEvidence) return;
  const desc = requestEvidence.describeRequest(details, { navigationStartedAt: entry.load.startedAt });
  if (!desc) return;
  const change = requestEvidence.addToPageLoad(entry.load, desc);
  if (change.isNewEndpoint || change.newParamNames.length > 0 || change.dropped) {
    schedulePersist(tabId, PERSIST_DEBOUNCE_MS);
  }
}

function schedulePersist(tabId, delayMs) {
  if (!activityLogEnabled || !activityLog) return;
  if (persistTimers.has(tabId)) return;
  persistTimers.set(
    tabId,
    setTimeout(() => {
      persistTimers.delete(tabId);
      persistTabLoad(tabId);
    }, delayMs)
  );
}

async function persistTabLoad(tabId) {
  const entry = tabRequests.get(tabId);
  if (!activityLogEnabled || !activityLog || !entry || !entry.load || !requestEvidence) return;
  // Only loads with at least one third-party request are worth keeping.
  if (entry.load.thirdPartyRequestCount === 0) return;
  try {
    await activityLog.upsertLoad(requestEvidence.serializePageLoad(entry.load));
  } catch {
    // Storage errors must never break observation.
  }
}

function finalizeTabLoad(tabId) {
  const timer = persistTimers.get(tabId);
  if (timer) {
    clearTimeout(timer);
    persistTimers.delete(tabId);
  }
  persistTabLoad(tabId);
}

function broadcastModeToTabs(mode) {
  try {
    chrome.tabs.query({}, (tabs) => {
      for (const tab of tabs || []) {
        if (!tab || !Number.isInteger(tab.id) || tab.id < 0) continue;
        try {
          chrome.tabs.sendMessage(tab.id, { type: "MITCH_SET_COLLECTION_MODE", collectionMode: mode }, () => {
            void chrome.runtime.lastError; // tabs without the content script
          });
        } catch {
          // ignore
        }
      }
    });
  } catch {
    // ignore
  }
}

function respondAsync(sendResponse, fn) {
  Promise.resolve()
    .then(fn)
    .then(
      (value) => sendResponse(value),
      () => sendResponse({ available: false, error: "activity-log-error" })
    );
}

function clearTabBadge(tabId) {
  try {
    chrome.action.setBadgeText({ tabId, text: "" });
  } catch {
    // Ignore if tab closed
  }
}

/**
 * Pure badge state evaluator (#14):
 * Never renders a failed or missing content-script scan as green/"0" ("clean").
 */
function computeBadgeState(entry) {
  if (!entry) {
    return { text: "", color: null, partial: true };
  }

  let sumDomainCounts = 0;
  if (entry.domainCounts instanceof Map) {
    for (const c of entry.domainCounts.values()) sumDomainCounts += c;
  } else if (entry.domainCounts && typeof entry.domainCounts === "object") {
    for (const c of Object.values(entry.domainCounts)) sumDomainCounts += Number(c) || 0;
  }
  const thirdPartyCount = Math.max(entry.thirdPartyCount || 0, sumDomainCounts);

  if (!entry.hasContentPush) {
    if (thirdPartyCount > 0) {
      return { text: "?", color: "#f1c65b", partial: true };
    }
    return { text: "", color: null, partial: true };
  }

  const surfaces = entry.pageSurfaces || {};
  const fp = surfaces.fingerprinting || {};
  const fpCount = Object.values(fp).filter(Boolean).length;
  const vis = surfaces.visibilityLayer || {};
  const highestLayer = vis.highestLayer || "None Detected";

  const estimatedScore = Math.min(
    100,
    Math.round(
      Math.min(25, thirdPartyCount * 3) +
        fpCount * 10 +
        (highestLayer === "VULNERABLE (High)" ? 25 : highestLayer === "GRUNDVERSORGUNG (Medium)" ? 10 : 0)
    )
  );

  let color = "#46d9b5"; // Green (Minimal observed in complete push)
  if (highestLayer === "VULNERABLE (High)" || estimatedScore > 50) {
    color = "#ff6f8f"; // Red (Elevated / Vulnerable)
  } else if (highestLayer === "GRUNDVERSORGUNG (Medium)" || estimatedScore > 25 || thirdPartyCount > 0) {
    color = "#f1c65b"; // Amber (Moderate)
  }

  const text = estimatedScore > 0 ? String(estimatedScore) : "0";
  return { text, color, partial: false };
}

function updateTabBadge(tabId) {
  try {
    const entry = tabRequests.get(tabId);
    const badge = computeBadgeState(entry);
    if (!badge.text) {
      clearTabBadge(tabId);
      return;
    }
    if (badge.color) {
      chrome.action.setBadgeBackgroundColor({ tabId, color: badge.color });
    }
    chrome.action.setBadgeText({ tabId, text: badge.text });
  } catch {
    // Ignore badge errors on closed tabs
  }
}

function sameSite(a, b) {
  if (domainBoundary && typeof domainBoundary.sameSite === "function") {
    return domainBoundary.sameSite(a, b);
  }
  const hostA = registrableApproximation(a);
  const hostB = registrableApproximation(b);
  return hostA === hostB;
}

function registrableApproximation(hostname) {
  if (domainBoundary && typeof domainBoundary.getRegistrableDomain === "function") {
    return domainBoundary.getRegistrableDomain(hostname) || "";
  }
  const parts = String(hostname || "").toLowerCase().split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  return parts.slice(-2).join(".");
}

if (typeof module === "object" && module.exports) {
  module.exports = {
    computeBadgeState,
    sameSite,
    registrableApproximation,
    recordRequest,
    getTabEntry: (tabId) => tabRequests.get(tabId),
    pageIdentity,
    setCollectionModeForTest: (mode) => {
      collectionMode = mode === "on-demand" ? "on-demand" : mode === "loading" ? "loading" : "continuous";
    }
  };
}
