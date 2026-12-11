/**
 * Request evidence and opt-in activity log (pure, no network, no DOM).
 *
 * What it keeps from a third-party request: host, Chrome resource type, method,
 * a masked path, the NAMES of query parameters, status or error, and timing.
 * What it never keeps: parameter values, fragments, request or response bodies,
 * headers, cookies. Purpose is never observed; known endpoints are a separate,
 * sourced "declared" layer.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MitchRequestEvidence = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MAX_PATH_SEGMENTS = 8;
  const MAX_SEGMENT_LENGTH = 40;
  const MAX_PARAM_NAMES = 30;
  const MAX_PARAM_NAME_LENGTH = 40;
  const MAX_ENDPOINTS_PER_LOAD = 150;
  const MAX_LOGGED_LOADS = 300;
  const LOG_KEY = "mitch_activity_log_v1";
  const LOG_ENABLED_KEY = "mitch_activity_log_enabled";
  const RETENTION_KEY = "mitch_activity_log_retention_days";
  const RETENTION_CHOICES = Object.freeze([1, 7, 30]);
  const DEFAULT_RETENTION_DAYS = 7;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const PARAM_NAME_PATTERN = /^[A-Za-z0-9_.\-[\]]+$/;

  const RESOURCE_TYPES = Object.freeze({
    script: { en: "Script (code loaded into the page)", de: "Skript (Code, der in die Seite geladen wird)" },
    image: { en: "Image (may be a tracking pixel)", de: "Bild (kann ein Zählpixel sein)" },
    xmlhttprequest: { en: "Data request (fetch/XHR)", de: "Datenabruf (fetch/XHR)" },
    ping: { en: "Beacon (fire-and-forget message)", de: "Beacon (Nachricht ohne Antwort)" },
    sub_frame: { en: "Embedded page (iframe)", de: "Eingebettete Seite (iframe)" },
    stylesheet: { en: "Stylesheet", de: "Stylesheet" },
    font: { en: "Font", de: "Schriftart" },
    media: { en: "Audio/video", de: "Audio/Video" },
    websocket: { en: "Open connection (WebSocket)", de: "Offene Verbindung (WebSocket)" },
    csp_report: { en: "Security report (CSP)", de: "Sicherheitsbericht (CSP)" },
    object: { en: "Plugin object", de: "Plugin-Objekt" },
    other: { en: "Other", de: "Sonstiges" }
  });

  /**
   * Endpoints whose function is publicly documented by the vendor. Matching one
   * says what the endpoint is documented for, not what this request carried or
   * what the server does with it.
   */
  const KNOWN_ENDPOINTS = Object.freeze([
    Object.freeze({
      id: "meta-pixel-event",
      hostSuffix: "facebook.com",
      pathPrefix: "/tr",
      exactPath: true,
      label: {
        en: "Meta Pixel event (documented as reporting page views and conversions to Meta)",
        de: "Meta-Pixel-Ereignis (dokumentiert als Meldung von Seitenaufrufen und Conversions an Meta)"
      },
      source: "https://developers.facebook.com/documentation/meta-pixel/advanced"
    }),
    Object.freeze({
      id: "meta-pixel-library",
      hostSuffix: "connect.facebook.net",
      pathPrefix: "/",
      pathContains: "/fbevents.js",
      label: {
        en: "Meta Pixel library (documented base code)",
        de: "Meta-Pixel-Bibliothek (dokumentierter Basiscode)"
      },
      source: "https://developers.facebook.com/documentation/meta-pixel/get-started"
    }),
    Object.freeze({
      id: "ga4-measurement-protocol",
      hostSuffix: "google-analytics.com",
      pathPrefix: "/mp/collect",
      exactPath: true,
      label: {
        en: "Google Analytics Measurement Protocol (documented event collection endpoint)",
        de: "Google Analytics Measurement Protocol (dokumentierter Endpunkt zum Sammeln von Ereignissen)"
      },
      source: "https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference"
    }),
    Object.freeze({
      id: "google-tag-manager",
      hostSuffix: "googletagmanager.com",
      pathPrefix: "/gtm.js",
      exactPath: true,
      label: {
        en: "Google Tag Manager container (loads further tags configured by the site)",
        de: "Google-Tag-Manager-Container (lädt weitere, von der Seite konfigurierte Tags)"
      },
      source: "https://developers.google.com/tag-platform/tag-manager/web"
    }),
    Object.freeze({
      id: "google-tag-gtag",
      hostSuffix: "googletagmanager.com",
      pathPrefix: "/gtag/js",
      exactPath: true,
      label: {
        en: "Google tag (gtag.js) library",
        de: "Google-Tag-Bibliothek (gtag.js)"
      },
      source: "https://developers.google.com/tag-platform/gtagjs/install"
    })
  ]);

  function maskSegment(segment) {
    if (!segment) return segment;
    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return ":token";
    }
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded)) return ":uuid";
    if (decoded.includes("@")) return ":email";
    if (/^\d{4,}$/.test(decoded)) return ":num";
    if (/^[0-9a-f]{16,}$/i.test(decoded)) return ":token";
    if (/^[A-Za-z0-9_-]{24,}$/.test(decoded) && /[A-Z]/.test(decoded) && /[a-z]/.test(decoded) && /\d/.test(decoded)) {
      return ":token";
    }
    if (/\d{6,}/.test(decoded)) return ":num";
    if (decoded.length > MAX_SEGMENT_LENGTH) return ":long";
    return segment;
  }

  function maskPath(pathname) {
    const parts = String(pathname || "/").split("/").slice(1);
    if (parts.length === 1 && parts[0] === "") return "/";
    const masked = parts.slice(0, MAX_PATH_SEGMENTS).map(maskSegment);
    const suffix = parts.length > MAX_PATH_SEGMENTS ? "/…" : "";
    return "/" + masked.join("/") + suffix;
  }

  function extractParamNames(searchParams) {
    const names = new Set();
    let unreadable = 0;
    for (const name of searchParams.keys()) {
      if (!name) continue;
      if (name.length > MAX_PARAM_NAME_LENGTH || !PARAM_NAME_PATTERN.test(name)) {
        unreadable += 1;
        continue;
      }
      names.add(name);
    }
    const sorted = Array.from(names).sort().slice(0, MAX_PARAM_NAMES);
    unreadable += Math.max(0, names.size - MAX_PARAM_NAMES);
    return { names: sorted, unreadable };
  }

  function describeRequest(details, context = {}) {
    if (!details || typeof details.url !== "string") return null;
    let url;
    try {
      url = new URL(details.url);
    } catch {
      return null;
    }
    if (!/^(https?|wss?):$/.test(url.protocol)) return null;
    const params = extractParamNames(url.searchParams);
    const at = Number.isFinite(details.timeStamp) ? Math.round(details.timeStamp) : Date.now();
    const start = Number.isFinite(context.navigationStartedAt) ? context.navigationStartedAt : null;
    return {
      host: url.hostname.toLowerCase(),
      type: RESOURCE_TYPES[details.type] ? details.type : "other",
      method: String(details.method || "GET").toUpperCase().slice(0, 10),
      path: maskPath(url.pathname),
      paramNames: params.names,
      unreadableParamNameCount: params.unreadable,
      status: Number.isInteger(details.statusCode) ? details.statusCode : null,
      error: typeof details.error === "string" ? details.error.slice(0, 80) : null,
      fromCache: Boolean(details.fromCache),
      at,
      offsetMs: start === null ? null : Math.max(0, at - start)
    };
  }

  function endpointKey(desc) {
    return `${desc.type}|${desc.method}|${desc.host}|${desc.path}`;
  }

  function hostMatches(host, suffix) {
    return host === suffix || host.endsWith("." + suffix);
  }

  function matchKnownEndpoint(endpoint) {
    if (!endpoint || !endpoint.host) return null;
    const host = String(endpoint.host).toLowerCase();
    const path = String(endpoint.path || "");
    for (const rule of KNOWN_ENDPOINTS) {
      if (!hostMatches(host, rule.hostSuffix)) continue;
      if (rule.exactPath ? path !== rule.pathPrefix : !path.startsWith(rule.pathPrefix)) continue;
      if (rule.pathContains && !path.includes(rule.pathContains)) continue;
      return { id: rule.id, label: rule.label, source: rule.source, evidence: "declared" };
    }
    return null;
  }

  function createPageLoad({ loadId, startedAt, siteKey, origin } = {}) {
    return {
      loadId: String(loadId || `load_${startedAt || Date.now()}`),
      startedAt: Number.isFinite(startedAt) ? startedAt : Date.now(),
      siteKey: siteKey ? String(siteKey) : "unknown",
      origin: origin ? String(origin) : null,
      endpoints: new Map(),
      thirdPartyRequestCount: 0,
      unattributedRequestCount: 0,
      droppedRequestCount: 0,
      lastActivityAt: null
    };
  }

  function addToPageLoad(load, desc) {
    if (!load || !desc) return { isNewEndpoint: false, newParamNames: [], dropped: false };
    load.thirdPartyRequestCount += 1;
    load.lastActivityAt = desc.at;
    const key = endpointKey(desc);
    let ep = load.endpoints.get(key);
    if (!ep) {
      if (load.endpoints.size >= MAX_ENDPOINTS_PER_LOAD) {
        load.droppedRequestCount += 1;
        return { isNewEndpoint: false, newParamNames: [], dropped: true };
      }
      ep = {
        key,
        host: desc.host,
        type: desc.type,
        method: desc.method,
        path: desc.path,
        paramNames: [],
        unreadableParamNameCount: 0,
        count: 0,
        firstAt: desc.at,
        lastAt: desc.at,
        firstOffsetMs: desc.offsetMs,
        lastOffsetMs: desc.offsetMs,
        statuses: [],
        errors: [],
        fromCacheCount: 0
      };
      load.endpoints.set(key, ep);
      mergeInto(ep, desc);
      return { isNewEndpoint: true, newParamNames: [...ep.paramNames], dropped: false };
    }
    const before = new Set(ep.paramNames);
    mergeInto(ep, desc);
    return { isNewEndpoint: false, newParamNames: ep.paramNames.filter((n) => !before.has(n)), dropped: false };
  }

  function mergeInto(ep, desc) {
    ep.count += 1;
    ep.lastAt = Math.max(ep.lastAt, desc.at);
    ep.firstAt = Math.min(ep.firstAt, desc.at);
    if (desc.offsetMs !== null) {
      ep.firstOffsetMs = ep.firstOffsetMs === null ? desc.offsetMs : Math.min(ep.firstOffsetMs, desc.offsetMs);
      ep.lastOffsetMs = ep.lastOffsetMs === null ? desc.offsetMs : Math.max(ep.lastOffsetMs, desc.offsetMs);
    }
    ep.paramNames = Array.from(new Set([...ep.paramNames, ...desc.paramNames])).sort().slice(0, MAX_PARAM_NAMES);
    ep.unreadableParamNameCount = Math.max(ep.unreadableParamNameCount, desc.unreadableParamNameCount || 0);
    if (desc.status !== null && !ep.statuses.includes(desc.status) && ep.statuses.length < 5) ep.statuses.push(desc.status);
    if (desc.error && !ep.errors.includes(desc.error) && ep.errors.length < 3) ep.errors.push(desc.error);
    if (desc.fromCache) ep.fromCacheCount += 1;
  }

  function endpointList(endpoints) {
    const list = endpoints instanceof Map ? Array.from(endpoints.values()) : Array.isArray(endpoints) ? endpoints : [];
    return list
      .map((ep) => ({ ...ep, known: matchKnownEndpoint(ep) }))
      .sort((a, b) => a.host.localeCompare(b.host) || (a.firstAt || 0) - (b.firstAt || 0));
  }

  function listEndpoints(load) {
    return load ? endpointList(load.endpoints) : [];
  }

  function serializePageLoad(load) {
    return {
      loadId: load.loadId,
      startedAt: load.startedAt,
      siteKey: load.siteKey,
      origin: load.origin,
      thirdPartyRequestCount: load.thirdPartyRequestCount,
      unattributedRequestCount: load.unattributedRequestCount,
      droppedRequestCount: load.droppedRequestCount,
      lastActivityAt: load.lastActivityAt,
      endpoints: Array.from(load.endpoints.values()).map((ep) => ({ ...ep, paramNames: [...ep.paramNames] }))
    };
  }

  function compareLoads(previous, next) {
    const prevEps = new Map(((previous && previous.endpoints) || []).map((e) => [e.key, e]));
    const nextEps = new Map(((next && next.endpoints) || []).map((e) => [e.key, e]));
    const prevDomains = new Set(Array.from(prevEps.values()).map((e) => e.host));
    const nextDomains = new Set(Array.from(nextEps.values()).map((e) => e.host));
    const pick = (e) => ({ key: e.key, host: e.host, type: e.type, method: e.method, path: e.path });

    const newEndpoints = Array.from(nextEps.values()).filter((e) => !prevEps.has(e.key)).map(pick);
    const goneEndpoints = Array.from(prevEps.values()).filter((e) => !nextEps.has(e.key)).map(pick);
    const newParamNames = [];
    for (const [key, e] of nextEps) {
      const before = prevEps.get(key);
      if (!before) continue;
      const known = new Set(before.paramNames);
      const names = e.paramNames.filter((n) => !known.has(n));
      if (names.length) newParamNames.push({ key, host: e.host, path: e.path, names });
    }
    const newDomains = Array.from(nextDomains).filter((d) => !prevDomains.has(d)).sort();
    const goneDomains = Array.from(prevDomains).filter((d) => !nextDomains.has(d)).sort();
    return {
      previousLoadId: previous ? previous.loadId : null,
      nextLoadId: next ? next.loadId : null,
      newDomains,
      goneDomains,
      newEndpoints,
      goneEndpoints,
      newParamNames,
      requestCountBefore: previous ? previous.thirdPartyRequestCount : null,
      requestCountAfter: next ? next.thirdPartyRequestCount : null,
      unchanged: newEndpoints.length === 0 && goneEndpoints.length === 0 && newParamNames.length === 0
    };
  }

  /**
   * Opt-in, on-device activity log. `area` is a chrome.storage.local-like
   * object with promise-returning get/set/remove.
   */
  function normalizeRetention(days) {
    const n = Number(days);
    return RETENTION_CHOICES.includes(n) ? n : DEFAULT_RETENTION_DAYS;
  }

  function createActivityLog(area, options = {}) {
    const now = typeof options.now === "function" ? options.now : () => Date.now();
    let queue = Promise.resolve();
    const serial = (fn) => {
      const run = queue.then(fn, fn);
      queue = run.catch(() => {});
      return run;
    };

    async function isEnabled() {
      const got = await area.get(LOG_ENABLED_KEY);
      return got[LOG_ENABLED_KEY] === true;
    }

    async function readLoads() {
      const got = await area.get(LOG_KEY);
      const value = got[LOG_KEY];
      return value && Array.isArray(value.loads) ? value.loads : [];
    }

    async function getRetentionDays() {
      const got = await area.get(RETENTION_KEY);
      return normalizeRetention(got[RETENTION_KEY]);
    }

    async function writeLoads(loads) {
      if (loads.length === 0) {
        await area.remove(LOG_KEY);
        return;
      }
      await area.set({ [LOG_KEY]: { schema: "askmi.transparency.activity-log.v1", loads } });
    }

    /** Deletes every load older than the retention period. Runs inside the queue. */
    async function purgeExpiredUnlocked() {
      const days = await getRetentionDays();
      const cutoff = now() - days * DAY_MS;
      const loads = await readLoads();
      const kept = loads.filter((l) => Number(l.startedAt) >= cutoff);
      if (kept.length !== loads.length) await writeLoads(kept);
      return { removed: loads.length - kept.length, retentionDays: days };
    }

    function purgeExpired() {
      return serial(purgeExpiredUnlocked);
    }

    function setEnabled(enabled, retentionDays) {
      return serial(async () => {
        if (enabled) {
          await area.set({ [LOG_ENABLED_KEY]: true, [RETENTION_KEY]: normalizeRetention(retentionDays) });
          return true;
        }
        await area.remove([LOG_ENABLED_KEY, LOG_KEY, RETENTION_KEY]);
        return false;
      });
    }

    function setRetentionDays(days) {
      return serial(async () => {
        if (!(await isEnabled())) return { retentionDays: normalizeRetention(days), removed: 0 };
        await area.set({ [RETENTION_KEY]: normalizeRetention(days) });
        return purgeExpiredUnlocked();
      });
    }

    async function status() {
      const enabled = await isEnabled();
      if (!enabled) return { enabled: false, retentionDays: null, count: 0, oldestAt: null, nextDeletionAt: null };
      await purgeExpired();
      const retentionDays = await getRetentionDays();
      const loads = await readLoads();
      const oldestAt = loads.length ? Math.min(...loads.map((l) => Number(l.startedAt))) : null;
      return {
        enabled: true,
        retentionDays,
        count: loads.length,
        oldestAt,
        nextDeletionAt: oldestAt === null ? null : oldestAt + retentionDays * DAY_MS
      };
    }

    function upsertLoad(record) {
      return serial(async () => {
        if (!record || !(await isEnabled())) return { stored: false, reason: "opt-in-disabled" };
        await purgeExpiredUnlocked();
        const loads = (await readLoads()).filter((l) => l.loadId !== record.loadId);
        loads.push(record);
        loads.sort((a, b) => b.startedAt - a.startedAt);
        await area.set({ [LOG_KEY]: { schema: "askmi.transparency.activity-log.v1", loads: loads.slice(0, MAX_LOGGED_LOADS) } });
        return { stored: true };
      });
    }

    async function getLoads({ siteKey, limit } = {}) {
      if (!(await isEnabled())) return [];
      await purgeExpired();
      const loads = (await readLoads()).filter((l) => !siteKey || l.siteKey === siteKey);
      return Number.isInteger(limit) && limit > 0 ? loads.slice(0, limit) : loads;
    }

    function clear() {
      return serial(async () => {
        await area.remove(LOG_KEY);
        return { cleared: true };
      });
    }

    async function exportJson() {
      return JSON.stringify(
        {
          schema: "askmi.transparency.activity-log.v1",
          exportedAt: new Date().toISOString(),
          enabled: await isEnabled(),
          retentionDays: await getRetentionDays(),
          valuesInspected: false,
          pageUrlsIncluded: false,
          note: "Third-party request metadata only: host, type, method, masked path, parameter names (no values), status, timing.",
          loads: await getLoads({})
        },
        null,
        2
      );
    }

    return {
      isEnabled,
      setEnabled,
      getRetentionDays,
      setRetentionDays,
      purgeExpired,
      status,
      upsertLoad,
      getLoads,
      clear,
      exportJson
    };
  }

  return Object.freeze({
    RESOURCE_TYPES,
    KNOWN_ENDPOINTS,
    MAX_ENDPOINTS_PER_LOAD,
    MAX_LOGGED_LOADS,
    LOG_KEY,
    LOG_ENABLED_KEY,
    RETENTION_KEY,
    RETENTION_CHOICES,
    DEFAULT_RETENTION_DAYS,
    maskPath,
    describeRequest,
    endpointKey,
    matchKnownEndpoint,
    createPageLoad,
    addToPageLoad,
    listEndpoints,
    endpointList,
    serializePageLoad,
    compareLoads,
    createActivityLog
  });
});
