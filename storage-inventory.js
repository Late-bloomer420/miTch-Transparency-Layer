/**
 * Every value this extension may store, and nothing else.
 *
 * The popup shows this list next to what is actually stored. A stored key that
 * is missing here is shown as "undocumented". A test fails if the code uses a
 * storage key that is not listed here.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MitchStorageInventory = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_INVENTORY = Object.freeze([
    {
      key: "mitch_collection_mode",
      area: "extension",
      purpose: { en: "Your observation mode", de: "Ihr Beobachtungsmodus" },
      contains: { en: '"continuous" or "on-demand"', de: '"continuous" oder "on-demand"' },
      lifetime: { en: "Until you delete it", de: "Bis Sie es löschen" }
    },
    {
      key: "mitch_activity_log_enabled",
      area: "extension",
      purpose: { en: "Whether the activity log is on", de: "Ob die Aktivitätschronik an ist" },
      contains: { en: "true", de: "true" },
      lifetime: { en: "Removed when you switch the log off", de: "Wird beim Ausschalten der Chronik entfernt" }
    },
    {
      key: "mitch_activity_log_retention_days",
      area: "extension",
      purpose: { en: "How long the activity log keeps page loads", de: "Wie lange die Chronik Seitenaufrufe behält" },
      contains: { en: "1, 7 or 30 (days)", de: "1, 7 oder 30 (Tage)" },
      lifetime: { en: "Removed when you switch the log off", de: "Wird beim Ausschalten der Chronik entfernt" }
    },
    {
      key: "mitch_activity_log_v1",
      area: "extension",
      purpose: { en: "Activity log (opt-in)", de: "Aktivitätschronik (Opt-in)" },
      contains: {
        en: "Per page load: time, site and origin; per third-party request host, kind, method, masked path, parameter names, status, timing",
        de: "Pro Seitenaufruf: Zeit, Website und Origin; pro Drittanbieter-Anfrage Host, Art, Methode, maskierter Pfad, Parameternamen, Status, Zeitpunkt"
      },
      lifetime: {
        en: "Each load is deleted automatically after the period you chose (1, 7 or 30 days); max. 300 loads",
        de: "Jeder Aufruf wird nach dem gewählten Zeitraum (1, 7 oder 30 Tage) automatisch gelöscht; max. 300 Aufrufe"
      }
    },
    {
      key: "mitch_ui_locale",
      area: "popup",
      purpose: { en: "Popup language", de: "Sprache des Popups" },
      contains: { en: '"en" or "de"', de: '"en" oder "de"' },
      lifetime: { en: "Until you delete it", de: "Bis Sie es löschen" }
    },
    {
      key: "mitch_optin_timeline_enabled",
      area: "popup",
      purpose: { en: "Whether before/after snapshots are kept", de: "Ob Vorher/Nachher-Schnappschüsse behalten werden" },
      contains: { en: '"1"', de: '"1"' },
      lifetime: { en: "Removed when you switch it off", de: "Wird beim Ausschalten entfernt" }
    },
    {
      key: "mitch_optin_session_timeline_v1",
      area: "popup",
      purpose: { en: "Before/after snapshots (opt-in)", de: "Vorher/Nachher-Schnappschüsse (Opt-in)" },
      contains: {
        en: "Counts per snapshot: cookies, storage keys, third-party domains, fingerprinting signals; site, no page path",
        de: "Zählwerte pro Schnappschuss: Cookies, Speicherschlüssel, Drittanbieter-Domains, Fingerprinting-Signale; Website, kein Seitenpfad"
      },
      lifetime: { en: "Max. 20 snapshots; deleted when switched off", de: "Max. 20 Schnappschüsse; gelöscht beim Ausschalten" }
    },
    {
      key: "mitch_experimental_wallet_deeplink",
      area: "popup",
      purpose: { en: "Experimental wallet link switched on", de: "Experimenteller Wallet-Link eingeschaltet" },
      contains: { en: '"1"', de: '"1"' },
      lifetime: { en: "Removed when you switch it off", de: "Wird beim Ausschalten entfernt" }
    }
  ]);

  const BY_KEY = new Map(STORAGE_INVENTORY.map((e) => [e.key, e]));

  function sizeOf(value) {
    try {
      return new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value)).length;
    } catch {
      return 0;
    }
  }

  /**
   * Joins what is actually stored with the documented inventory.
   * `stored` maps key → value for one area.
   */
  function describeStored(stored, area) {
    const out = [];
    for (const [key, value] of Object.entries(stored || {})) {
      const doc = BY_KEY.get(key);
      out.push({
        key,
        area,
        documented: Boolean(doc && doc.area === area),
        entry: doc || null,
        bytes: sizeOf(value),
        loadCount:
          key === "mitch_activity_log_v1" && value && Array.isArray(value.loads) ? value.loads.length : null
      });
    }
    return out.sort((a, b) => Number(a.documented) - Number(b.documented) || a.key.localeCompare(b.key));
  }

  return Object.freeze({ STORAGE_INVENTORY, describeStored });
});
