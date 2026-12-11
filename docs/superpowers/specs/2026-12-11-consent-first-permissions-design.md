# Consent-first permissions: ask when needed, never in bulk

**Status:** Draft for maintainer approval · **Date:** 2026-12-11 · **Refs:** #17, #29, #30, #37, #38
**Decision (maintainer, 2026-12-11):** approach A — staged consent. "When something is needed, we ask then, not upfront for everything."

## 1. Intent

Nothing is switched on, requested or stored without the user knowing and explicitly agreeing. Today it is the other way round: Chrome asks once at install for access to all websites, and observation starts at once in the background. After this change, the extension installs with no permission warning, does nothing until clicked, and asks for each further capability at the moment the user wants it, with a plain explanation of what is read and what never is. Every grant can be taken back in the popup, and taking it back really returns the permission to Chrome.

Success: a first-time user can (a) inspect one page without granting anything that persists, (b) see before each grant exactly what changes, and (c) see at any time which capabilities are on and turn each off.

## 2. Goals, non-goals, anti-goals

**Goals**
- No install-time permission warning.
- Each capability tied to one user action and one Chrome permission dialog.
- Popup always shows the current grants, read from Chrome, not from our own flag.
- Revoking a stage removes its permissions and its stored data.

**Non-goals**
- Per-site grants (Chrome already offers "on specific sites" in its own menu; we follow whatever Chrome reports).
- New detection features.

**Anti-goals (failure even if it works)**
- Asking for everything in one dialog "to get it over with".
- A capability that silently stays on after the user turned it off.
- Wording that suggests more coverage than the current stage provides.
- Existing installs keeping background observation after the update without the user having seen the new choice.

## 3. Stages

| Stage | Turned on by | Chrome permissions | What works | What is missing (said in the UI) |
|---|---|---|---|---|
| **0 — Inspect on click** (default after install) | Clicking the toolbar icon | `activeTab`, `scripting` (both required, no install warning) | On click: page structure, form metadata, storage key counts, permission states, resources already loaded (`performance` entries), CSP. Scripts are injected into this tab only. Nothing stored. | Anything before the click; request details (method, status); cookies (until the cookie grant); background badge. |
| **0b — Count cookies** | "Allow" next to the cookie row | optional `cookies` | Cookie count and first/third-party split for the inspected page, using activeTab's temporary host access. | — |
| **1 — Continuous observation** | Switch "Observe pages from the moment they load" | optional host `http://*/*`, `https://*/*`, optional `webRequest` | Content scripts (incl. MAIN-world observer) registered at `document_start` via `chrome.scripting.registerContentScripts`; per-request details (#37); badge. | Requests from service workers or other extensions; what servers do. |
| **2 — Activity log** | Switch "Record every page load locally" (needs stage 1) | optional `storage` | Per-load log with retention 1/7/30 days (#37). | — |

The collection mode select ("continuous / on-demand") is replaced by the stage 1 switch: continuous observation *is* the granted host permission. Chrome persists that state, so no own mode flag is needed and a service-worker restart cannot drift from the user's choice.

Popup web storage needs no Chrome permission but follows the same rule: the language is stored only when the user changes it, before/after snapshots stay opt-in, and both are listed under "Stored on this device" (#37).

`tabs` is dropped: host permissions (stage 1) or `activeTab` (stage 0) already expose the URL of the tabs we may inspect, and `tabs.sendMessage` needs no permission.

## 4. Flow per grant

1. The user flips a switch or presses "Allow".
2. The popup shows a short panel before Chrome's dialog: what this lets the extension read, what it never reads, where data stays, how to undo it. Buttons: "Continue to Chrome's question" / "Cancel".
3. "Continue" calls `chrome.permissions.request` inside that click handler (required by Chrome).
4. Declined: the switch flips back; nothing else changes.
5. Granted: the background reacts to `chrome.permissions.onAdded` (register content scripts, start recording). It also reacts to grants and revocations made in `chrome://extensions` or Chrome's site-access menu.
6. Turning a switch off calls `chrome.permissions.remove`, unregisters content scripts, clears in-memory tab data; stage 2 off also deletes the log.

## 5. Existing installs (update path)

Chrome's documentation does not say what happens when a permission moves from required to optional. To stay safe regardless: on `runtime.onInstalled` with reason `update`, the background removes the optional permissions (`chrome.permissions.remove`) and sets nothing on. The next popup opening shows a one-time note: "Background observation is now off until you switch it on. Nothing was deleted except in-memory data." *(Builder's call: if `remove` from `onInstalled` is refused without a gesture, the note asks the user to confirm and offers the switch.)*

## 6. Honesty in the receipt and UI

- The scan banner and receipt `collector.mode` state the stage: `on-click` or `continuous`. On-click receipts are `limited` with the missing checks listed as unavailable, never as "not observed".
- The popup header shows the active stages as chips (e.g. "Inspect on click · Cookies"), each linking to its switch.
- Permission explanations (DE/EN) list each permission with the stage that asks for it.
- `PERMISSION_MODEL.md` §2–4 rewritten; the `optional_host_permissions` assessment of #17 is superseded by this design, with the known cost (no early observation without stage 1) stated.

## 7. Approaches considered

- **A — staged consent (chosen).** Each capability asked for when used. Cost: stage 0 sees less; more UI states.
- **B — one consent on first open.** Simpler, but bundles all permissions into one decision; rejected by the maintainer.
- **Keep install-time permissions, explain better.** Does not meet "nothing without explicit consent"; rejected.

## 8. Testing

- **Unit:** a pure module maps granted permissions → stage, capabilities, UI state and receipt limits; tests for every combination, including "host granted but webRequest not" (Chrome site-access menu).
- **Background (mocked `chrome`):** `onAdded`/`onRemoved` register/unregister scripts; nothing recorded without the host grant; update path removes optional permissions; stage 2 off deletes the log.
- **Browser (Playwright, bundled Chromium):** stage 0 build loads with no host access and inspects one page after injection; a test build with the optional permissions pre-granted covers stage 1/2 behaviour. Chrome's own permission dialog cannot be driven headless; it is checked by hand and recorded.
- **Static:** manifest has no required host permissions and no `tabs`; every optional permission has an explanation and a stage.

## 9. Order of work

Builds on #38 (CSP) and #37 (request details, activity log). Both should be merged first, so this lands as one reviewable PR on top.

## 10. Left to the builder

Exact copy of the pre-dialog panels (kept short, reviewed in the user test #30), layout of the stage chips, how stage 0 avoids double injection on repeated clicks.
