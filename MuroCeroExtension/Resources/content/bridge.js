/*
 * MuroCero — isolated-world bridge (runs at document_start, top frame only).
 *
 * The page-context script (anti-detect.js) cannot use extension APIs. This
 * bridge fetches the user's settings and a short list of cosmetic selectors
 * from the background worker, sends the settings to the page script and
 * batches tiny, anonymous counters. No page data is sent anywhere.
 */
(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;
  if (!api?.runtime?.sendMessage) return;

  const MAIN_SOURCE = "murocero-main";
  const BRIDGE_SOURCE = "murocero-bridge";
  let extensionCategory = "general";
  const styleAttr = () => `data-mc-style-${extensionCategory}`;
  const WALL_STYLE_ATTR = "data-mc-wall-style";
  const WALL_SELECTORS = [
    '[id*="adblock-wall" i]',
    '[class*="adblock-wall" i]',
    '[id*="adblock-modal" i]',
    '[class*="adblock-modal" i]',
    '[id*="adblock-overlay" i]',
    '[class*="adblock-overlay" i]',
    '[id*="anti-adblock" i]',
    '[class*="anti-adblock" i]',
    '[id*="antiadblock" i]',
    '[class*="antiadblock" i]',
    '[id*="ad-blocker" i]',
    '[class*="ad-blocker" i]',
    '[id*="ad_blocker" i]',
    '[class*="ad_blocker" i]',
    '[id*="adblocking" i]',
    '[class*="adblocking" i]',
    '[id*="adblock-detect" i]',
    '[class*="adblock-detect" i]',
    '[id*="adblock-notice" i]',
    '[class*="adblock-notice" i]',
    '[id*="adblock-warning" i]',
    '[class*="adblock-warning" i]',
    '[id*="adblock-dialog" i]',
    '[class*="adblock-dialog" i]',
    '[id*="adb-modal" i]',
    '[class*="adb-modal" i]',
    '[class*="adblocker-modal" i]',
    '[id*="adblocker-modal" i]',
    '[class*="adblocker-detected" i]',
    '[id*="adblocker-detected" i]',
    "[data-adblock-wall]",
    "[data-adblock-detected]",
  ];
  // Cosmetic group ids come from the rules index (general, other, custom,
  // privacy, social, security, plus). Map each one to its real counter.
  const CATEGORY_TELEMETRY = {
    general: "blockedAds",
    custom: "blockedAds",
    plus: "blockedAds",
    other: "blockedAnnoyances",
    privacy: "blockedTrackers",
    social: "blockedSocial",
    security: "blockedMalicious",
  };
  const pending = {
    wallsRemoved: 0,
    scrollRestored: 0,
    blockedAds: 0,
    blockedTrackers: 0,
    blockedMalicious: 0,
    blockedSocial: 0,
    blockedAnnoyances: 0,
  };
  const countedBlocked = new WeakSet();
  let flushTimer = null;
  let countTimer = null;
  let appliedCss = "";
  let lastSelectors = [];
  let lastGroups = [];
  let currentConfig = { bypassEnabled: true, removeModals: true };

  function send(message) {
    try {
      const result = api.runtime.sendMessage(message);
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch (_error) {
      // The extension was reloaded or disabled; nothing else to do.
    }
  }

  function flushTelemetry() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    const stats = {};
    let total = 0;
    for (const key of Object.keys(pending)) {
      if (pending[key] > 0) {
        stats[key] = pending[key];
        pending[key] = 0;
        total += stats[key];
      }
    }
    if (!total) return;
    send({ type: "telemetry", stats });
  }

  function queuePending(key, amount = 1) {
    if (!Object.prototype.hasOwnProperty.call(pending, key)) return;
    pending[key] += Math.max(0, Number(amount) || 0);
    if (!flushTimer) flushTimer = setTimeout(flushTelemetry, 1_600);
  }

  function queueTelemetry(kind) {
    if (kind !== "wallsRemoved" && kind !== "scrollRestored" && kind !== "blockedAds") return;
    // The userscript lives once in the page and posts every event to all six
    // bridges. Only General may count them, or each event would be counted
    // six times after the app sums the extensions.
    if (extensionCategory !== "general") return;
    queuePending(kind, 1);
  }

  function applyWallCss() {
    // Only the General extension carries the anti-detect userscript. Other
    // extensions must not inject the wall CSS a second time.
    if (extensionCategory !== "general") return;
    const enabled = currentConfig.bypassEnabled !== false && currentConfig.removeModals !== false;
    const host = document.head || document.documentElement;
    if (!host) return;
    try {
      let style = document.querySelector(`style[${WALL_STYLE_ATTR}]`);
      if (!enabled) {
        if (style) style.remove();
        return;
      }
      if (!style) {
        style = document.createElement("style");
        style.setAttribute(WALL_STYLE_ATTR, "wall");
        host.appendChild(style);
      }
      // Split into small groups so one selector Safari does not understand
      // cannot drop every anti-adblock cosmetic rule.
      const chunks = [];
      for (let index = 0; index < WALL_SELECTORS.length; index += 16) {
        chunks.push(`${WALL_SELECTORS.slice(index, index + 16).join(",")}{display:none !important;visibility:hidden !important;pointer-events:none !important;}`);
      }
      const css = chunks.join("\n");
      if (style.textContent !== css) style.textContent = css;
    } catch (_error) {
      // Non-fatal: the userscript still removes the wall.
    }
  }

  function countBlockedNow() {
    if (!lastGroups.length) return;
    const found = {};
    let pendingTotal = 0;
    for (const group of lastGroups) {
      const key = CATEGORY_TELEMETRY[group.category];
      if (!key || !Array.isArray(group.selectors) || !group.selectors.length) continue;
      let nodes;
      try {
        nodes = document.querySelectorAll(group.selectors.join(","));
      } catch (_error) {
        continue;
      }
      let added = 0;
      const limit = Math.min(nodes.length, 120);
      for (let index = 0; index < limit; index += 1) {
        const node = nodes[index];
        if (!node || countedBlocked.has(node)) continue;
        countedBlocked.add(node);
        added += 1;
      }
      if (added) {
        found[key] = (found[key] || 0) + added;
        pendingTotal += added;
      }
    }
    if (!pendingTotal) return;
    for (const [key, amount] of Object.entries(found)) queuePending(key, amount);
  }

  function scheduleCount(delay = 400) {
    if (countTimer) clearTimeout(countTimer);
    countTimer = setTimeout(() => {
      countTimer = null;
      countBlockedNow();
    }, delay);
  }

  function applyCosmetic(selectors) {
    const list = Array.isArray(selectors) ? selectors : [];
    // Small chunks keep one unsupported selector from invalidating every rule
    // in the stylesheet on Safari.
    const rules = [];
    for (let index = 0; index < list.length; index += 200) {
      rules.push(`${list.slice(index, index + 200).join(",")}{display:none !important;}`);
    }
    const css = rules.join("\n");
    if (css === appliedCss) return;

    const host = document.head || document.documentElement;
    if (!host && css) {
      // Too early: the DOM root does not exist yet. Try again on DOM ready.
      return;
    }
    appliedCss = css;

    try {
      const attr = styleAttr();
      let style = document.querySelector(`style[${attr}]`);
      if (!style) {
        if (!css) return;
        style = document.createElement("style");
        style.setAttribute(attr, extensionCategory);
        host.appendChild(style);
      }
      style.textContent = css;
    } catch (_error) {
      appliedCss = "";
    }
  }

  function reapplyCosmetic() {
    if (lastSelectors.length) applyCosmetic(lastSelectors);
    applyWallCss();
    if (document.readyState !== "loading") scheduleCount(350);
  }

  async function loadConfig() {
    let response;
    try {
      response = await api.runtime.sendMessage({ type: "getConfig", hostname: location.hostname });
    } catch (_error) {
      return;
    }
    if (!response || !response.ok) return;

    const config = response.config || {};
    extensionCategory = typeof response.extensionCategory === "string" && response.extensionCategory ? response.extensionCategory : "general";
    currentConfig = {
      bypassEnabled: config.bypassEnabled !== false,
      removeModals: config.removeModals !== false,
    };
    const payload = {
      source: BRIDGE_SOURCE,
      type: "config",
      config: {
        bypassEnabled: config.bypassEnabled !== false,
        bypassAdvanced: config.bypassAdvanced === true,
        removeModals: config.removeModals !== false,
        restoreScroll: config.restoreScroll !== false,
        countCleaned: config.countCleaned !== false,
        plusActive: config.plusActive === true,
        viewMode: config.viewMode === "mobile" || config.viewMode === "desktop" ? config.viewMode : "auto",
        adSelectors: Array.isArray(response.cosmeticDynamic) ? response.cosmeticDynamic : [],
      },
    };
    try {
      window.postMessage(payload, "*");
    } catch (_error) {
      // Ignore postMessage failures on detached pages.
    }
    lastSelectors = Array.isArray(response.cosmetic) ? response.cosmetic : [];
    lastGroups = Array.isArray(response.cosmeticGroups) ? response.cosmeticGroups : [];
    applyCosmetic(lastSelectors);
    applyWallCss();
    if (document.readyState !== "loading") scheduleCount(350);
  }

  window.addEventListener(
    "message",
    (event) => {
      if (event.source !== window || !event.data || event.data.source !== MAIN_SOURCE) return;
      if (event.data.type === "telemetry") queueTelemetry(event.data.kind);
      else if (event.data.type === "flush") flushTelemetry();
    },
    false,
  );

  // Keep each extension heartbeat fresh while the page is visible, so the app
  // can tell when a category stops running in Safari.
  setInterval(() => {
    if (document.visibilityState === "visible") send({ type: "heartbeat" });
  }, 60_000);

  window.addEventListener("pagehide", flushTelemetry, true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushTelemetry();
  });

  // Cosmetic CSS can only be injected once the DOM root exists. At
  // document_start it normally does, but Safari can call us very early.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", reapplyCosmetic, { once: true });
  }
  window.addEventListener("load", () => {
    applyWallCss();
    scheduleCount(300);
    setTimeout(() => scheduleCount(0), 1_800);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && lastGroups.length) scheduleCount(500);
  });
  void loadConfig();
})();
