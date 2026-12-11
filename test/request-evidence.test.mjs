import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const RE = require("../request-evidence.js");

const T0 = 1_765_000_000_000;

function details(overrides = {}) {
  return {
    url: "https://www.facebook.com/tr?id=12345&ev=PageView&dl=https%3A%2F%2Fshop.example%2Fcart&noscript=1#frag",
    method: "GET",
    type: "image",
    statusCode: 200,
    fromCache: false,
    timeStamp: T0 + 1500,
    ...overrides
  };
}

test("describeRequest keeps type, method, path and parameter names, never values", () => {
  const d = RE.describeRequest(details(), { navigationStartedAt: T0 });
  assert.equal(d.host, "www.facebook.com");
  assert.equal(d.type, "image");
  assert.equal(d.method, "GET");
  assert.equal(d.path, "/tr");
  assert.deepEqual(d.paramNames, ["dl", "ev", "id", "noscript"]);
  assert.equal(d.status, 200);
  assert.equal(d.error, null);
  assert.equal(d.offsetMs, 1500);
  const serialized = JSON.stringify(d);
  for (const value of ["12345", "PageView", "shop.example", "cart", "frag"]) {
    assert.ok(!serialized.includes(value), `value leaked: ${value}`);
  }
});

test("describeRequest masks identifiers in paths", () => {
  const cases = [
    ["https://api.example.net/users/48213377/profile", "/users/:num/profile"],
    ["https://api.example.net/u/3f2b9c1e-8a7d-4e21-9b0f-1c2d3e4f5a6b/x", "/u/:uuid/x"],
    ["https://api.example.net/mail/jane.doe@example.org/open", "/mail/:email/open"],
    ["https://cdn.example.net/s/9f86d081884c7d659a2feaa0c55ad015/a.js", "/s/:token/a.js"],
    ["https://cdn.example.net/s/QWxhZGRpbjpvcGVuIHNlc2FtZQxyz12/a.js", "/s/:token/a.js"],
    ["https://cdn.example.net/v2/collect", "/v2/collect"],
    ["https://cdn.example.net/", "/"]
  ];
  for (const [url, expected] of cases) {
    assert.equal(RE.describeRequest(details({ url }), { navigationStartedAt: T0 }).path, expected, url);
  }
});

test("describeRequest caps path depth and drops unreadable parameter names", () => {
  const deep = RE.describeRequest(details({ url: "https://x.example/a/b/c/d/e/f/g/h/i/j" }), {});
  assert.equal(deep.path, "/a/b/c/d/e/f/g/h/…");
  const odd = RE.describeRequest(
    details({ url: "https://x.example/p?ok=1&b%C3%A4d=2&" + "z".repeat(60) + "=3&cd[value]=4" }),
    {}
  );
  assert.deepEqual(odd.paramNames, ["cd[value]", "ok"]);
  assert.equal(odd.unreadableParamNameCount, 2);
});

test("describeRequest records failures and rejects non-http URLs", () => {
  const failed = RE.describeRequest(details({ statusCode: undefined, error: "net::ERR_BLOCKED_BY_CLIENT" }), {});
  assert.equal(failed.status, null);
  assert.equal(failed.error, "net::ERR_BLOCKED_BY_CLIENT");
  assert.equal(RE.describeRequest(details({ url: "data:image/png;base64,AAAA" }), {}), null);
  assert.equal(RE.describeRequest(null, {}), null);
});

test("page load aggregates repeated requests to one endpoint and reports new flows", () => {
  const load = RE.createPageLoad({ loadId: "l1", startedAt: T0, siteKey: "shop.example", origin: "https://shop.example" });
  const first = RE.addToPageLoad(load, RE.describeRequest(details(), { navigationStartedAt: T0 }));
  assert.equal(first.isNewEndpoint, true);
  const second = RE.addToPageLoad(
    load,
    RE.describeRequest(details({ url: "https://www.facebook.com/tr?id=1&ev=AddToCart&cd[value]=3", timeStamp: T0 + 9000 }), {
      navigationStartedAt: T0
    })
  );
  assert.equal(second.isNewEndpoint, false);
  assert.deepEqual(second.newParamNames, ["cd[value]"]);
  const [ep] = RE.listEndpoints(load);
  assert.equal(ep.count, 2);
  assert.equal(ep.firstOffsetMs, 1500);
  assert.equal(ep.lastOffsetMs, 9000);
  assert.deepEqual(ep.paramNames, ["cd[value]", "dl", "ev", "id", "noscript"]);
  assert.equal(load.thirdPartyRequestCount, 2);
});

test("page load caps endpoints and counts what it dropped", () => {
  const load = RE.createPageLoad({ loadId: "l2", startedAt: T0, siteKey: "s.example" });
  for (let i = 0; i < RE.MAX_ENDPOINTS_PER_LOAD + 5; i += 1) {
    RE.addToPageLoad(load, RE.describeRequest(details({ url: `https://t${i}.example/p` }), {}));
  }
  assert.equal(RE.listEndpoints(load).length, RE.MAX_ENDPOINTS_PER_LOAD);
  assert.equal(load.droppedRequestCount, 5);
});

test("known endpoints carry a source and stay separate from observation", () => {
  const meta = RE.matchKnownEndpoint({ host: "www.facebook.com", path: "/tr", type: "image" });
  assert.ok(meta);
  assert.match(meta.source, /^https:\/\/developers\.facebook\.com\//);
  assert.equal(meta.evidence, "declared");
  const ga = RE.matchKnownEndpoint({ host: "region1.google-analytics.com", path: "/mp/collect", type: "xmlhttprequest" });
  assert.ok(ga);
  assert.equal(RE.matchKnownEndpoint({ host: "evilfacebook.com", path: "/tr", type: "image" }), null);
  assert.equal(RE.matchKnownEndpoint({ host: "www.facebook.com", path: "/tracking-other", type: "image" }), null);
  for (const rule of RE.KNOWN_ENDPOINTS) {
    assert.match(rule.source, /^https:\/\//, rule.id);
    assert.ok(rule.label.en && rule.label.de, rule.id);
  }
});

test("compareLoads finds new and gone endpoints and new parameter names", () => {
  const a = RE.createPageLoad({ loadId: "a", startedAt: T0, siteKey: "shop.example" });
  RE.addToPageLoad(a, RE.describeRequest(details(), {}));
  RE.addToPageLoad(a, RE.describeRequest(details({ url: "https://cdn.vendor.example/lib.js", type: "script" }), {}));
  const b = RE.createPageLoad({ loadId: "b", startedAt: T0 + 60000, siteKey: "shop.example" });
  RE.addToPageLoad(b, RE.describeRequest(details({ url: "https://www.facebook.com/tr?id=1&ev=x&em=hash" }), {}));
  RE.addToPageLoad(b, RE.describeRequest(details({ url: "https://new.tracker.example/c", type: "ping", method: "POST" }), {}));

  const diff = RE.compareLoads(RE.serializePageLoad(a), RE.serializePageLoad(b));
  assert.deepEqual(diff.newDomains, ["new.tracker.example"]);
  assert.deepEqual(diff.goneDomains, ["cdn.vendor.example"]);
  assert.equal(diff.newEndpoints.length, 1);
  assert.equal(diff.newEndpoints[0].host, "new.tracker.example");
  assert.equal(diff.goneEndpoints.length, 1);
  assert.deepEqual(diff.newParamNames, [{ key: diff.newParamNames[0].key, host: "www.facebook.com", path: "/tr", names: ["em"] }]);
  assert.equal(diff.unchanged, false);
  assert.equal(RE.compareLoads(RE.serializePageLoad(a), RE.serializePageLoad(a)).unchanged, true);
});

function memoryArea() {
  const data = {};
  return {
    data,
    async get(keys) {
      const out = {};
      for (const k of [].concat(keys)) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(obj) {
      Object.assign(data, structuredClone(obj));
    },
    async remove(keys) {
      for (const k of [].concat(keys)) delete data[k];
    }
  };
}

test("activity log stores nothing until enabled and deletes everything when disabled", async () => {
  const area = memoryArea();
  const log = RE.createActivityLog(area, { now: () => T0 + 1000 });
  const load = RE.createPageLoad({ loadId: "x", startedAt: T0, siteKey: "shop.example", origin: "https://shop.example" });
  RE.addToPageLoad(load, RE.describeRequest(details(), {}));

  assert.equal(await log.isEnabled(), false);
  assert.equal((await log.upsertLoad(RE.serializePageLoad(load))).stored, false);
  assert.deepEqual(area.data, {});

  await log.setEnabled(true);
  assert.equal((await log.upsertLoad(RE.serializePageLoad(load))).stored, true);
  RE.addToPageLoad(load, RE.describeRequest(details({ url: "https://b.example/x" }), {}));
  await log.upsertLoad(RE.serializePageLoad(load));
  const loads = await log.getLoads({ siteKey: "shop.example" });
  assert.equal(loads.length, 1, "same loadId is updated, not duplicated");
  assert.equal(loads[0].endpoints.length, 2);

  await log.setEnabled(false);
  assert.deepEqual(area.data, {});
});

test("activity log keeps each load separately, newest first, bounded", async () => {
  const area = memoryArea();
  const log = RE.createActivityLog(area, { now: () => T0 + 1000 });
  await log.setEnabled(true);
  for (let i = 0; i < RE.MAX_LOGGED_LOADS + 3; i += 1) {
    const l = RE.createPageLoad({ loadId: `l${i}`, startedAt: T0 + i, siteKey: i % 2 ? "a.example" : "b.example" });
    await log.upsertLoad(RE.serializePageLoad(l));
  }
  const all = await log.getLoads({});
  assert.equal(all.length, RE.MAX_LOGGED_LOADS);
  assert.equal(all[0].loadId, `l${RE.MAX_LOGGED_LOADS + 2}`);
  const onlyA = await log.getLoads({ siteKey: "a.example", limit: 2 });
  assert.equal(onlyA.length, 2);
  assert.ok(onlyA.every((l) => l.siteKey === "a.example"));
  const exported = JSON.parse(await log.exportJson());
  assert.equal(exported.schema, "askmi.transparency.activity-log.v1");
  assert.equal(exported.valuesInspected, false);
  assert.equal(exported.loads.length, RE.MAX_LOGGED_LOADS);
  await log.clear();
  assert.equal((await log.getLoads({})).length, 0);
  assert.equal(await log.isEnabled(), true, "clearing keeps the opt-in");
});

test("background records endpoint detail per tab and never while mode is loading or on-demand", () => {
  const bg = require("../background.js");
  const req = (tabId, url, extra = {}) => ({
    tabId,
    url,
    initiator: "https://shop.example",
    documentUrl: "https://shop.example/checkout?order=998877",
    type: "image",
    method: "GET",
    statusCode: 200,
    timeStamp: Date.now(),
    ...extra
  });

  bg.setCollectionModeForTest("loading");
  bg.recordRequest(req(901, "https://www.facebook.com/tr?id=1&ev=PageView"));
  assert.equal(bg.getTabEntry(901), undefined, "nothing recorded before the stored mode is known");

  bg.setCollectionModeForTest("on-demand");
  bg.recordRequest(req(902, "https://www.facebook.com/tr?id=1&ev=PageView"));
  assert.equal(bg.getTabEntry(902), undefined);

  bg.setCollectionModeForTest("continuous");
  bg.recordRequest(req(903, "https://www.facebook.com/tr?id=1&ev=PageView"));
  bg.recordRequest(req(903, "https://www.facebook.com/tr?id=1&ev=Purchase&cd[value]=9"));
  bg.recordRequest(req(903, "https://cdn.shop.example/app.js", { type: "script" }));
  const entry = bg.getTabEntry(903);
  assert.equal(entry.load.siteKey, "shop.example");
  assert.equal(entry.load.origin, "https://shop.example");
  const eps = RE.listEndpoints(entry.load);
  assert.equal(eps.length, 1, "first-party request is not logged");
  assert.equal(eps[0].count, 2);
  assert.deepEqual(eps[0].paramNames, ["cd[value]", "ev", "id"]);
  assert.equal(eps[0].known.id, "meta-pixel-event");
  const serialized = JSON.stringify(RE.serializePageLoad(entry.load));
  for (const leaked of ["998877", "checkout", "Purchase", "PageView"]) {
    assert.ok(!serialized.includes(leaked), `leaked ${leaked}`);
  }
});

test("pageIdentity keeps only site and origin of the visited page", () => {
  const { pageIdentity } = require("../background.js");
  assert.deepEqual(pageIdentity({ pageUrl: "https://www.shop.example/account/42?token=abc#x" }), {
    siteKey: "shop.example",
    origin: "https://www.shop.example"
  });
  assert.deepEqual(pageIdentity({ pageUrl: "chrome://settings" }), { siteKey: "unknown", origin: null });
});

test("activity log deletes loads older than the chosen retention, at write, read and on demand", async () => {
  const area = memoryArea();
  let clock = T0;
  const DAY = 24 * 60 * 60 * 1000;
  const log = RE.createActivityLog(area, { now: () => clock });
  await log.setEnabled(true, 1);
  assert.equal(await log.getRetentionDays(), 1);

  await log.upsertLoad(RE.serializePageLoad(RE.createPageLoad({ loadId: "old", startedAt: T0, siteKey: "a.example" })));
  clock = T0 + DAY / 2;
  await log.upsertLoad(RE.serializePageLoad(RE.createPageLoad({ loadId: "mid", startedAt: clock, siteKey: "a.example" })));
  let st = await log.status();
  assert.equal(st.count, 2);
  assert.equal(st.nextDeletionAt, T0 + DAY);

  clock = T0 + DAY + 1;
  assert.deepEqual((await log.getLoads({})).map((l) => l.loadId), ["mid"], "expired load is gone on read");
  assert.ok(!JSON.stringify(area.data).includes('"old"'), "and removed from storage, not just hidden");

  clock = T0 + 2 * DAY;
  await log.upsertLoad(RE.serializePageLoad(RE.createPageLoad({ loadId: "new", startedAt: clock, siteKey: "a.example" })));
  assert.deepEqual((await log.getLoads({})).map((l) => l.loadId), ["new"]);

  await log.setRetentionDays(30);
  assert.equal(await log.getRetentionDays(), 30);
  await log.setRetentionDays(999);
  assert.equal(await log.getRetentionDays(), RE.DEFAULT_RETENTION_DAYS, "unknown choices fall back to the default");

  clock = T0 + 40 * DAY;
  const purged = await log.purgeExpired();
  assert.equal(purged.removed, 1, "with the 7-day default, a 38-day-old load is deleted");
  st = await log.status();
  assert.equal(st.count, 0);
  assert.ok(!(RE.LOG_KEY in area.data), "an empty log leaves no key behind");

  await log.setEnabled(false);
  assert.deepEqual(area.data, {}, "switching off removes the log, the flag and the retention");
});

test("every storage key used in the code is documented in the storage inventory", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { STORAGE_INVENTORY, describeStored } = require("../storage-inventory.js");
  const documented = new Set(STORAGE_INVENTORY.map((e) => e.key));
  const files = readdirSync(new URL("..", import.meta.url)).filter((f) => f.endsWith(".js"));
  const used = new Set();
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    for (const m of src.matchAll(/["'`](mitch_[a-z0-9_]+)["'`]/g)) used.add(m[1]);
  }
  assert.ok(used.size >= 8);
  for (const key of used) assert.ok(documented.has(key), `undocumented storage key in code: ${key}`);
  for (const e of STORAGE_INVENTORY) {
    assert.ok(e.purpose.de && e.purpose.en && e.contains.de && e.contains.en && e.lifetime.de && e.lifetime.en, e.key);
  }
  const rows = describeStored({ mitch_collection_mode: "on-demand", sneaky_key: "x" }, "extension");
  assert.equal(rows[0].key, "sneaky_key");
  assert.equal(rows[0].documented, false, "unknown keys are shown first and flagged");
  assert.equal(rows[1].documented, true);
});
