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
  const STYLE_ATTR = "data-mc-style";
  const pending = { wallsRemoved: 0, scrollRestored: 0 };
  let flushTimer = null;
  let appliedCss = "";
  let lastSelectors = [];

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
    if (!pending.wallsRemoved && !pending.scrollRestored) return;
    const stats = { wallsRemoved: pending.wallsRemoved, scrollRestored: pending.scrollRestored };
    pending.wallsRemoved = 0;
    pending.scrollRestored = 0;
    send({ type: "telemetry", stats });
  }

  function queueTelemetry(kind) {
    if (kind !== "wallsRemoved" && kind !== "scrollRestored") return;
    pending[kind] += 1;
    if (!flushTimer) flushTimer = setTimeout(flushTelemetry, 1_800);
  }

  function applyCosmetic(selectors) {
    const list = Array.isArray(selectors) ? selectors : [];
    const css = list.length ? `${list.join(",")}{display:none !important;}` : "";
    if (css === appliedCss) return;

    const host = document.head || document.documentElement;
    if (!host && css) {
      // Too early: the DOM root does not exist yet. Try again on DOM ready.
      return;
    }
    appliedCss = css;

    try {
      let style = document.querySelector(`style[${STYLE_ATTR}]`);
      if (!style) {
        if (!css) return;
        style = document.createElement("style");
        style.setAttribute(STYLE_ATTR, "cosmetic");
        host.appendChild(style);
      }
      style.textContent = css;
    } catch (_error) {
      appliedCss = "";
    }
  }

  function reapplyCosmetic() {
    if (lastSelectors.length) applyCosmetic(lastSelectors);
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
      },
    };
    try {
      window.postMessage(payload, "*");
    } catch (_error) {
      // Ignore postMessage failures on detached pages.
    }
    lastSelectors = Array.isArray(response.cosmetic) ? response.cosmetic : [];
    applyCosmetic(lastSelectors);
  }

  window.addEventListener(
    "message",
    (event) => {
      if (event.source !== window || !event.data || event.data.source !== MAIN_SOURCE) return;
      if (event.data.type === "telemetry") queueTelemetry(event.data.kind);
    },
    false,
  );

  window.addEventListener("pagehide", flushTelemetry, true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushTelemetry();
  });

  // Cosmetic CSS can only be injected once the DOM root exists. At
  // document_start it normally does, but Safari can call us very early.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", reapplyCosmetic, { once: true });
  }
  void loadConfig();
})();
