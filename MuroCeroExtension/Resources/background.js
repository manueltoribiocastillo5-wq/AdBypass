/*
 * MuroCero — background service worker
 *
 * Responsibilities:
 *  - Read the user's settings and Plus entitlement from the containing app
 *    through native messaging (App Group), with local storage as a fallback.
 *  - Toggle static declarativeNetRequest rulesets by category.
 *  - Resolve cosmetic selectors for a hostname so content scripts never have to
 *    parse the full cosmetic database.
 *  - Collect lightweight, on-device counters. Nothing leaves the device.
 */

/* global importScripts, MUROCERO_RULES_INDEX, MuroCeroCosmetic */
importScripts("generated/rules-index.js", "generated/cosmetic-data.js");

const api = globalThis.browser ?? globalThis.chrome;
const RULES_INDEX = globalThis.MUROCERO_RULES_INDEX || { categories: {}, totals: {} };
const COSMETIC = globalThis.MuroCeroCosmetic || {};
const CATEGORY_IDS = Object.keys(RULES_INDEX.categories || {});
const CONFIG_TTL_MS = 5_000;
const MAX_SELECTORS_PER_PAGE = 4_000;
const MAX_GENERIC_PER_PAGE = 2_200;

const CATEGORY_SETTING = {
  ads: "blockAds",
  trackers: "blockTrackers",
  social: "blockSocial",
  annoyances: "blockAnnoyances",
};

const DEFAULT_CONFIG = {
  language: "es",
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
  plusActive: false,
  plusUnlocked: false,
  viewMode: "auto",
};

let cachedConfig = null;
let configFetchedAt = 0;
let nativeSyncTimer = null;
let applyingRulesets = Promise.resolve();

function normaliseConfig(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const config = { ...DEFAULT_CONFIG, ...input };
  config.blockAds = config.blockAds !== false;
  config.blockTrackers = config.blockTrackers !== false;
  config.blockSocial = config.blockSocial !== false;
  config.blockAnnoyances = config.blockAnnoyances !== false;
  config.bypassEnabled = config.bypassEnabled !== false;
  config.removeModals = config.removeModals !== false;
  config.restoreScroll = config.restoreScroll !== false;
  config.countCleaned = config.countCleaned !== false;
  config.plusUnlocked = config.plusUnlocked === true;
  config.plusActive = config.plusActive === true || config.plusUnlocked;
  // The advanced bypass is a Plus extra. Free keeps the complete basic bypass.
  config.bypassAdvanced = config.plusActive && config.bypassAdvanced !== false;
  config.viewMode = config.viewMode === "mobile" || config.viewMode === "desktop" ? config.viewMode : "auto";
  return config;
}

function publicConfig(config) {
  return {
    bypassEnabled: config.bypassEnabled,
    bypassAdvanced: config.bypassAdvanced,
    removeModals: config.removeModals,
    restoreScroll: config.restoreScroll,
    countCleaned: config.countCleaned,
    plusActive: config.plusActive,
    viewMode: config.viewMode,
  };
}

async function nativeRequest(type, payload = {}) {
  try {
    if (!api.runtime?.sendNativeMessage) return null;
    // Never let a missing or slow native handler block config loading: the
    // extension must keep working from its own stored settings.
    let timer = null;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), 1_200);
    });
    const response = await Promise.race([
      api.runtime.sendNativeMessage("application.id", { type, ...payload }),
      timeout,
    ]);
    if (timer) clearTimeout(timer);
    return response && typeof response === "object" ? response : null;
  } catch (_error) {
    // Running outside Safari (or without the containing app) is fine.
    return null;
  }
}

async function storageGet(keys) {
  try {
    return (await api.storage.local.get(keys)) || {};
  } catch (_error) {
    return {};
  }
}

async function storageSet(values) {
  try {
    await api.storage.local.set(values);
  } catch (_error) {
    // Ignore quota errors: blocking still works without cached settings.
  }
}

async function refreshConfig({ force = false } = {}) {
  if (!force && cachedConfig && Date.now() - configFetchedAt < CONFIG_TTL_MS) return cachedConfig;

  const stored = await storageGet(["config"]);
  let config = normaliseConfig(stored.config || {});
  const native = await nativeRequest("getConfig");

  if (native && native.ok) {
    config.plusActive = native.plusActive === true || config.plusUnlocked === true;
    if (typeof native.settings === "string" && native.settings.trim()) {
      try {
        const settings = JSON.parse(native.settings);
        if (settings && typeof settings === "object") config = normaliseConfig({ ...config, ...settings });
      } catch (_error) {
        // Keep the previous valid settings.
      }
    }
  }

  cachedConfig = normaliseConfig(config);
  configFetchedAt = Date.now();
  await storageSet({ config: cachedConfig });
  await queueApplyRulesets(cachedConfig);
  return cachedConfig;
}

function desiredRulesets(config) {
  const enabled = new Set();
  for (const categoryId of CATEGORY_IDS) {
    const category = RULES_INDEX.categories[categoryId];
    let wanted;
    if (categoryId === "plus") wanted = config.plusActive;
    else wanted = config[CATEGORY_SETTING[categoryId]] !== false;
    if (!wanted) continue;
    for (const chunk of category.chunks || []) enabled.add(chunk.id);
  }
  return enabled;
}

async function applyRulesets(config) {
  if (!api.declarativeNetRequest) return;
  const desired = desiredRulesets(config);
  let currentlyEnabled;
  try {
    currentlyEnabled = new Set(await api.declarativeNetRequest.getEnabledRulesets());
  } catch (_error) {
    return;
  }
  const enableRulesetIds = [...desired].filter((id) => !currentlyEnabled.has(id));
  const disableRulesetIds = [...currentlyEnabled].filter((id) => !desired.has(id));
  if (!enableRulesetIds.length && !disableRulesetIds.length) return;
  try {
    await api.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
  } catch (error) {
    console.warn("MuroCero: could not update rulesets", error);
  }
}

function queueApplyRulesets(config) {
  applyingRulesets = applyingRulesets.then(() => applyRulesets(config)).catch(() => {});
  return applyingRulesets;
}

/** Return cosmetic selectors for one hostname, already capped for performance. */
function cosmeticForHost(hostname, config) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!host) return [];

  const suffixes = [];
  const parts = host.split(".");
  for (let index = 0; index <= parts.length - 2; index += 1) {
    suffixes.push(parts.slice(index).join("."));
  }
  if (parts.length === 1) suffixes.push(host);

  const activeCategories = CATEGORY_IDS.filter((categoryId) =>
    categoryId === "plus" ? config.plusActive : config[CATEGORY_SETTING[categoryId]] !== false,
  );

  const specific = new Set();
  const generic = new Set();
  const exceptions = new Set();

  for (const categoryId of activeCategories) {
    const bucket = COSMETIC[categoryId];
    if (!bucket) continue;
    for (const suffix of suffixes) {
      const specificList = bucket.specific && bucket.specific[suffix];
      if (specificList) for (const selector of specificList) specific.add(selector);
      const genericExceptions = bucket.genericExceptions && bucket.genericExceptions[suffix];
      if (genericExceptions) for (const selector of genericExceptions) exceptions.add(selector);
      const specificExceptions = bucket.specificExceptions && bucket.specificExceptions[suffix];
      if (specificExceptions) for (const selector of specificExceptions) exceptions.add(selector);
    }
    if (bucket.generic) for (const selector of bucket.generic) generic.add(selector);
  }

  const result = [];
  const picked = new Set();
  const add = (selector) => {
    if (result.length >= MAX_SELECTORS_PER_PAGE || picked.has(selector) || exceptions.has(selector)) return;
    picked.add(selector);
    result.push(selector);
  };

  for (const selector of specific) add(selector);
  let genericCount = 0;
  for (const selector of generic) {
    if (genericCount >= MAX_GENERIC_PER_PAGE) break;
    const before = result.length;
    add(selector);
    if (result.length !== before) genericCount += 1;
  }
  return result;
}

async function collectStats() {
  const config = await refreshConfig();
  let enabled = [];
  try {
    enabled = await api.declarativeNetRequest.getEnabledRulesets();
  } catch (_error) {
    enabled = [...desiredRulesets(config)];
  }
  const enabledSet = new Set(enabled);
  let activeNetwork = 0;
  let activeCosmetic = 0;
  const enabledCategories = [];

  for (const categoryId of CATEGORY_IDS) {
    const category = RULES_INDEX.categories[categoryId];
    let anyEnabled = false;
    for (const chunk of category.chunks || []) {
      if (enabledSet.has(chunk.id)) {
        activeNetwork += chunk.rules;
        anyEnabled = true;
      }
    }
    if (anyEnabled) {
      enabledCategories.push(categoryId);
      activeCosmetic += category.cosmetic || 0;
    }
  }

  let recentBlocked = 0;
  try {
    if (api.declarativeNetRequest?.getMatchedRules) {
      const response = await api.declarativeNetRequest.getMatchedRules({});
      const matches = Array.isArray(response) ? response : response?.ruleMatches || [];
      recentBlocked = matches.length;
    }
  } catch (_error) {
    recentBlocked = 0;
  }

  const stored = await storageGet(["stats"]);
  const previous = stored.stats && typeof stored.stats === "object" ? stored.stats : {};
  const stats = {
    activeRules: activeNetwork,
    activeCosmetic,
    activeTotal: activeNetwork + activeCosmetic,
    enabledCategories,
    recentBlocked,
    wallsRemoved: Number(previous.wallsRemoved) || 0,
    scrollRestored: Number(previous.scrollRestored) || 0,
    plusActive: config.plusActive,
    updatedAt: Date.now(),
  };

  await storageSet({ stats });
  void syncStatsToNative(stats);
  await updateBadge(stats);
  return stats;
}

async function updateBadge(stats) {
  try {
    if (!api.action?.setBadgeText) return;
    const count = Number(stats.recentBlocked) || 0;
    await api.action.setBadgeText({ text: count > 0 ? (count > 999 ? "999+" : String(count)) : "" });
    await api.action.setBadgeBackgroundColor({ color: "#0A84FF" });
  } catch (_error) {
    // Badge is cosmetic; ignore failures.
  }
}

async function syncStatsToNative(stats) {
  const payload = stats || (await storageGet(["stats"])).stats || {};
  await nativeRequest("syncStats", { stats: JSON.stringify(payload) });
}

function scheduleNativeSync() {
  if (nativeSyncTimer) return;
  nativeSyncTimer = setTimeout(() => {
    nativeSyncTimer = null;
    void syncStatsToNative();
  }, 1_500);
}

async function recordTelemetry(telemetry) {
  const input = telemetry && typeof telemetry === "object" ? telemetry : {};
  const stored = await storageGet(["stats"]);
  const stats = stored.stats && typeof stored.stats === "object" ? { ...stored.stats } : {};
  const add = (key) => {
    const value = Math.max(0, Math.min(50, Number(input[key]) || 0));
    if (value) stats[key] = (Number(stats[key]) || 0) + value;
  };
  add("wallsRemoved");
  add("scrollRestored");
  if (!stats.updatedAt) stats.updatedAt = Date.now();
  await storageSet({ stats });
  scheduleNativeSync();
}

async function getConfigForContent(hostname) {
  // Re-read often enough that a change made in the app applies on the next
  // page load, but skip the native round-trip when the settings are still
  // fresh: this runs on every page load and must stay cheap.
  const force = !cachedConfig || Date.now() - configFetchedAt > 15_000;
  const config = await refreshConfig({ force });
  return {
    ok: true,
    config: publicConfig(config),
    cosmetic: cosmeticForHost(hostname, config),
  };
}

async function updateConfig(patch) {
  // Use the cached config so a toggle answers at once. The native sync runs in
  // the background and must never block the popup.
  const current = cachedConfig || (await refreshConfig());
  const merged = normaliseConfig({ ...current, ...(patch && typeof patch === "object" ? patch : {}), plusActive: current.plusActive });
  cachedConfig = merged;
  configFetchedAt = Date.now();
  await storageSet({ config: merged });
  queueApplyRulesets(merged);
  void nativeRequest("saveSettings", { settings: JSON.stringify(merged) });
  return merged;
}

async function handleMessage(message) {
  const type = message && message.type;
  switch (type) {
    case "getConfig":
      return getConfigForContent(message.hostname);
    case "telemetry":
      await recordTelemetry(message.stats);
      return { ok: true };
    case "getState": {
      // Reply at once from the stored config; collectStats uses the cached copy
      // so opening the popup never waits for the native app timeout.
      if (!cachedConfig) {
        const stored = await storageGet(["config"]);
        cachedConfig = normaliseConfig(stored.config || {});
        configFetchedAt = Date.now();
      }
      const stats = await collectStats();
      return { ok: true, config: cachedConfig, stats, catalog: RULES_INDEX };
    }
    case "updateConfig": {
      const config = await updateConfig(message.patch);
      const stored = await storageGet(["stats"]);
      return { ok: true, config, stats: stored.stats && typeof stored.stats === "object" ? stored.stats : {} };
    }
    case "refresh": {
      await refreshConfig({ force: true });
      const stats = await collectStats();
      return { ok: true, stats };
    }
    default:
      return { ok: false, error: "unknown-message" };
  }
}

if (api.runtime?.onMessage) {
  api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleMessage(message)
      .then((response) => sendResponse(response))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  });
}

async function initialize() {
  await refreshConfig({ force: true });
  await collectStats();
}

if (api.runtime?.onInstalled) api.runtime.onInstalled.addListener(() => void initialize());
if (api.runtime?.onStartup) api.runtime.onStartup.addListener(() => void initialize());
if (api.tabs?.onActivated) {
  // Opening a tab is a natural moment to refresh the badge; don't scan rules here.
  api.tabs.onActivated.addListener(() => {
    setTimeout(() => void collectStats().catch(() => {}), 2_500);
  });
}
void initialize();
