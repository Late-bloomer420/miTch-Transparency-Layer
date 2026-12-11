# Privacy Policy for miTch Transparency Layer

miTch Transparency Layer is a browser extension that helps users understand browser-visible website behavior.

## Data Processing

The extension analyzes information that is visible inside the user's browser, including:

- current website domain and page title
- cookies associated with the current website
- localStorage and sessionStorage usage
- browser-visible network requests to other websites: host, kind of request, method, path (with identifier-like parts masked), the names of query parameters (never their values), status and timing
- browser permission states
- fingerprinting-related browser surfaces such as Canvas, WebGL, AudioContext, WebRTC, and Content Security Policy (CSP) `eval()` status
- form input attribute metadata (`name`, `id`, `autocomplete`, `placeholder`, `aria-label`, `type`) to display local data-minimization hints and AskMI Proof Bridge minimal-claim suggestions — the extension **never** reads, inspects, or stores values typed into form fields

## Local Processing Only

All analysis — including the AskMI Visibility Layer and Proof Bridge (v0.3) — is performed 100% locally in the user's browser.

miTch Transparency Layer does not operate a backend server, does not create user accounts, and does not transmit analyzed data or proof suggestions to the developer, to any remote wallet/verifier, or to any third party. Copying a report or proof suggestion writes only to the user's local clipboard when explicitly clicked by the user.

## Optional Activity Log

The activity log is off by default. If you switch it on, the extension stores each page load on your device (`chrome.storage.local`): the site's domain and origin (no page path or query) and the request details listed above, with a timestamp. This is a browsing history kept only on your device. You choose how long each page load is kept: 1, 7 (default) or 30 days. Older loads are deleted automatically, and at most 300 are kept. Switching the log off deletes it, and "Delete log" deletes it at any time.

## What Is Stored and How to See It

The extension has no server and sends nothing. The popup section "Stored on this device" lists every value the extension keeps, read live from the browser's storage, with its purpose and lifetime, shows the raw stored data, and has a "Delete everything" button. Besides the optional activity log, the extension stores your observation mode, the popup language, and the on/off state of optional features you switched on (and their before/after snapshots, if you use them).

## No Sale or Sharing of Data

miTch Transparency Layer does not sell, share, or transfer user data to third parties.

## No Remote Code

The extension does not use remote code. All extension code is packaged with the extension.

## Limitations

miTch Transparency Layer only reports browser-visible behavior and technical capability. It does not claim what a website stores on its servers, how long data is retained, whether data is sold, or whether internal profiling occurs.

## Contact

For questions, contact the publisher through the Chrome Web Store listing or the linked GitHub repository.
