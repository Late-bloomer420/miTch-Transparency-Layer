import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const manifest = JSON.parse(read("manifest.json"));

function shippedScripts() {
  const files = new Set([manifest.background.service_worker]);
  for (const cs of manifest.content_scripts || []) for (const f of cs.js || []) files.add(f);
  for (const m of read(manifest.action.default_popup).matchAll(/<script src="([^"]+)"/g)) files.add(m[1]);
  for (const m of read(manifest.background.service_worker).matchAll(/importScripts\(([^)]*)\)/g)) {
    for (const f of m[1].matchAll(/"([^"]+\.js)"/g)) files.add(f[1]);
  }
  return Array.from(files);
}

test("#29 — the manifest CSP blocks network connections from extension pages", () => {
  const csp = manifest.content_security_policy && manifest.content_security_policy.extension_pages;
  assert.ok(csp, "manifest.content_security_policy.extension_pages is missing");
  const directives = Object.fromEntries(
    csp.split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k, v])
  );
  assert.deepEqual(directives["connect-src"], ["'none'"]);
  assert.deepEqual(directives["script-src"], ["'self'"]);
});

test("#29 — no shipped script contains a network API call (content scripts are outside the CSP)", () => {
  const banned = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bsendBeacon\s*\(/, /\bnew\s+WebSocket\b/, /\bnew\s+EventSource\b/, /\bRTCPeerConnection\s*\(/];
  for (const file of shippedScripts()) {
    const src = read(file)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'])\/\/.*$/gm, "$1");
    for (const re of banned) {
      // page-observer.js wraps page APIs to observe them; it must not call them for its own traffic.
      if (file === "page-observer.js" && /RTCPeerConnection/.test(re.source)) continue;
      assert.ok(!re.test(src), `${file} contains ${re}`);
    }
  }
});

test("#29 — every claim of connect-src 'none' is backed by the manifest", () => {
  const claimFiles = ["popup.html", "popup.js", "i18n.js", "README.md", "rules/known-surfaces.v1.json", "docs/ECOSYSTEM_ROLE_AND_BOUNDARIES.md"];
  const csp = manifest.content_security_policy.extension_pages;
  for (const f of claimFiles) {
    const text = read(f);
    if (text.includes("connect-src 'none'")) assert.match(csp, /connect-src 'none'/, f);
    assert.ok(!/Netzwerk-Egress: blockiert|Network egress: blocked/.test(text), `${f} still claims a blanket egress block`);
  }
});
