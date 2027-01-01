/* MuroCero — app controller: state, native bridge, rendering and events. */

const STORAGE_KEY = "murocero.settings.v1";
const STATS_KEY = "murocero.stats.v1";
const AVAILABLE_LANGS = ["es", "en", "pt", "fr", "de"];
// FNV-1a hashes of the creator codes that unlock Plus for free. Dash, space and
// case differences do not matter. Codes are not written in plain text here.
const PLUS_CODE_HASHES = new Set([3440526151]); // Manuel
const DEFAULT_SETTINGS = {
  language: null,
  platform: null,
  theme: "auto",
  blockAds: true,
  blockTrackers: true,
  blockSocial: true,
  blockAnnoyances: true,
  blockCustom: true,
  blockSecurity: true,
  bypassEnabled: true,
  bypassAdvanced: true,
  removeModals: true,
  restoreScroll: true,
  countCleaned: true,
  askLanguageOnOpen: false,
  reduceMotion: false,
  tutorialDone: false,
  plusUnlocked: false,
  viewMode: "auto",
  migratedV2: false,
};

function loadLocalSettings() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch (_error) {
    stored = {};
  }
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  if (!AVAILABLE_LANGS.includes(merged.language)) merged.language = null;
  if (!["ios", "macos"].includes(merged.platform)) merged.platform = null;
  if (!["auto", "light", "dark"].includes(merged.theme)) merged.theme = "auto";
  if (!["auto", "mobile", "desktop"].includes(merged.viewMode)) merged.viewMode = "auto";
  return merged;
}

function loadCachedStats() {
  try {
    const stored = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch (_error) {
    return {};
  }
}

function saveCachedStats(stats) {
  if (!stats || typeof stats !== "object") return;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (_error) {}
}

function detectBrowserLanguage() {
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || "es"];
  for (const candidate of candidates) {
    const code = String(candidate).toLowerCase().split("-")[0];
    if (AVAILABLE_LANGS.includes(code)) return code;
  }
  return "es";
}

function guessPlatform() {
  const ua = `${navigator.platform || ""} ${navigator.userAgent || ""}`;
  return /iPhone|iPad|iPod/i.test(ua) ? "iOS" : "macOS";
}

let settings = loadLocalSettings();
let settingsDirtyAt = 0;
// One-time v2 migration: settings carried over from v1 keep the language menu
// appearing on every launch. Ask once on first run only, unless the user later
// turns "Preguntar idioma al abrir" back on.
const needsV2Migration = settings.migratedV2 !== true;
if (needsV2Migration) settings = { ...settings, askLanguageOnOpen: false, migratedV2: true };

const ui = {
  sheet: settings.language ? null : "language",
  langStep: "language",
  langDraft: settings.language || detectBrowserLanguage(),
  platformDraft: settings.platform || (guessPlatform() === "iOS" ? "ios" : "macos"),
  tutorialStep: 0,
  tutorialPlatform: guessPlatform(),
  platformTouched: false,
  openingSettings: false,
  dnsBusy: false,
  dnsDownloadBusy: false,
  savingSettings: 0,
  settingsSyncPending: false,
  settingsRetryAt: 0,
  checkingDns: false,
  reloadingFilters: false,
  restoring: false,
  restoreFeedback: null,
  codeFeedback: null,
  cachedStats: loadCachedStats(),
  pollTimer: null,
  lastLiveKey: "",
  toastTimer: null,
  lastTutorialStep: -1,
  native: {
    available: false,
    platform: "web",
    isPlus: false,
    productAvailable: false,
    productPrice: "",
    extensionEnabled: null,
    extensions: {},
    dnsActive: null,
    dnsManaged: false,
    extensionLastActive: 0,
    stats: {},
    fallback: false,
  },
};

const Native = {
  available: false,
  sequence: 0,
  pending: new Map(),
  call(action, payload = {}, timeoutMs = 8000) {
    if (!this.available || !window.webkit?.messageHandlers?.murocero) {
      return Promise.resolve({ ok: false, unavailable: true });
    }
    return new Promise((resolve) => {
      const id = String(++this.sequence);
      // Never leave a button stuck if the native side does not answer.
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) resolve({ ok: false, timeout: true });
      }, timeoutMs);
      this.pending.set(id, (response) => {
        clearTimeout(timer);
        resolve(response);
      });
      try {
        window.webkit.messageHandlers.murocero.postMessage({ id, action, ...payload });
      } catch (_error) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve({ ok: false, unavailable: true });
      }
    });
  },
};

function activeLanguage() {
  const candidate = ui.sheet === "language" ? ui.langDraft : settings.language || ui.langDraft || "es";
  return AVAILABLE_LANGS.includes(candidate) ? candidate : "es";
}

function formatTemplate(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (match, key) => (vars[key] !== undefined ? vars[key] : match));
}

function t(key, vars = {}) {
  const locales = globalThis.MUROCERO_LOCALES || {};
  const language = activeLanguage();
  const value = locales[language]?.[key] ?? locales.es?.[key] ?? locales.en?.[key] ?? key;
  return formatTemplate(value, vars);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function localeCode() {
  return { es: "es-ES", en: "en-US", pt: "pt-PT", fr: "fr-FR", de: "de-DE" }[activeLanguage()] || "es-ES";
}

function formatNumber(value, locale = localeCode()) {
  try {
    return new Intl.NumberFormat(locale).format(Number(value) || 0);
  } catch (_error) {
    return String(Number(value) || 0);
  }
}

function formatCompact(value, locale = localeCode()) {
  const number = Number(value) || 0;
  try {
    if (number < 10000) return new Intl.NumberFormat(locale).format(number);
    return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(number);
  } catch (_error) {
    return String(number);
  }
}

function isPlus() {
  return ui.native.isPlus === true || settings.plusUnlocked === true;
}

function normalisePlusCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function hashPlusCode(code) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function isValidPlusCode(value) {
  const code = normalisePlusCode(value);
  return code.length > 0 && PLUS_CODE_HASHES.has(hashPlusCode(code));
}

function setCodeFeedback(tone, text) {
  ui.codeFeedback = { tone, text };
  const feedback = document.getElementById("code-feedback");
  const input = document.getElementById("plus-code");
  if (feedback) {
    feedback.hidden = false;
    feedback.className = `code-feedback ${tone === "ok" ? "is-ok" : "is-error"}`;
    feedback.textContent = text;
  }
  if (input) {
    input.classList.toggle("is-error", tone === "error");
    input.setAttribute("aria-invalid", tone === "error" ? "true" : "false");
  }
}

/** Update the open Plus sheet without a full repaint, keeping scroll and focus. */
function refreshPlusSheetInPlace() {
  const body = document.querySelector(".plus-body");
  if (!body) return;
  const banner = body.querySelector(".free-banner");
  if (banner && !body.querySelector(".active-banner")) {
    const active = document.createElement("div");
    active.className = "active-banner";
    active.innerHTML = `<span class="active-banner-ic">${icon("check", 18)}</span><div><strong>${t("plus.activeTitle")}</strong><p>${t("plus.activeText")}</p></div>`;
    banner.insertAdjacentElement("afterend", active);
  }
  const codeCard = document.getElementById("plus-code-card");
  if (codeCard) {
    codeCard.className = "code-card code-success";
    codeCard.innerHTML = `<span class="code-success-ic">${icon("check", 18)}</span><div><strong>${t("plus.activeTitle")}</strong><p>${t("toast.codeUnlocked")}</p></div>`;
  }
  const closed = document.querySelector(".plan-card-plus .plan-closed");
  if (closed) {
    closed.className = "plan-active";
    closed.innerHTML = `<span class="plan-check is-plus">${icon("check", 13)}</span><span>${t("plus.activeTitle")}</span>`;
  }
  document.querySelectorAll(".plan-stat").forEach((card) => {
    card.classList.add("is-plus");
    const tile = card.querySelector(".tile");
    if (tile) {
      tile.className = "tile tile-gold";
      tile.innerHTML = icon("crown", 20);
    }
    const value = card.querySelector(".stat-value-text");
    if (value) value.textContent = t("stats.planPlus");
    const hint = card.querySelector(".stat-hint");
    if (hint) hint.textContent = t("stats.planHintPlus");
  });
  updateLiveDom();
}

function redeemPlusCode(rawValue) {
  if (isPlus()) {
    setCodeFeedback("ok", t("toast.codeUnlocked"));
    showToast(t("toast.codeUnlocked"));
    return;
  }
  const raw = String(rawValue || "").trim();
  if (!normalisePlusCode(raw)) {
    setCodeFeedback("error", t("toast.codeEmpty"));
    if (document.getElementById("plus-code")) document.getElementById("plus-code").focus();
    return;
  }
  if (!isValidPlusCode(raw)) {
    setCodeFeedback("error", t("toast.codeInvalid"));
    if (document.getElementById("plus-code")) document.getElementById("plus-code").focus();
    return;
  }
  settings.plusUnlocked = true;
  ui.native.isPlus = true;
  ui.codeFeedback = { tone: "ok", text: t("toast.codeUnlocked") };
  saveSettings();
  refreshPlusSheetInPlace();
  if (ui.native.extensionEnabled === true) updateLiveDom();
  showToast(t("toast.codeUnlocked"));
  // Refresh the home counters in the next frame without touching the open sheet.
  const home = document.querySelector(".page.home");
  if (home) {
    const planCard = home.querySelector(".plan-stat");
    if (planCard) {
      planCard.classList.add("is-plus");
      const tile = planCard.querySelector(".tile");
      if (tile) tile.className = "tile tile-gold";
      const value = planCard.querySelector(".stat-value-text");
      if (value) value.textContent = t("stats.planPlus");
      const hint = planCard.querySelector(".stat-hint");
      if (hint) hint.textContent = t("stats.planHintPlus");
    }
  }
}

function saveSettings(syncNative = true) {
  settingsDirtyAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (_error) {}
  if (syncNative && Native.available) {
    ui.savingSettings += 1;
    const payload = JSON.parse(JSON.stringify(settings));
    Native.call("saveSettings", { settings: payload })
      .then((response) => {
        ui.savingSettings = Math.max(0, ui.savingSettings - 1);
        if (!response || response.ok === false) {
          ui.settingsSyncPending = true;
          ui.settingsRetryAt = Date.now() + 15000;
        } else {
          ui.settingsSyncPending = false;
        }
      })
      .catch(() => {
        ui.savingSettings = Math.max(0, ui.savingSettings - 1);
        ui.settingsSyncPending = true;
        ui.settingsRetryAt = Date.now() + 15000;
      });
  }
}

function effectivePlatform() {
  if (settings.platform === "ios" || settings.platform === "macos") return settings.platform;
  if (ui.native.platform === "iOS") return "ios";
  if (ui.native.platform === "macOS") return "macos";
  return guessPlatform() === "iOS" ? "ios" : "macos";
}

function applyChrome() {
  const root = document.documentElement;
  const platform = effectivePlatform();
  root.dataset.theme = settings.theme || "auto";
  root.dataset.platform = platform;
  root.classList.toggle("reduce-motion", settings.reduceMotion === true);
  root.classList.toggle("is-macos", platform === "macos");
  root.classList.toggle("is-ios", platform === "ios");
  root.classList.toggle("is-native", Native.available);
  document.body.classList.toggle("has-sheet", Boolean(ui.sheet));
}

function applyNativeState(response) {
  if (!response || typeof response !== "object") return;
  const native = ui.native;
  if (typeof response.isPlus === "boolean") native.isPlus = response.isPlus;
  if (typeof response.productAvailable === "boolean") native.productAvailable = response.productAvailable;
  if (typeof response.productPrice === "string") native.productPrice = response.productPrice;
  if (typeof response.platform === "string" && response.platform) native.platform = response.platform;
  if (Object.prototype.hasOwnProperty.call(response, "extensionEnabled")) {
    native.extensionEnabled = response.extensionEnabled === null ? null : response.extensionEnabled === true;
  }
  if (response.extensions && typeof response.extensions === "object") {
    const next = {};
    for (const category of EXTENSION_CATEGORIES) {
      const value = response.extensions[category.id];
      next[category.id] = value === true ? true : value === false ? false : null;
    }
    native.extensions = next;
  }
  if (Object.prototype.hasOwnProperty.call(response, "dnsActive")) {
    native.dnsActive = response.dnsActive === true ? true : response.dnsActive === false ? false : null;
  }
  if (Object.prototype.hasOwnProperty.call(response, "dnsManaged")) {
    native.dnsManaged = response.dnsManaged === true;
  }
  if (typeof response.extensionLastActive === "number") native.extensionLastActive = response.extensionLastActive;
  if (response.stats && typeof response.stats === "object") {
    const merged = { ...(ui.cachedStats || {}) };
    for (const [key, value] of Object.entries(response.stats)) {
      if (typeof value === "number") merged[key] = Math.max(Number(merged[key]) || 0, Number(value) || 0);
      else if (value !== undefined && value !== null) merged[key] = value;
    }
    native.stats = merged;
    ui.cachedStats = merged;
    saveCachedStats(merged);
  }
  native.fallback = response.fallback === true;
  if (response.ok) native.available = true;
}

function mergeNativeSettings(raw) {
  if (!raw) return;
  let stored = raw;
  if (typeof raw === "string") {
    try { stored = JSON.parse(raw); } catch (_error) { return; }
  }
  if (!stored || typeof stored !== "object") return;
  const migratedHere = settings.migratedV2 === true;
  const merged = { ...settings, ...stored };
  // A code redeemed on this device must not be removed by an older native copy.
  merged.plusUnlocked = settings.plusUnlocked === true || stored.plusUnlocked === true;
  if (!AVAILABLE_LANGS.includes(stored.language)) merged.language = settings.language || null;
  if (!["ios", "macos"].includes(merged.platform)) merged.platform = settings.platform || null;
  if (!["auto", "light", "dark"].includes(merged.theme)) merged.theme = "auto";
  if (!["auto", "mobile", "desktop"].includes(merged.viewMode)) merged.viewMode = "auto";
  if (migratedHere && stored.migratedV2 !== true) {
    // Native settings from v1 predate the migration; keep the local decision.
    merged.askLanguageOnOpen = settings.askLanguageOnOpen;
    merged.migratedV2 = true;
  }
  settings = merged;
  ui.langDraft = settings.language || ui.langDraft;
  if (settings.platform) ui.platformDraft = settings.platform;
}

function setupNativeBridge() {
  if (!window.webkit?.messageHandlers?.murocero) return;
  Native.available = true;
  window.__muroceroNative = {
    receive(id, response) {
      const resolve = Native.pending.get(String(id));
      if (!resolve) return;
      Native.pending.delete(String(id));
      resolve(response && typeof response === "object" ? response : { ok: false });
    },
    onState(response) {
      const beforePlus = isPlus();
      applyNativeState(response);
      if (ui.sheet) {
        if (isPlus() !== beforePlus) {
          if (ui.sheet === "plus") refreshPlusSheetInPlace();
          else render();
        } else if (ui.sheet === "dns") {
          render();
        } else {
          updateLiveDom();
        }
      } else {
        updateLiveDom();
      }
    },
  };
}

function liveStateKey() {
  const stats = nativeStats();
  return JSON.stringify([
    ui.native.extensionEnabled,
    ui.native.isPlus,
    stats.recentBlocked || 0,
    stats.blockedAds || 0,
    stats.blockedTrackers || 0,
    stats.blockedAnnoyances || 0,
    stats.blockedMalicious || 0,
    stats.wallsRemoved || 0,
    stats.scrollRestored || 0,
    stats.activeTotal || 0,
    JSON.stringify(ui.native.extensions || {}),
    ui.native.dnsActive,
    ui.native.dnsManaged,
  ]);
}

async function loadNativeState({ initial = false, quiet = false } = {}) {
  if (!Native.available) {
    if (initial) render();
    return;
  }
  const beforeKey = liveStateKey();
  const beforePlus = isPlus();
  const requestedAt = Date.now();
  const response = await Native.call("getState");
  if (!response || response.unavailable) {
    if (initial) render();
    return;
  }
  applyNativeState(response);
  // Never let a stale native reply overwrite a change that is still being
  // saved: toggles used to flip back when a poll answered in the middle.
  if (response.settings && ui.savingSettings === 0 && settingsDirtyAt <= requestedAt) {
    const beforePlus = settings.plusUnlocked === true;
    mergeNativeSettings(response.settings);
    if (settings.plusUnlocked === true && !beforePlus) saveSettings();
  }
  if (ui.settingsSyncPending && ui.savingSettings === 0 && Date.now() >= ui.settingsRetryAt) {
    ui.settingsRetryAt = Date.now() + 15000;
    saveSettings();
  }
  // Native settings can carry the language when the web store was empty.
  if (ui.sheet === "language" && settings.language) ui.sheet = null;
  if (!ui.platformTouched) ui.tutorialPlatform = ui.native.platform === "iOS" ? "iOS" : "macOS";
  if (initial && !settings.language) {
    ui.langDraft = ui.langDraft || detectBrowserLanguage();
  }
  // Push the v2 migration (language menu no longer asks on every launch) to
  // the native store so the extension sees the same decision.
  if (initial && needsV2Migration) saveSettings();
  applyChrome();
  const afterKey = liveStateKey();
  if (initial) {
    render();
  } else if (ui.sheet) {
    // Never repaint an open sheet on a background poll: that resets scroll,
    // focus and animations. Only apply a real plan change in place.
    if (isPlus() !== beforePlus) {
      if (ui.sheet === "plus") refreshPlusSheetInPlace();
      else render();
    } else if (ui.sheet === "dns" && afterKey !== beforeKey) {
      render();
    } else {
      updateLiveDom();
    }
  } else if (afterKey !== beforeKey) {
    if (!updateLiveDom()) render();
  }
  ui.lastLiveKey = afterKey;
}

function startStatePolling() {
  if (!Native.available || ui.pollTimer) return;
  const tick = () => {
    if (document.visibilityState === "hidden") return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    void loadNativeState({ quiet: true });
  };
  ui.pollTimer = setInterval(tick, 4_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tick();
  });
  window.addEventListener("focus", tick);
  window.addEventListener("online", () => {
    void loadNativeState({ quiet: true });
  });
}

function renderTopbar() {
  return `<header class="topbar blocker-topbar">
    <div class="topbar-inner">
      <button class="brand-btn" type="button" data-action="go-home" aria-label="MuroCero">
        ${logoMark(30)}<span class="brand-word">MuroCero</span>
      </button>
      <nav class="top-actions" aria-label="MuroCero">
        <button class="nav-pill" type="button" data-action="open-tutorial">${icon("book", 17)}<span>${t("nav.tutorial")}</span></button>
        <button class="icon-btn" type="button" data-action="open-settings" aria-label="${t("nav.settings")}" title="${t("nav.settings")}">${icon("sliders", 20)}</button>
      </nav>
    </div>
  </header>`;
}

function renderSheet() {
  switch (ui.sheet) {
    case "language": return renderLanguageSheet();
    case "tutorial": return renderTutorialSheet();
    case "settings": return renderSettingsSheet();
    case "plus": return renderPlusSheet();
    case "redeem": return renderRedeemSheet();
    case "dns": return renderDnsSheet();
    case "reset": return renderResetSheet();
    default: return "";
  }
}

let renderQueued = false;
let pendingScrollY = 0;

function render() {
  // Batch repaints: several actions call render() more than once in the same
  // tick, and the full rebuild is the app's most expensive operation.
  if (renderQueued) return;
  renderQueued = true;
  pendingScrollY = window.scrollY;
  const flush = () => {
    renderQueued = false;
    renderNow();
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(flush);
  else queueMicrotask(flush);
}

function renderNow() {
  const app = document.getElementById("app");
  if (!app) return;
  applyChrome();
  document.documentElement.lang = activeLanguage();
  const previous = {
    windowY: pendingScrollY,
    settingsScroll: document.querySelector(".settings-scroll")?.scrollTop || 0,
    plusScroll: document.querySelector(".plus-body")?.scrollTop || 0,
    languageScroll: document.querySelector(".language-inner")?.scrollTop || 0,
    dnsScroll: document.querySelector(".dns-body")?.scrollTop || 0,
  };
  app.innerHTML = `<div class="app-shell">${renderTopbar()}${renderHome()}</div>${renderSheet()}`;
  const active = document.querySelector(".sheet-scroll");
  if (active) {
    if (ui.sheet === "settings") active.scrollTop = previous.settingsScroll;
    else if (ui.sheet === "plus") active.scrollTop = previous.plusScroll;
    else if (ui.sheet === "language") {
      // A new onboarding step always starts at the top so nothing is cut.
      active.scrollTop = ui.lastLangStep === ui.langStep ? previous.languageScroll : 0;
    }
    else if (ui.sheet === "dns") active.scrollTop = previous.dnsScroll;
    else if (ui.sheet === "tutorial") active.scrollTop = 0;
  }
  ui.lastLangStep = ui.sheet === "language" ? ui.langStep : null;
  if (ui.sheet === "tutorial") ui.lastTutorialStep = ui.tutorialStep;
  if (!ui.sheet) window.scrollTo(0, previous.windowY);
}

function showToast(message) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  root.innerHTML = `<div class="toast" role="status" aria-live="polite">${icon("info", 16)}<span></span></div>`;
  root.querySelector("span").textContent = message;
  if (ui.toastTimer) clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => {
    root.innerHTML = "";
    ui.toastTimer = null;
  }, 3800);
}

function closeSheet() {
  if (ui.sheet === "language" && !settings.language) return;
  if (ui.sheet === "redeem") {
    ui.codeFeedback = null;
    ui.sheet = "plus";
    render();
    return;
  }
  if (ui.sheet === "plus") {
    ui.codeFeedback = null;
    ui.restoreFeedback = null;
  }
  ui.sheet = null;
  ui.langStep = "language";
  render();
}

async function restorePurchases() {
  if (ui.restoring) return;
  if (!Native.available) {
    ui.restoreFeedback = { tone: "error", text: t("toast.previewPurchase") };
    render();
    showToast(t("toast.previewPurchase"));
    return;
  }
  ui.restoring = true;
  ui.restoreFeedback = { tone: "info", text: t("plus.restoring") };
  render();
  let response = { ok: false };
  try {
    // App Store sync can take longer than a normal native call.
    response = await Native.call("restorePurchases", {}, 120000);
  } catch (_error) {
    response = { ok: false };
  }
  ui.restoring = false;
  if (response && response.ok) {
    applyNativeState(response);
    ui.restoreFeedback = { tone: "ok", text: t("toast.restored") };
    render();
    showToast(t("toast.restored"));
  } else if (response && response.error === "no-purchases") {
    ui.restoreFeedback = { tone: "error", text: t("toast.noPurchases") };
    render();
    showToast(t("toast.noPurchases"));
  } else if (response && response.timeout) {
    ui.restoreFeedback = { tone: "error", text: t("toast.restoreTimeout") };
    render();
    showToast(t("toast.restoreTimeout"));
  } else {
    ui.restoreFeedback = { tone: "error", text: t("toast.restoreError") };
    render();
    showToast(t("toast.restoreError"));
  }
}

async function openSafariSettings() {
  if (ui.openingSettings) return;
  ui.openingSettings = true;
  render();
  let response = { ok: false, unavailable: true };
  if (Native.available) response = await Native.call("openSafariSettings");
  ui.openingSettings = false;
  if (!Native.available || response.unavailable) {
    render();
    showToast(t("toast.safariPreview"));
    return;
  }
  if (response.ok) {
    applyNativeState(response);
    render();
    showToast(t(response.fallback ? "toast.safariFallback" : "toast.safariOpened"));
  } else {
    render();
    showToast(t("toast.safariError"));
  }
}

async function setManagedDns(enable) {
  if (ui.dnsBusy) return;
  if (!Native.available) {
    showToast(t("toast.dnsPreview"));
    return;
  }
  ui.dnsBusy = true;
  if (ui.sheet === "dns") render();
  let response = { ok: false, unavailable: true };
  try {
    response = await Native.call(enable ? "enableDns" : "disableDns");
  } catch (_error) {
    response = { ok: false };
  }
  ui.dnsBusy = false;
  if (response && response.ok) {
    if (Object.prototype.hasOwnProperty.call(response, "dnsManaged")) {
      ui.native.dnsManaged = response.dnsManaged === true;
    }
    applyNativeState(response);
    if (ui.sheet === "dns") render();
    else updateLiveDom();
    showToast(t(enable ? "toast.dnsEnabled" : "toast.dnsDisabled"));
  } else {
    if (ui.sheet === "dns") render();
    else updateLiveDom();
    showToast(t(enable ? "toast.dnsEnableError" : "toast.dnsDisableError"));
  }
}

// AdGuard DNS profile generated in-app. The Swift side renders the same file
// and opens the system installation screen; this copy is for the web preview.
function buildDnsProfileXml() {
  const profileUuid = "B1E4D7A2-6C3F-4A58-9D21-0C7F5A2B8E11";
  const payloadUuid = "5F9C2A74-1D8B-4E63-B0A4-7E2C6D9F1A33";
  const version = catalogData().version || "2.0.5";
  const description = "MuroCero DNS: AdGuard DNS (DoH https://dns.adguard-dns.com/dns-query, DoT tls://dns.adguard-dns.com, IPv4 94.140.14.14 / 94.140.15.15)";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>PayloadContent</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>DNSSettings</key>\n\t\t\t<dict>\n\t\t\t\t<key>DNSProtocol</key>\n\t\t\t\t<string>HTTPS</string>\n\t\t\t\t<key>ServerURL</key>\n\t\t\t\t<string>https://dns.adguard-dns.com/dns-query</string>\n\t\t\t\t<key>ServerAddresses</key>\n\t\t\t\t<array>\n\t\t\t\t\t<string>94.140.14.14</string>\n\t\t\t\t\t<string>94.140.15.15</string>\n\t\t\t\t</array>\n\t\t\t</dict>\n\t\t\t<key>PayloadDescription</key>\n\t\t\t<string>AdGuard DNS over HTTPS for the whole device.</string>\n\t\t\t<key>PayloadDisplayName</key>\n\t\t\t<string>AdGuard DNS (dns.adguard-dns.com)</string>\n\t\t\t<key>PayloadIdentifier</key>\n\t\t\t<string>com.murocero.app.dns.adguard.settings</string>\n\t\t\t<key>PayloadType</key>\n\t\t\t<string>com.apple.dnsSettings.managed</string>\n\t\t\t<key>PayloadUUID</key>\n\t\t\t<string>${payloadUuid}</string>\n\t\t\t<key>PayloadVersion</key>\n\t\t\t<integer>1</integer>\n\t\t\t<key>ProhibitDisablement</key>\n\t\t\t<false/>\n\t\t</dict>\n\t</array>\n\t<key>PayloadDescription</key>\n\t<string>${description}</string>\n\t<key>PayloadDisplayName</key>\n\t<string>MuroCero DNS (AdGuard DNS)</string>\n\t<key>PayloadIdentifier</key>\n\t<string>com.murocero.app.dns.adguard</string>\n\t<key>PayloadOrganization</key>\n\t<string>MuroCero ${escapeHtml(version)}</string>\n\t<key>PayloadRemovalDisallowed</key>\n\t<false/>\n\t<key>PayloadType</key>\n\t<string>Configuration</string>\n\t<key>PayloadUUID</key>\n\t<string>${profileUuid}</string>\n\t<key>PayloadVersion</key>\n\t<integer>1</integer>\n</dict>\n</plist>\n`;
}

async function downloadDnsProfile() {
  if (ui.dnsDownloadBusy) return;
  if (Native.available) {
    ui.dnsDownloadBusy = true;
    render();
    let response = { ok: false };
    try {
      response = await Native.call("openDnsProfile", {}, 20000);
    } catch (_error) {
      response = { ok: false };
    }
    ui.dnsDownloadBusy = false;
    render();
    if (response && response.ok) showToast(t("toast.dnsProfileOpened"));
    else showToast(t("toast.dnsProfileError"));
    return;
  }
  // Browser preview: generate the profile and save it as a file.
  try {
    const xml = buildDnsProfileXml();
    const blob = new Blob([xml], { type: "application/x-apple-aspen-config" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "MuroCero-DNS.mobileconfig";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(t("toast.dnsProfileDownloaded"));
  } catch (_error) {
    showToast(t("toast.dnsProfileError"));
  }
}

async function checkDnsNow() {
  if (ui.checkingDns) return;
  if (!Native.available) {
    showToast(t("toast.dnsPreview"));
    return;
  }
  ui.checkingDns = true;
  if (ui.sheet === "dns") render();
  let response = { ok: false };
  try {
    response = await Native.call("refreshState");
  } catch (_error) {
    response = { ok: false };
  }
  ui.checkingDns = false;
  if (response && !response.unavailable) applyNativeState(response);
  if (ui.sheet === "dns") render();
  else updateLiveDom();
  if (ui.native.dnsActive === true) showToast(t("toast.dnsOn"));
  else if (ui.native.dnsActive === false) showToast(t("toast.dnsOff"));
  else showToast(t("toast.dnsUnknown"));
}

function resetSettings() {
  const language = settings.language || ui.langDraft || detectBrowserLanguage();
  settings = {
    ...DEFAULT_SETTINGS,
    language,
    platform: settings.platform || null,
    tutorialDone: settings.tutorialDone === true,
    plusUnlocked: settings.plusUnlocked === true,
    migratedV2: true,
  };
  ui.langDraft = language;
  ui.sheet = "settings";
  saveSettings();
  render();
  showToast(t("toast.resetDone"));
}

function blockedBreakdownText(stats) {
  const locale = localeCode();
  return formatTemplate(t("stats.blockedBreakdown"), {
    ads: formatNumber(stats.blockedAds || 0, locale),
    trackers: formatNumber(stats.blockedTrackers || 0, locale),
    malicious: formatNumber(stats.blockedMalicious || 0, locale),
  });
}

function updateLiveDom() {
  const stats = nativeStats();
  const info = protectionInfo();
  const setText = (selector, text) => {
    const node = document.querySelector(selector);
    if (node && node.textContent !== text) node.textContent = text;
  };
  const setHtml = (selector, html) => {
    const node = document.querySelector(selector);
    if (node && node.innerHTML !== html) node.innerHTML = html;
  };
  setText("#hero-title", t(info.active ? "home.on" : "home.off"));
  setHtml("#hero-subtitle", homeSubtitleMarkup(info));
  setHtml("#home-warning", homeWarningMarkup(info));
  setHtml("#cat-grid", categoriesMarkup(info));
  setHtml("#dns-card-wrap", dnsCardMarkup(info));
  const bigSwitch = document.getElementById("big-switch");
  if (bigSwitch) {
    bigSwitch.classList.toggle("is-on", info.active);
    bigSwitch.setAttribute("aria-pressed", info.active ? "true" : "false");
    bigSwitch.setAttribute("aria-label", t(info.active ? "home.switchAriaOn" : "home.switchAriaOff"));
  }
  const quick = document.getElementById("quick-power");
  if (quick) {
    quick.classList.toggle("is-on", info.filtersOn);
    const label = t(info.filtersOn ? "home.quickOn" : "home.quickOff");
    const html = `${icon("power", 17)}<span>${label}</span>`;
    if (quick.innerHTML !== html) quick.innerHTML = html;
  }
  const reloadLabel = ui.reloadingFilters ? t("set.reloadingFilters") : t("set.reloadFilters");
  document.querySelectorAll('[data-action="reload-filters"]').forEach((button) => {
    button.disabled = ui.reloadingFilters === true;
    button.classList.toggle("is-busy", ui.reloadingFilters === true);
    const span = button.querySelector("span");
    if (span && span.textContent !== reloadLabel) span.textContent = reloadLabel;
  });
  const downloadButton = document.getElementById("dns-download-btn");
  if (downloadButton) {
    downloadButton.disabled = ui.dnsDownloadBusy === true;
    downloadButton.classList.toggle("is-busy", ui.dnsDownloadBusy === true);
  }
  document.querySelectorAll(".blk-trio-item").forEach((item, index) => {
    if (index === 0) item.classList.toggle("is-on", info.filtersOn);
    else if (index === 1) item.classList.toggle("is-on", info.active);
    else item.classList.toggle("is-on", settings.blockTrackers !== false);
  });
  document.querySelectorAll("[data-toggle]").forEach((button) => {
    const key = button.dataset.toggle;
    if (key in settings) button.setAttribute("aria-checked", settings[key] !== false ? "true" : "false");
  });
  const locale = localeCode();
  const setStat = (key, value) => {
    const text = formatCompact(value, locale);
    document.querySelectorAll(`[data-stat="${key}"]`).forEach((node) => {
      if (node.textContent !== text) node.textContent = text;
      const card = node.closest(".live-cell, .stat-card");
      if (card) card.title = formatNumber(value, locale);
    });
  };
  const rules = activeRuleStats();
  setStat("rules", Number(stats.activeTotal) > 0 ? Number(stats.activeTotal) : rules.active);
  setStat("blockedAds", Number(stats.blockedAds) || 0);
  setStat("blockedTrackers", Number(stats.blockedTrackers) || 0);
  setStat("blockedAnnoyances", Number(stats.blockedAnnoyances) || 0);
  setStat("blockedMalicious", Number(stats.blockedMalicious) || 0);
  setStat("wallsRemoved", Number(stats.wallsRemoved) || 0);
  const foot = document.getElementById("stats-foot");
  if (foot) {
    const footText = formatTemplate(t("stats.boxFoot"), {
      rules: formatNumber(Number(stats.activeTotal) > 0 ? Number(stats.activeTotal) : rules.active, locale),
      scroll: formatNumber(stats.scrollRestored || 0, locale),
    });
    if (foot.textContent !== footText) foot.textContent = footText;
  }
  return true;
}

function syncBlockingUI() {
  document.querySelectorAll("[data-toggle]").forEach((button) => {
    const key = button.dataset.toggle;
    if (key in settings) button.setAttribute("aria-checked", settings[key] !== false ? "true" : "false");
  });
  updateLiveDom();
}

// ---------------------------------------------------------------------------
// Quick filter actions (home screen and settings)
// ---------------------------------------------------------------------------

const FILTER_KEYS = ["blockAds", "blockTrackers", "blockSocial", "blockAnnoyances", "blockCustom", "blockSecurity", "bypassEnabled"];

function filtersAllOn() {
  return FILTER_KEYS.every((key) => settings[key] !== false);
}

function toggleAllFilters() {
  const turnOn = !filtersAllOn();
  for (const key of FILTER_KEYS) settings[key] = turnOn;
  saveSettings();
  applyChrome();
  syncBlockingUI();
  showToast(t(turnOn ? "toast.filtersOn" : "toast.filtersOff"));
}

async function reloadFilters() {
  if (ui.reloadingFilters) return;
  ui.reloadingFilters = true;
  render();
  // Back to the recommended protection values. Language, Plus, tutorial,
  // counters, appearance and view mode are left exactly as they are.
  const recommended = {
    blockAds: true,
    blockTrackers: true,
    blockSocial: true,
    blockAnnoyances: true,
    blockCustom: true,
    blockSecurity: true,
    bypassEnabled: true,
    removeModals: true,
    restoreScroll: true,
    countCleaned: true,
  };
  Object.assign(settings, recommended);
  if (isPlus()) settings.bypassAdvanced = true;
  saveSettings();
  let failed = false;
  if (Native.available) {
    try {
      const response = await Native.call("refreshState");
      failed = Boolean(response && response.ok === false);
    } catch (_error) {
      failed = true;
    }
  } else if (typeof navigator !== "undefined" && navigator.onLine === false) {
    failed = true;
  }
  ui.reloadingFilters = false;
  render();
  if (failed && typeof navigator !== "undefined" && navigator.onLine === false) showToast(t("toast.offline"));
  else if (failed) showToast(t("toast.rulesError"));
  else showToast(t("toast.filtersReloaded"));
}

function handleToggle(key) {
  const booleanKeys = ["blockAds", "blockTrackers", "blockSocial", "blockAnnoyances", "blockCustom", "blockSecurity", "bypassEnabled", "removeModals", "restoreScroll", "countCleaned", "askLanguageOnOpen", "reduceMotion"];
  if (key === "bypassAdvanced") {
    if (!isPlus()) {
      ui.sheet = "plus";
      render();
      return;
    }
  } else if (!booleanKeys.includes(key)) {
    return;
  }
  settings[key] = settings[key] === false;
  saveSettings();
  applyChrome();
  // Update the switch in place so the response is instant and the animation
  // does not restart.
  document.querySelectorAll(`[data-toggle="${key}"]`).forEach((button) => {
    button.setAttribute("aria-checked", settings[key] ? "true" : "false");
  });
  syncBlockingUI();
}

function handleAction(action, element) {
  switch (action) {
    case "go-home":
      ui.sheet = null;
      render();
      // After the queued render restores the scroll position, glide to top.
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: settings.reduceMotion ? "auto" : "smooth" }));
      break;
    case "open-tutorial":
      ui.tutorialStep = 0;
      ui.sheet = "tutorial";
      render();
      break;
    case "open-tutorial-activate":
      ui.tutorialStep = 1;
      ui.sheet = "tutorial";
      render();
      break;
    case "close-sheet":
      closeSheet();
      break;
    case "open-settings":
      ui.sheet = "settings";
      render();
      break;
    case "open-plus":
      ui.sheet = "plus";
      ui.codeFeedback = null;
      ui.restoreFeedback = null;
      render();
      break;
    case "open-redeem":
      ui.sheet = "redeem";
      ui.codeFeedback = null;
      render();
      setTimeout(() => document.getElementById("plus-code")?.focus(), 40);
      break;
    case "close-redeem":
      ui.codeFeedback = null;
      ui.sheet = "plus";
      render();
      break;
    case "open-dns":
      ui.sheet = "dns";
      render();
      break;
    case "download-dns":
      void downloadDnsProfile();
      break;
    case "enable-dns":
      void setManagedDns(true);
      break;
    case "disable-dns":
      void setManagedDns(false);
      break;
    case "check-dns":
      void checkDnsNow();
      break;
    case "select-language":
      if (AVAILABLE_LANGS.includes(element.dataset.lang)) {
        ui.langDraft = element.dataset.lang;
        render();
      }
      break;
    case "language-continue":
      settings.language = AVAILABLE_LANGS.includes(ui.langDraft) ? ui.langDraft : "es";
      ui.langDraft = settings.language;
      saveSettings();
      ui.langStep = "platform";
      render();
      break;
    case "language-back":
      ui.langStep = "language";
      render();
      break;
    case "choose-platform": {
      const next = element.dataset.platform === "ios" ? "ios" : "macos";
      if (ui.sheet === "language") {
        ui.platformDraft = next;
        render();
      } else {
        settings.platform = next;
        ui.platformDraft = next;
        saveSettings();
        applyChrome();
        render();
      }
      break;
    }
    case "platform-continue":
      settings.language = AVAILABLE_LANGS.includes(ui.langDraft) ? ui.langDraft : "es";
      settings.platform = ui.platformDraft === "ios" ? "ios" : "macos";
      ui.langDraft = settings.language;
      saveSettings();
      ui.sheet = null;
      ui.langStep = "language";
      render();
      break;
    case "tutorial-next":
      ui.tutorialStep = Math.min(4, (Number(ui.tutorialStep) || 0) + 1);
      render();
      break;
    case "tutorial-prev":
      ui.tutorialStep = Math.max(0, (Number(ui.tutorialStep) || 0) - 1);
      render();
      break;
    case "tutorial-finish":
      settings.tutorialDone = true;
      saveSettings();
      ui.sheet = null;
      render();
      break;
    case "set-platform":
      ui.tutorialPlatform = element.dataset.platform === "iOS" ? "iOS" : "macOS";
      ui.platformTouched = true;
      render();
      break;
    case "open-safari-settings":
      void openSafariSettings();
      break;
    case "set-theme":
      if (["auto", "light", "dark"].includes(element.dataset.theme)) {
        settings.theme = element.dataset.theme;
        saveSettings();
        render();
      }
      break;
    case "toggle-all-filters":
    case "toggle-blocking":
      toggleAllFilters();
      break;
    case "reload-filters":
      void reloadFilters();
      break;
    case "set-view-mode":
      if (["auto", "mobile", "desktop"].includes(element.dataset.mode)) {
        settings.viewMode = element.dataset.mode;
        saveSettings();
        render();
      }
      break;
    case "redeem-code":
      redeemPlusCode(document.getElementById("plus-code")?.value || "");
      break;
    case "restore-purchases":
      void restorePurchases();
      break;
    case "reset-confirm":
      ui.sheet = "reset";
      render();
      break;
    case "reset-apply":
      resetSettings();
      break;
    default:
      break;
  }
}

function handleClick(event) {
  const toggle = event.target.closest("[data-toggle]");
  if (toggle) {
    handleToggle(toggle.dataset.toggle);
    return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (!actionElement) return;
  const action = actionElement.dataset.action;
  if (action === "backdrop") {
    if (event.target !== actionElement) return;
    if (ui.sheet === "language" && !settings.language) return;
    closeSheet();
    return;
  }
  handleAction(action, actionElement);
}

function handleChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.matches('select[data-setting="language"]')) {
    const value = target.value;
    if (AVAILABLE_LANGS.includes(value)) {
      settings.language = value;
      ui.langDraft = value;
      saveSettings();
      render();
    }
  }
}

function handleKeyDown(event) {
  if (event.key === "Enter" && event.target instanceof HTMLElement && event.target.id === "plus-code") {
    event.preventDefault();
    redeemPlusCode(event.target.value || "");
    return;
  }
  if (event.key !== "Escape") return;
  if (!ui.sheet) return;
  if (ui.sheet === "language" && !settings.language) return;
  closeSheet();
}

function setupKeyboardAndConnectivity() {
  const root = document.documentElement;
  const syncViewport = () => {
    const vv = window.visualViewport;
    if (!vv) return;
    root.style.setProperty("--vv-height", `${Math.round(vv.height)}px`);
    root.style.setProperty("--vv-top", `${Math.round(vv.offsetTop || 0)}px`);
    root.classList.toggle("keyboard-open", vv.height < window.innerHeight * 0.78);
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
    syncViewport();
  }
  document.addEventListener("focusin", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches("input, select, textarea")) return;
    setTimeout(() => {
      try {
        target.scrollIntoView({ block: "center", behavior: settings.reduceMotion ? "auto" : "smooth" });
      } catch (_error) {
        target.scrollIntoView();
      }
    }, 180);
  });
  window.addEventListener("offline", () => showToast(t("toast.offline")));
  window.addEventListener("online", () => showToast(t("toast.online")));
}

function boot() {
  setupNativeBridge();
  setupKeyboardAndConnectivity();
  document.addEventListener("click", handleClick);
  document.addEventListener("change", handleChange);
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.id === "plus-code" && ui.codeFeedback) {
      ui.codeFeedback = null;
      const feedback = document.getElementById("code-feedback");
      if (feedback) feedback.remove();
      target.classList.remove("is-error");
    }
  });
  applyChrome();
  render();
  void loadNativeState({ initial: true });
  startStatePolling();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
