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
const MAX_SELECTORS_PER_PAGE = 14_000;
const MAX_GENERIC_PER_PAGE = 9_000;
// Give generic cosmetics to the categories that actually need them. Ads and
// annoyances carry most generic selectors; trackers and social lists are small.
const GENERIC_BUDGET = { general: 4_200, privacy: 700, social: 250, other: 2_800, custom: 400, security: 100, plus: 950 };
const TELEMETRY_KEYS = [
  "wallsRemoved",
  "scrollRestored",
  "blockedAds",
  "blockedTrackers",
  "blockedMalicious",
  "blockedSocial",
  "blockedAnnoyances",
];
const BLOCK_KEYS = ["blockedAds", "blockedTrackers", "blockedMalicious", "blockedSocial", "blockedAnnoyances"];

const CATEGORY_SETTING = {
  general: "blockAds",
  privacy: "blockTrackers",
  social: "blockSocial",
  other: "blockAnnoyances",
  custom: "blockCustom",
  security: "blockSecurity",
  plus: "plusActive",
};

const DEFAULT_CONFIG = {
  language: "es",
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
  plusActive: false,
  plusUnlocked: false,
  viewMode: "auto",
};

let cachedConfig = null;
let configFetchedAt = 0;
let nativeSyncTimer = null;
let collectTimer = null;
let applyingRulesets = Promise.resolve();
let lastRulesetError = null;

function normaliseConfig(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const config = { ...DEFAULT_CONFIG, ...input };
  config.blockAds = config.blockAds !== false;
  config.blockTrackers = config.blockTrackers !== false;
  config.blockSocial = config.blockSocial !== false;
  config.blockAnnoyances = config.blockAnnoyances !== false;
  config.blockCustom = config.blockCustom !== false;
  config.blockSecurity = config.blockSecurity !== false;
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
    blockAds: config.blockAds,
    blockTrackers: config.blockTrackers,
    blockSocial: config.blockSocial,
    blockAnnoyances: config.blockAnnoyances,
    blockCustom: config.blockCustom,
    blockSecurity: config.blockSecurity,
    bypassEnabled: config.bypassEnabled,
    bypassAdvanced: config.bypassAdvanced,
    removeModals: config.removeModals,
    restoreScroll: config.restoreScroll,
    countCleaned: config.countCleaned,
    plusActive: config.plusActive,
    viewMode: config.viewMode,
    extensionStates: config.extensionStates && typeof config.extensionStates === "object" ? config.extensionStates : {},
    dnsActive: typeof config.dnsActive === "boolean" ? config.dnsActive : null,
  };
}

function parseObject(text) {
  if (text && typeof text === "object") return text;
  if (typeof text !== "string" || !text.trim()) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch (_error) {
    return null;
  }
}

function settingsForNative(config) {
  const { extensionStates, dnsActive, ...rest } = config;
  return rest;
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
    // The app writes these two values to the shared App Group so every
    // extension popup can warn when a category is off in Safari.
    const sharedStates = parseObject(native.extensionStates);
    if (sharedStates) config.extensionStates = sharedStates;
    if (typeof native.dnsActive === "boolean") config.dnsActive = native.dnsActive;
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
  if (!api.declarativeNetRequest) return true;
  const desired = desiredRulesets(config);
  let currentlyEnabled;
  try {
    currentlyEnabled = new Set(await api.declarativeNetRequest.getEnabledRulesets());
  } catch (_error) {
    lastRulesetError = "rules-unavailable";
    return false;
  }
  const enableRulesetIds = [...desired].filter((id) => !currentlyEnabled.has(id));
  const disableRulesetIds = [...currentlyEnabled].filter((id) => !desired.has(id));
  try {
    if (enableRulesetIds.length || disableRulesetIds.length) {
      await api.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
    }
    lastRulesetError = null;
    return true;
  } catch (_error) {
    lastRulesetError = "rules-update-failed";
    return false;
  }
}

function queueApplyRulesets(config) {
  applyingRulesets = applyingRulesets.then(() => applyRulesets(config)).catch(() => {});
  return applyingRulesets;
}

/** Return cosmetic selectors for one hostname, already capped for performance. */
function cosmeticForHost(hostname, config) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!host) return { selectors: [], groups: [], dynamic: [] };

  const suffixes = [];
  const parts = host.split(".");
  for (let index = 0; index <= parts.length - 2; index += 1) {
    suffixes.push(parts.slice(index).join("."));
  }
  if (parts.length === 1) suffixes.push(host);

  const activeCategories = CATEGORY_IDS.filter((categoryId) =>
    categoryId === "plus" ? config.plusActive : config[CATEGORY_SETTING[categoryId]] !== false,
  );

  const result = [];
  const groups = [];
  const picked = new Set();
  const globalExceptions = new Set();
  const candidates = [];

  for (const categoryId of activeCategories) {
    const bucket = COSMETIC[categoryId];
    if (!bucket) continue;
    const specific = new Set();
    const generic = new Set();
    const exceptions = new Set();
    for (const suffix of suffixes) {
      const specificList = bucket.specific && bucket.specific[suffix];
      if (specificList) for (const selector of specificList) specific.add(selector);
      const genericExceptions = bucket.genericExceptions && bucket.genericExceptions[suffix];
      if (genericExceptions) for (const selector of genericExceptions) globalExceptions.add(selector);
      const specificExceptions = bucket.specificExceptions && bucket.specificExceptions[suffix];
      if (specificExceptions) for (const selector of specificExceptions) globalExceptions.add(selector);
    }
    if (bucket.generic) for (const selector of bucket.generic) generic.add(selector);
    candidates.push({ categoryId, specific: [...specific], generic: [...generic], exceptions });
  }

  const add = (bucket, selector, categoryId) => {
    if (result.length >= MAX_SELECTORS_PER_PAGE || picked.has(selector) || globalExceptions.has(selector) || bucket.exceptions.has(selector)) return false;
    picked.add(selector);
    result.push(selector);
    bucket.added.push(selector);
    return true;
  };

  // Give each active category a fixed generic budget so ads and annoyances
  // get enough rules without starving the others.
  const fallbackBudget = Math.max(250, Math.floor(MAX_GENERIC_PER_PAGE / Math.max(1, candidates.length)));
  for (const bucket of candidates) {
    bucket.added = [];
    const categoryBudget = Math.min(fallbackBudget * 4, GENERIC_BUDGET[bucket.categoryId] || fallbackBudget);
    let categoryGeneric = 0;
    for (const selector of bucket.specific) add(bucket, selector, bucket.categoryId);
    for (const selector of bucket.generic) {
      if (categoryGeneric >= categoryBudget) break;
      if (add(bucket, selector, bucket.categoryId)) categoryGeneric += 1;
    }
    if (bucket.added.length) groups.push({ category: bucket.categoryId, selectors: bucket.added });
  }
  // The userscript removes dynamic ads with an observer. Send only the first
  // batch of selectors: enough for common ad slots and host-specific rules,
  // without posting tens of thousands of strings to every page.
  const dynamic = result.slice(0, 1_500);
  return { selectors: result, groups, dynamic };
}

function ruleCategory(ruleId) {
  const id = Number(ruleId);
  if (!Number.isFinite(id) || id <= 0) return null;
  for (const [categoryId, category] of Object.entries(RULES_INDEX.categories || {})) {
    for (const chunk of category.chunks || []) {
      if (typeof chunk.startId === "number" && typeof chunk.endId === "number" && id >= chunk.startId && id <= chunk.endId) {
        return categoryId;
      }
    }
  }
  return null;
}

function addBlockedToStats(stats, categoryId, amount) {
  const add = Math.max(0, Number(amount) || 0);
  if (!add) return;
  // Rules index categories: general, other, custom, privacy, social, security, plus.
  if (categoryId === "privacy" || categoryId === "trackers") stats.blockedTrackers = (Number(stats.blockedTrackers) || 0) + add;
  else if (categoryId === "security" || categoryId === "malicious") stats.blockedMalicious = (Number(stats.blockedMalicious) || 0) + add;
  else if (categoryId === "social") stats.blockedSocial = (Number(stats.blockedSocial) || 0) + add;
  else if (categoryId === "other" || categoryId === "annoyances") stats.blockedAnnoyances = (Number(stats.blockedAnnoyances) || 0) + add;
  else stats.blockedAds = (Number(stats.blockedAds) || 0) + add;
}

async function collectNetworkMatches(stats) {
  if (!api.declarativeNetRequest?.getMatchedRules) return false;
  const since = Number(stats.lastMatchedAt) || 0;
  try {
    const response = await api.declarativeNetRequest.getMatchedRules(since > 0 ? { since } : {});
    const matches = Array.isArray(response) ? response : response?.ruleMatches || [];
    let newest = since;
    for (const match of matches) {
      const time = Number(match.timeStamp || match.timeStampMs || 0);
      if (since > 0 && time > 0 && time <= since) continue;
      const category = ruleCategory(match.ruleId ?? match.rule?.id);
      addBlockedToStats(stats, category, 1);
      if (time > newest) newest = time;
    }
    if (newest > since) stats.lastMatchedAt = newest;
    else if (matches.length && !since) stats.lastMatchedAt = Date.now();
    return true;
  } catch (_error) {
    return false;
  }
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

  const stored = await storageGet(["stats"]);
  const previous = stored.stats && typeof stored.stats === "object" ? stored.stats : {};
  const stats = {
    blockedAds: Math.max(0, Number(previous.blockedAds) || 0),
    blockedTrackers: Math.max(0, Number(previous.blockedTrackers) || 0),
    blockedMalicious: Math.max(0, Number(previous.blockedMalicious) || 0),
    blockedSocial: Math.max(0, Number(previous.blockedSocial) || 0),
    blockedAnnoyances: Math.max(0, Number(previous.blockedAnnoyances) || 0),
    wallsRemoved: Math.max(0, Number(previous.wallsRemoved) || 0),
    scrollRestored: Math.max(0, Number(previous.scrollRestored) || 0),
    lastMatchedAt: Math.max(0, Number(previous.lastMatchedAt) || 0),
    updatedAt: Number(previous.updatedAt) || Date.now(),
  };
  const hadNetworkMatches = await collectNetworkMatches(stats);
  let recentBlocked = 0;
  for (const key of BLOCK_KEYS) recentBlocked += stats[key];
  // Older builds only exposed a combined counter. Keep it if no breakdown exists yet.
  if (!recentBlocked && Number(previous.recentBlocked) > 0 && !hadNetworkMatches) {
    recentBlocked = Number(previous.recentBlocked);
  }
  stats.activeRules = activeNetwork;
  stats.activeCosmetic = activeCosmetic;
  stats.activeTotal = activeNetwork + activeCosmetic;
  stats.enabledCategories = enabledCategories;
  stats.recentBlocked = recentBlocked;
  stats.plusActive = config.plusActive;
  stats.updatedAt = Date.now();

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
  }, 1_200);
}

// Fold fresh network matches into the counters without rescanning on every
// single event. Cheap enough for a background worker and battery friendly.
function scheduleCollect(delay = 3_000) {
  if (collectTimer) return;
  collectTimer = setTimeout(() => {
    collectTimer = null;
    void collectStats().catch(() => {});
  }, delay);
}

async function recordTelemetry(telemetry) {
  const input = telemetry && typeof telemetry === "object" ? telemetry : {};
  const stored = await storageGet(["stats"]);
  const previous = stored.stats && typeof stored.stats === "object" ? stored.stats : {};
  const stats = {
    ...previous,
    blockedAds: Math.max(0, Number(previous.blockedAds) || 0),
    blockedTrackers: Math.max(0, Number(previous.blockedTrackers) || 0),
    blockedMalicious: Math.max(0, Number(previous.blockedMalicious) || 0),
    blockedSocial: Math.max(0, Number(previous.blockedSocial) || 0),
    blockedAnnoyances: Math.max(0, Number(previous.blockedAnnoyances) || 0),
    wallsRemoved: Math.max(0, Number(previous.wallsRemoved) || 0),
    scrollRestored: Math.max(0, Number(previous.scrollRestored) || 0),
    updatedAt: Date.now(),
  };
  for (const key of TELEMETRY_KEYS) {
    const value = Math.max(0, Math.min(250, Number(input[key]) || 0));
    if (value) stats[key] += value;
  }
  stats.recentBlocked = BLOCK_KEYS.reduce((sum, key) => sum + (Number(stats[key]) || 0), 0);
  await storageSet({ stats });
  scheduleNativeSync();
  scheduleCollect(2_500);
}

async function getConfigForContent(hostname) {
  // Re-read often enough that a change made in the app applies on the next
  // page load, but skip the native round-trip when the settings are still
  // fresh: this runs on every page load and must stay cheap.
  const force = !cachedConfig || Date.now() - configFetchedAt > 15_000;
  const config = await refreshConfig({ force });
  const cosmetic = cosmeticForHost(hostname, config);
  return {
    ok: true,
    extensionCategory: RULES_INDEX.extensionCategory || "general",
    config: publicConfig(config),
    cosmetic: cosmetic.selectors,
    cosmeticGroups: cosmetic.groups,
    cosmeticDynamic: cosmetic.dynamic,
  };
}

async function updateConfig(patch) {
  // Use the cached config so a toggle answers at once. The native sync runs in
  // the background and must never block the popup.
  const current = cachedConfig || (await refreshConfig());
  const merged = normaliseConfig({
    ...current,
    ...(patch && typeof patch === "object" ? patch : {}),
    plusActive: current.plusActive,
    extensionStates: current.extensionStates,
    dnsActive: current.dnsActive,
  });
  cachedConfig = merged;
  configFetchedAt = Date.now();
  await storageSet({ config: merged });
  queueApplyRulesets(merged);
  void nativeRequest("saveSettings", { settings: JSON.stringify(settingsForNative(merged)) });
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
    case "heartbeat":
      void nativeRequest("heartbeat");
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
      const refreshed = await refreshConfig({ force: true });
      const applied = await applyRulesets(refreshed);
      const stats = await collectStats();
      return applied
        ? { ok: true, stats }
        : { ok: false, error: lastRulesetError || "rules-failed", stats };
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
  try {
    await refreshConfig({ force: true });
    await collectStats();
  } catch (_error) {
    // Blocking still works from stored settings if native/storage is unavailable.
  }
}

if (api.runtime?.onInstalled) api.runtime.onInstalled.addListener(() => void initialize());
if (api.runtime?.onStartup) api.runtime.onStartup.addListener(() => void initialize());
if (api.tabs?.onActivated) {
  // Opening a tab is a natural moment to refresh the badge; don't scan rules here.
  api.tabs.onActivated.addListener(() => {
    setTimeout(() => void collectStats().catch(() => {}), 2_500);
  });
}
if (api.alarms?.create) {
  try {
    api.alarms.create("murocero-stats", { periodInMinutes: 1 });
  } catch (_error) {
    // Alarms are a battery-friendly fallback; telemetry still syncs live.
  }
  api.alarms.onAlarm?.addListener((alarm) => {
    if (alarm && alarm.name === "murocero-stats") void collectStats().catch(() => {});
  });
}
void initialize();
