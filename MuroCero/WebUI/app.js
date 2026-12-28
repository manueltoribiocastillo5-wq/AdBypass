/* MuroCero — app controller: state, native bridge, rendering and events. */

const STORAGE_KEY = "murocero.settings.v1";
const AVAILABLE_LANGS = ["es", "en", "pt", "fr", "de"];
// FNV-1a hashes of the creator codes that unlock Plus for free. Dash, space and
// case differences do not matter. Codes are not written in plain text here.
const PLUS_CODE_HASHES = new Set([3440526151]);
const DEFAULT_SETTINGS = {
  language: null,
  theme: "auto",
  blockAds: true,
  blockTrackers: true,
  blockSocial: true,
  blockAnnoyances: true,
  bypassEnabled: true,
  bypassAdvanced: true,
  removeModals: true,
  restoreScroll: true,
  countCleaned: true,
  askLanguageOnOpen: false,
  reduceMotion: false,
  tutorialDone: false,
  plusUnlocked: false,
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
  if (!["auto", "light", "dark"].includes(merged.theme)) merged.theme = "auto";
  return merged;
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

const ui = {
  sheet: settings.language ? null : "language",
  langDraft: settings.language || detectBrowserLanguage(),
  tutorialStep: 0,
  tutorialPlatform: guessPlatform(),
  platformTouched: false,
  openingSettings: false,
  purchasing: false,
  restoring: false,
  toastTimer: null,
  lastTutorialStep: -1,
  native: {
    available: false,
    platform: "web",
    isPlus: false,
    productAvailable: false,
    productPrice: "",
    extensionEnabled: null,
    stats: {},
    fallback: false,
  },
};

const Native = {
  available: false,
  sequence: 0,
  pending: new Map(),
  call(action, payload = {}) {
    if (!this.available || !window.webkit?.messageHandlers?.murocero) {
      return Promise.resolve({ ok: false, unavailable: true });
    }
    return new Promise((resolve) => {
      const id = String(++this.sequence);
      this.pending.set(id, resolve);
      try {
        window.webkit.messageHandlers.murocero.postMessage({ id, action, ...payload });
      } catch (_error) {
        this.pending.delete(id);
        resolve({ ok: false, unavailable: true });
      }
    });
  },
};

// ---------------------------------------------------------------------------
// i18n and formatting helpers
// ---------------------------------------------------------------------------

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

function redeemPlusCode(rawValue) {
  if (isPlus()) {
    ui.sheet = "plus";
    render();
    return;
  }
  const raw = String(rawValue || "").trim();
  if (!normalisePlusCode(raw)) {
    showToast(t("toast.codeEmpty"));
    return;
  }
  if (!isValidPlusCode(raw)) {
    showToast(t("toast.codeInvalid"));
    return;
  }
  settings.plusUnlocked = true;
  ui.native.isPlus = true;
  saveSettings();
  render();
  showToast(t("toast.codeUnlocked"));
}

// ---------------------------------------------------------------------------
// Persistence and native bridge
// ---------------------------------------------------------------------------

function saveSettings(syncNative = true) {
  settingsDirtyAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (_error) {
    // Private mode or storage disabled: the in-memory state still works.
  }
  if (syncNative && Native.available) {
    void Native.call("saveSettings", { settings });
  }
}

function applyChrome() {
  const root = document.documentElement;
  root.dataset.theme = settings.theme || "auto";
  root.classList.toggle("reduce-motion", settings.reduceMotion === true);
  root.classList.toggle("is-macos", ui.native.platform === "macOS");
  root.classList.toggle("is-ios", ui.native.platform === "iOS");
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
  if (response.stats && typeof response.stats === "object") native.stats = response.stats;
  native.fallback = response.fallback === true;
  if (response.ok) native.available = true;
}

function mergeNativeSettings(raw) {
  if (!raw) return;
  let stored = raw;
  if (typeof raw === "string") {
    try {
      stored = JSON.parse(raw);
    } catch (_error) {
      return;
    }
  }
  if (!stored || typeof stored !== "object") return;
  const merged = { ...settings, ...stored };
  if (!AVAILABLE_LANGS.includes(stored.language)) merged.language = settings.language || null;
  if (!["auto", "light", "dark"].includes(merged.theme)) merged.theme = "auto";
  settings = merged;
  ui.langDraft = settings.language || ui.langDraft;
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
      applyNativeState(response);
      if (ui.sheet) render();
    },
  };
}

async function loadNativeState({ initial = false } = {}) {
  if (!Native.available) return;
  const requestedAt = Date.now();
  const response = await Native.call("getState");
  if (!response || response.unavailable) return;
  applyNativeState(response);
  if (response.settings && settingsDirtyAt <= requestedAt) mergeNativeSettings(response.settings);
  if (!ui.platformTouched) ui.tutorialPlatform = ui.native.platform === "iOS" ? "iOS" : "macOS";
  if (initial && !settings.language) {
    // Keep the language chooser open on first launch, but preselect the
    // language stored by the app if there is one.
    ui.langDraft = ui.langDraft || detectBrowserLanguage();
  }
  applyChrome();
  render();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderTopbar() {
  return `<header class="topbar">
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
    case "language":
      return renderLanguageSheet();
    case "tutorial":
      return renderTutorialSheet();
    case "settings":
      return renderSettingsSheet();
    case "plus":
      return renderPlusSheet();
    case "reset":
      return renderResetSheet();
    default:
      return "";
  }
}

function render() {
  const app = document.getElementById("app");
  if (!app) return;

  applyChrome();
  document.documentElement.lang = activeLanguage();

  const previous = {
    windowY: window.scrollY,
    settingsScroll: document.querySelector(".settings-scroll")?.scrollTop || 0,
    plusScroll: document.querySelector(".plus-body")?.scrollTop || 0,
    languageScroll: document.querySelector(".language-inner")?.scrollTop || 0,
  };

  app.innerHTML = `<div class="app-shell">${renderTopbar()}${renderHome()}</div>${renderSheet()}`;

  const active = document.querySelector(".sheet-scroll");
  if (active) {
    if (ui.sheet === "settings") active.scrollTop = previous.settingsScroll;
    else if (ui.sheet === "plus") active.scrollTop = previous.plusScroll;
    else if (ui.sheet === "language") active.scrollTop = previous.languageScroll;
    else if (ui.sheet === "tutorial") {
      if (ui.lastTutorialStep !== ui.tutorialStep) active.scrollTop = 0;
      else active.scrollTop = 0;
    }
  }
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

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function closeSheet() {
  if (ui.sheet === "language" && !settings.language) return;
  ui.sheet = null;
  render();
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

async function purchasePlus() {
  if (ui.purchasing) return;
  if (!Native.available) {
    showToast(t("toast.previewPurchase"));
    return;
  }
  ui.purchasing = true;
  render();
  const response = await Native.call("purchasePlus");
  ui.purchasing = false;

  if (response.ok) {
    applyNativeState(response);
    render();
    showToast(t("toast.purchased"));
  } else if (response.cancelled) {
    render();
    showToast(t("toast.cancelled"));
  } else if (response.error === "product-unavailable") {
    render();
    showToast(t("toast.productUnavailable"));
  } else if (response.error === "purchase-pending") {
    render();
    showToast(t("toast.pending"));
  } else {
    render();
    showToast(t("toast.buyError"));
  }
}

async function restorePurchases() {
  if (ui.restoring) return;
  if (!Native.available) {
    showToast(t("toast.previewPurchase"));
    return;
  }
  ui.restoring = true;
  render();
  const response = await Native.call("restorePurchases");
  ui.restoring = false;

  if (response.ok) {
    applyNativeState(response);
    render();
    showToast(t("toast.restored"));
  } else if (response.error === "no-purchases") {
    render();
    showToast(t("toast.noPurchases"));
  } else {
    render();
    showToast(t("toast.restoreError"));
  }
}

function resetSettings() {
  const language = settings.language || ui.langDraft || detectBrowserLanguage();
  settings = {
    ...DEFAULT_SETTINGS,
    language,
    tutorialDone: settings.tutorialDone === true,
    plusUnlocked: settings.plusUnlocked === true,
  };
  ui.langDraft = language;
  ui.sheet = "settings";
  saveSettings();
  render();
  showToast(t("toast.resetDone"));
}

function updateRuleRowText() {
  const rules = activeRuleStats();
  const locale = localeCode();
  const liveStats = (ui.native && ui.native.stats) || {};
  const liveRules = Number(liveStats.activeTotal) > 0 ? Number(liveStats.activeTotal) : rules.active;
  const sub = document.getElementById("rules-row-sub");
  const value = document.getElementById("rules-row-value");
  if (sub) sub.textContent = `${formatNumber(liveRules, locale)} ${t("set.rulesOf")} ${formatNumber(rules.freeTotal + rules.plusTotal, locale)}`;
  if (value) value.textContent = formatCompact(liveRules, locale);
}

function handleToggle(key) {
  const booleanKeys = ["blockAds", "blockTrackers", "blockSocial", "blockAnnoyances", "bypassEnabled", "removeModals", "restoreScroll", "countCleaned", "askLanguageOnOpen", "reduceMotion"];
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
  updateRuleRowText();
}

function handleAction(action, element) {
  switch (action) {
    case "go-home":
      ui.sheet = null;
      render();
      window.scrollTo({ top: 0, behavior: settings.reduceMotion ? "auto" : "smooth" });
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
      render();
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
      ui.sheet = null;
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
    case "purchase-plus":
      void purchasePlus();
      break;
    case "restore-purchases":
      void restorePurchases();
      break;
    case "redeem-code":
      redeemPlusCode(document.getElementById("plus-code")?.value || "");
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
  // Switches live inside the sheet overlay (which has data-action="backdrop"),
  // so the toggle has to be resolved before any ancestor action.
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
  if (event.key !== "Escape" || !ui.sheet) return;
  if (ui.sheet === "language" && !settings.language) return;
  if (ui.sheet === "reset") {
    ui.sheet = "settings";
    render();
    return;
  }
  closeSheet();
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function boot() {
  setupNativeBridge();
  document.addEventListener("click", handleClick);
  document.addEventListener("change", handleChange);
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Native.available) {
      void loadNativeState({ initial: false });
    }
  });

  applyChrome();
  render();

  if (Native.available) {
    void loadNativeState({ initial: true });
  }
}

boot();
