# RC scope freeze and reuse decisions

**Status:** Scope proposed; D1–D3 decided 2026-11-23 · **Baseline:** main `28b0d53fafe1564abb7e5ec39085e588fd76863b` · **Date:** 2026-11-23
**Builds on:** [RC_SCOPE_AND_ROADMAP_2026.md](RC_SCOPE_AND_ROADMAP_2026.md), [RC_DECISION_DRAFTS.md](RC_DECISION_DRAFTS.md) · Refs #28 #29 #30 #32 #33 #34

Issue #20 (v0.4 programme) is closed and its gates G0–G4 were verified with Node-based tests. This document records what is still missing for an **experimental release candidate** and freezes what the RC contains. It does not pass any gate.

## 1. Baseline (checked 2026-11-23)

| Item | Status | Evidence |
|---|---|---|
| Unit/contract tests | Pass, 45/45, Node 22.23.5 | `npm test` on `28b0d53` |
| Release archive integrity | Pass | `npm run release:verify` → `v0.3.0+tree.1f64628e8506`, `zipSha256=ac893e3a…f0a5` |
| CI on HEAD | Pass (4 checks) | GitHub check runs on `28b0d53` |
| Version labels | **Inconsistent** | manifest/package/archive = 0.3.0; merged content includes v0.5/v0.6 features (#26, #27); #20 cites outdated revision `…ae04293aee26` |
| Real-browser behaviour | **Not evidenced** | No browser harness; all tests run in Node |
| Permission/CSP claims | **Defect** | `connect-src 'none'` is claimed in 9 places since `d33cbd2` but `manifest.json` has no CSP in any revision; no network calls exist in shipped JS. The local CSP change from #29 was not found. See [#29 finding](https://github.com/Late-bloomer420/miTch-Transparency-Layer/issues/29#issuecomment-7097655468). |
| Accessibility/user comprehension | **Not evidenced** | No keyboard, screen-reader or participant records |
| Domain boundaries | **Known defect** | See §4.2: current suffix subset merges distinct tenants |

## 2. RC scope

**In scope (frozen feature set):** everything merged on `main` at `28b0d53` — Surface Receipt v1 and exports, Surface Score bounds, observer and permission model, DE/EN UI, local comparison and opt-in timeline, schema/validator/CLI/diff, advisory Proof Bridge, v0.5 standards mapping and GPC/Digital-Credentials observation, v0.6 offline rulepack and probes.

**Allowed changes until RC:** only changes required to pass a gate in §3 — defect fixes, the PSL replacement (#33), tests, documentation, version and notices. No new detection features, rules or UI surfaces.

**Out of scope:** #31 vision work (exploration only), wallet/miTch #220 integration, profile import, any central collection or reporting, risk or verifier scores, Chrome Web Store publication, Firefox/Safari builds.

**Distribution:** unpacked/side-loaded experimental build with archive, hash and notes. Not a store release, audit or certification.

## 3. Acceptance criteria (all required for "go")

| Gate | Pass when | Blocks RC |
|---|---|---|
| #28 Browser baseline | Playwright run in bundled Chromium with an ephemeral profile on the frozen commit covers: popup opens; restricted pages handled; continuous and on-demand mode; dynamic form, delayed request and unavailable-collector fixtures served from a local server. Log records browser version, commit and command. Observed-vs-expected table includes blind spots. | Yes |
| #29 Privacy truth | With synthetic values (form input, cookie, storage, URL query/fragment), no value appears in receipts, exports or network traffic from extension contexts. Permission ADR states that on-demand mode does not revoke host permissions. Every open privacy issue is listed as blocker or scoped limitation. | Yes |
| #33 Domain accuracy | ADR accepted; tldts adapter merged in a separate PR; fixture set covers ICANN multi-label, private suffixes, wildcard/exception, IDN, IPv4/IPv6, localhost, invalid hosts; receipt-count changes documented. | Yes |
| #34 Evidence semantics | Negative fixtures show: limited scan never renders clean; no output states sale, legal violation or compliance; GPC is described as a signal. Dataset sources have recorded licence and attribution. | Yes |
| #30 Access & comprehension | Keyboard and screen-reader pass in DE and EN for scan, detail, export, deletion with no unresolved critical barrier. Participant tasks with ≥3 people on synthetic pages. | Yes — see open decision D2 |
| #32 Release | One version decision (D1) applied to manifest, package, notes; all checks green on the frozen SHA; deterministic archive and hash; clean-profile install → scan → export → removal recorded; known limitations, notices and rollback published; go/no-go written. | Yes |

**Freeze rule:** the RC is one commit. Any code change after browser evidence is recorded invalidates that evidence for the affected gate; it must be re-run on the new SHA.

**Target:** go/no-go 2026-12-16, buffer to year end. The date follows evidence, not the reverse.

## 4. Reuse decisions

Criteria: maintenance, licence compatibility with Apache-2.0, privacy (no network, no telemetry in shipped code), offline behaviour, fit to a gate. Checked 2026-11-23 via npm registry and public sources.

### 4.1 Playwright — **adopt (dev/test only)**

- `@playwright/test` 1.65.1, Apache-2.0, published 2026-11-23. Not shipped in the extension.
- Use `chromium.launchPersistentContext('', …)` with the **bundled Chromium** (`channel: 'chromium'`) and `--load-extension`. Chrome/Edge-branded builds no longer allow side-loading via flags, so evidence names Chromium, not Chrome.
- Ephemeral profile only; local fixture server; no personal profile or credentials.
- Limits: needs a one-time browser download (cache in CI); service-worker suspend behaviour must be tested explicitly; results are Chromium-specific.
- Serves #28, #29, #32 (clean-profile install) and partly #30 (automated a11y checks).

### 4.2 tldts — **adopt (bundled, pinned, behind adapter)**

- tldts 7.5.5, MIT, last published 2026-11-19; regular PSL updates. PSL is embedded: no network access at runtime, works offline. Minified ESM build ≈132 KB.
- Synthetic comparison against current `getRegistrableDomain` (22 hosts): **8 differ**.
  - Tenant conflation in current code (privacy-relevant: a third party can be counted as first party): `foo.s3.amazonaws.com → amazonaws.com`, `x.blogspot.com → blogspot.com`, `x.y.myshopify.com → myshopify.com`, `a.b.c.appspot.com → appspot.com`.
  - Wildcard/exception rules missing: `*.kawasaki.jp`, `!city.kawasaki.jp`.
  - IPs: tldts `getDomain` returns `null`; current code returns the address. The adapter must keep the existing IP/localhost handling.
- Use `allowPrivateDomains: true`. Update duty: version bumps are reviewed changes with fixture diffs; record PSL version in release notes.
- Implementation in a separate PR after the #33 ADR is accepted.

### 4.3 Lighthouse / PSAT — **PSAT: defer · Lighthouse: learn from**

- Google retired most Privacy Sandbox technologies in October 2025 and moved away from the brand. PSAT is built around third-party-cookie deprecation in Chrome, which is no longer planned, so its premise does not fit this RC. Repository maintenance status could not be verified from this session (not evidenced).
- Lighthouse 13.6.0 (Apache-2.0) is a page auditor, not an extension auditor. Its accessibility audits are axe-core based. For #30, run axe-core directly against the popup in the Playwright harness rather than add Lighthouse. Automated checks complement, never replace, keyboard, screen-reader and participant evidence.
- Learn from: PSAT's cookie classification and explanation patterns for user-facing wording in #34.

### 4.4 Privacy Badger — **learn from, no code or data reuse**

- Licensed GPLv3+. Copying code or lists (e.g. the yellowlist) into this Apache-2.0 extension is not possible without relicensing, and would import its maintenance and rights questions (#34).
- Learn from: (a) yellowlist idea — distinguishing "functionally needed third party" from "tracking-capable"; (b) EFF's published attacks on locally learned heuristics, which apply to our opt-in local timeline and should enter the #29 threat review; (c) its permission explanation in store listings.
- Optional: use an installed Privacy Badger as a behavioural comparison in a manual session, recorded as observation, not as ground truth.

### 4.5 Third-party privacy test pages — **build own synthetic pages**

External test pages change without notice and may themselves track testers. Synthetic pages live in `fixtures/pages/` (`shop.html`, `plain.html`, `third-party.js`): served from `localhost`, the third-party script loads from `127.0.0.1`, which is a different site. They are shared by user tests (#30) and the browser harness (#28).

## 5. Decisions

- **D1 — Version (#32): decided 2026-11-23.** The RC is `0.6.0-rc.1`. See §6.
- **D2 — Participant test (#30): decided 2026-11-23.** Hard blocker. At least 3 moderated sessions on the RC candidate; recruitment starts now. Procedure: [USER_TEST_KIT_DE.md](USER_TEST_KIT_DE.md). If fewer than 3 people can be found, #30 is blocked and the RC is no-go.
- **D3 — CSP (#29): resolved as defect.** Local change not found. One fix PR adds the manifest CSP, rewords the 9 claims to what is enforced (extension pages only, not content scripts) and adds a consistency test. Must merge before counted user tests, because it changes UI text.

## 6. Version naming

Every artifact names exactly one of these, so it is always clear where we are:

| Name | Meaning | Where it appears |
|---|---|---|
| `0.3.0` | Last labelled build; content up to v0.4 programme | current manifest, package, archive (historical) |
| "v0.4 programme", "v0.5", "v0.6" | Feature batches of PRs #23–#27, **not releases** | issue/PR titles only |
| `0.6.0-rc.1-dev` | Work towards the RC on `main` after the version PR | manifest `version_name`; `version: 0.6.0` |
| `0.6.0-rc.1` | Frozen RC commit after go | manifest `version_name`, git tag `v0.6.0-rc.1`, archive name, release notes |
| `0.6.0-rc.2` … | Next candidate if rc.1 is no-go or needs a fix | same as above |
| `v0.6.0-rc.1+tree.<hash>` | Exact build identity (existing mechanism) | `build-meta.js`, release manifest, every receipt |

Rules: Chrome's `version` field takes integers only, so the label lives in `version_name`. A tag is set only on the frozen SHA after go. Gate evidence always cites `version_name` plus commit SHA. The version PR (part of #32) updates manifest, package, `build-meta.js` and rebuilds the archive in one change.
