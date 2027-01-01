/* MuroCero — home: protection dashboard with live statistics. */

const EXTENSION_CATEGORIES = [
  { id: "general", setting: "blockAds", icon: "shieldCheck", tint: "blue", labelKey: "cat.general", subKey: "cat.generalSub" },
  { id: "other", setting: "blockAnnoyances", icon: "bell", tint: "orange", labelKey: "cat.other", subKey: "cat.otherSub" },
  { id: "custom", setting: "blockCustom", icon: "sliders", tint: "violet", labelKey: "cat.custom", subKey: "cat.customSub" },
  { id: "privacy", setting: "blockTrackers", icon: "eyeOff", tint: "teal", labelKey: "cat.privacy", subKey: "cat.privacySub" },
  { id: "social", setting: "blockSocial", icon: "share", tint: "pink", labelKey: "cat.social", subKey: "cat.socialSub" },
  { id: "security", setting: "blockSecurity", icon: "lock", tint: "mint", labelKey: "cat.security", subKey: "cat.securitySub" },
];

function catalogData() {
  return globalThis.MUROCERO_CATALOG || {
    version: "2.0.5",
    builtAt: "",
    categories: {},
    totals: { free: 0, plus: 0, network: 0, cosmetic: 0 },
  };
}

function activeRuleStats() {
  const catalog = catalogData();
  const map = {};
  for (const category of EXTENSION_CATEGORIES) map[category.id] = category.setting;
  let active = 0;
  let freeBase = 0;
  let plusBase = 0;
  for (const [id, category] of Object.entries(catalog.categories || {})) {
    if (category.free) {
      freeBase += category.total || 0;
      if (id === "plus" || settings[map[id]] !== false) active += category.total || 0;
    } else {
      plusBase += category.total || 0;
      if (isPlus()) active += category.total || 0;
    }
  }
  return { active, freeBase, plusBase, freeTotal: catalog.totals?.free || freeBase, plusTotal: catalog.totals?.plus || plusBase };
}

function nativeStats() {
  const live = (ui.native && ui.native.stats) || {};
  const cached = (ui && ui.cachedStats) || {};
  const merged = { ...cached };
  for (const [key, value] of Object.entries(live)) {
    if (typeof value === "number" && typeof cached[key] === "number") merged[key] = Math.max(cached[key], value);
    else merged[key] = value;
  }
  return merged;
}

function extensionInfo() {
  const raw = ui.native.extensions && typeof ui.native.extensions === "object" ? ui.native.extensions : {};
  const states = {};
  const entries = EXTENSION_CATEGORIES.map((category) => {
    const state = raw[category.id] === true ? true : raw[category.id] === false ? false : null;
    states[category.id] = state;
    return { ...category, state };
  });
  const off = entries.filter((entry) => entry.state === false);
  const known = entries.filter((entry) => entry.state !== null);
  const allOn = entries.length > 0 && off.length === 0 && entries.every((entry) => entry.state === true);
  return { entries, states, off, known, allOn, anyKnown: known.length > 0 };
}

function dnsInfo() {
  const active = ui.native.dnsActive;
  if (active === true) return { on: true, label: t("dns.statusOn") };
  if (active === false) return { on: false, label: t("dns.statusOff") };
  return { on: null, label: t("dns.statusChecking") };
}

function protectionInfo() {
  const filtersOn = filtersAllOn();
  const ext = extensionInfo();
  const safariState = ext.allOn ? "on" : ext.anyKnown ? "off" : "unknown";
  const dns = dnsInfo();
  return { active: filtersOn && ext.allOn, filtersOn, safariState, ext, dns };
}

function statusInfo() {
  const info = protectionInfo();
  return { on: info.ext.allOn, label: t(info.ext.allOn ? "home.on" : "home.off") };
}

function homeSubtitleMarkup(info) {
  const safari = info.safariState === "on"
    ? { cls: "is-good", text: t("home.safariOn") }
    : info.safariState === "off"
      ? { cls: "is-warn", text: t("home.safariOff") }
      : { cls: "is-dim", text: t("home.safariUnknown") };
  const dns = info.dns.on === true
    ? { cls: "is-good", text: t("home.dnsOn") }
    : info.dns.on === false
      ? { cls: "is-warn", text: t("home.dnsOff") }
      : { cls: "is-dim", text: t("home.dnsUnknown") };
  return `<span class="blk-sub-item ${safari.cls}">Safari: ${safari.text}</span><span class="blk-sub-sep">·</span><span class="blk-sub-item ${dns.cls}">DNS: ${dns.text}</span>`;
}

function homeWarningMarkup(info) {
  const openSafari = `<button class="blk-warning-btn" type="button" data-action="open-safari-settings">${icon("external", 14)}<span>${t("home.openSafari")}</span></button>`;
  if (info.ext.off.length) {
    const names = info.ext.off.map((entry) => t(entry.labelKey)).join(", ");
    return `<div class="blk-warning is-off" role="alert">${icon("alert", 18)}<div class="blk-warning-copy"><p>${escapeHtml(formatTemplate(t("home.warnExtensions"), { list: names }))}</p>${openSafari}</div></div>`;
  }
  if (!Native.available) {
    return `<div class="blk-warning is-info">${icon("info", 18)}<div class="blk-warning-copy"><p>${t("home.previewNote")}</p></div></div>`;
  }
  if (!info.ext.anyKnown) {
    return `<div class="blk-warning" role="alert">${icon("alert", 18)}<div class="blk-warning-copy"><p>${t("home.warnUnknown")}</p>${openSafari}</div></div>`;
  }
  if (!info.filtersOn) {
    return `<div class="blk-warning is-info">${icon("info", 18)}<div class="blk-warning-copy"><p>${t("home.warnPaused")}</p></div></div>`;
  }
  return "";
}

function categoryStateInfo(category, info) {
  if (settings[category.setting] === false) return { cls: "is-paused", key: "home.catStatePaused" };
  const state = info.ext.states[category.id];
  if (state === true) return { cls: "is-active", key: "home.catStateOn" };
  if (state === false) return { cls: "is-off", key: "home.catStateOff" };
  return { cls: "is-unknown", key: "home.catStateUnknown" };
}

function categoriesMarkup(info) {
  return info.ext.entries.map((category) => {
    const state = categoryStateInfo(category, info);
    const checked = settings[category.setting] !== false;
    const name = t(category.labelKey);
    return `<div class="blk-cat ${state.cls}">
      <span class="tile tile-${category.tint}">${icon(category.icon, 17)}</span>
      <div class="blk-cat-copy">
        <span class="blk-cat-name">${name}</span>
        <span class="blk-cat-state"><span class="blk-cat-dot"></span>${t(state.key)}</span>
      </div>
      <button class="switch" type="button" role="switch" aria-checked="${checked ? "true" : "false"}" data-toggle="${category.setting}" aria-label="${escapeHtml(formatTemplate(t("home.catAria"), { name }))}"><span class="switch-knob"></span></button>
    </div>`;
  }).join("");
}

function dnsCardMarkup(info) {
  const cls = info.dns.on === true ? "is-on" : info.dns.on === false ? "is-off" : "is-unknown";
  const sub = info.dns.on === true ? t("dns.cardSubActive") : info.dns.on === false ? t("dns.cardSubOff") : t("dns.cardSubUnknown");
  return `<button class="blk-dns-card ${cls}" type="button" data-action="open-dns" aria-label="${escapeHtml(t("dns.title"))}">
    <span class="blk-dns-ic">${icon("dns", 21)}</span>
    <span class="blk-dns-copy"><strong>${t("dns.cardTitle")}</strong><span>${sub}</span></span>
    <span class="blk-dns-arrow">${icon("chevronRight", 18)}</span>
  </button>`;
}

function liveStatsMarkup(stats, rules) {
  const locale = localeCode();
  const fmt = (value) => formatNumber(value, locale);
  const compact = (value) => formatCompact(value, locale);
  const plus = isPlus();
  const cells = [
    ["blockedAds", "eyeOff", "violet", "stats.ads"],
    ["blockedTrackers", "shieldCheck", "blue", "stats.trackers"],
    ["blockedAnnoyances", "bell", "orange", "stats.annoyances"],
    ["blockedMalicious", "lock", "red", "stats.malicious"],
    ["wallsRemoved", "wall", "mint", "stats.wallsCount"],
  ].map(([key, ic, tint, labelKey]) => {
    const value = Number(stats[key]) || 0;
    return `<div class="live-cell" title="${fmt(value)}">
      <span class="live-ic tile tile-${tint}">${icon(ic, 18)}</span>
      <strong class="live-value" data-stat="${key}">${compact(value)}</strong>
      <span class="live-label">${t(labelKey)}</span>
    </div>`;
  }).join("");

  return `<section class="live-stats" aria-label="${escapeHtml(t("stats.boxAria"))}">
    <header class="live-head">
      <div class="live-head-copy">
        <h2>${t("stats.boxTitle")}</h2>
        <span class="live-badge"><span class="live-dot" aria-hidden="true"></span>${t("stats.live")}</span>
      </div>
      <button class="live-plan-btn ${plus ? "is-plus" : ""}" type="button" data-action="open-plus" aria-label="${t("stats.planAria")}">
        ${icon(plus ? "crown" : "gift", 15)}<span>${plus ? t("stats.planPlus") : t("stats.planFree")}</span>${icon("chevronRight", 15)}
      </button>
    </header>
    <div class="live-grid">${cells}</div>
    <p class="live-foot" id="stats-foot">${escapeHtml(formatTemplate(t("stats.boxFoot"), {
      rules: fmt(rules.active),
      scroll: fmt(Number(stats.scrollRestored) || 0),
    }))}</p>
  </section>`;
}

function renderHome() {
  const rules = activeRuleStats();
  const stats = nativeStats();
  const info = protectionInfo();
  const reloadLabel = ui.reloadingFilters ? t("set.reloadingFilters") : t("set.reloadFilters");

  return `
  <main class="page home blocker-page" id="main">
    <div class="home-top">
      <section class="blk-hero" aria-labelledby="hero-title">
        <div class="blk-trio" aria-hidden="true">
          <div class="blk-trio-item ${info.filtersOn ? "is-on" : ""}"><span class="blk-trio-icon">${icon("shieldCheck", 20)}</span><span>${t("home.trioShield")}</span></div>
          <div class="blk-trio-item ${info.active ? "is-on" : ""}"><span class="blk-trio-icon">${icon("speed", 20)}</span><span>${t("home.trioSpeed")}</span></div>
          <div class="blk-trio-item ${settings.blockTrackers !== false ? "is-on" : ""}"><span class="blk-trio-icon">${icon("eyeOff", 20)}</span><span>${t("home.trioPrivacy")}</span></div>
        </div>
        <div class="blk-switch-wrap">
          <button class="blk-switch ${info.active ? "is-on" : ""}" id="big-switch" type="button" data-action="toggle-blocking" aria-pressed="${info.active}" aria-label="${escapeHtml(t(info.active ? "home.switchAriaOn" : "home.switchAriaOff"))}">
            <span class="blk-switch-ring"></span>
            <span class="blk-switch-knob">${icon("power", 44)}</span>
          </button>
        </div>
        <h1 id="hero-title" class="blk-title">${t(info.active ? "home.on" : "home.off")}</h1>
        <p class="blk-sub" id="hero-subtitle">${homeSubtitleMarkup(info)}</p>
        <div id="home-warning" class="blk-warning-wrap">${homeWarningMarkup(info)}</div>
        <div class="blk-actions">
          <button class="blk-quick-green ${info.filtersOn ? "is-on" : ""}" id="quick-power" type="button" data-action="toggle-blocking">
            ${icon("power", 17)}<span>${t(info.filtersOn ? "home.quickOn" : "home.quickOff")}</span>
          </button>
          <button class="blk-ghost" type="button" data-action="open-dns">${icon("dns", 17)}<span>${t("dns.title")}</span></button>
          <button class="blk-ghost" type="button" data-action="open-tutorial">${icon("book", 17)}<span>${t("nav.tutorial")}</span></button>
        </div>
      </section>

      <aside class="home-side">
        <div id="dns-card-wrap">${dnsCardMarkup(info)}</div>
        <section class="home-quick" aria-label="${t("home.quickTitle")}">
          <button class="home-download-btn ${ui.dnsDownloadBusy ? "is-busy" : ""}" id="dns-download-btn" type="button" data-action="download-dns" ${ui.dnsDownloadBusy ? "disabled" : ""}>
            <span class="home-download-ic">${icon("download", 21)}</span>
            <span class="home-download-copy"><strong>${t("dns.download")}</strong><small>${t("dns.downloadSub")}</small></span>
            <span class="home-download-arrow">${icon("chevronRight", 18)}</span>
          </button>
          <button class="home-reset-btn ${ui.reloadingFilters ? "is-busy" : ""}" id="home-reload-filters" type="button" data-action="reload-filters" ${ui.reloadingFilters ? "disabled" : ""}>
            ${icon("refresh", 17)}<span>${reloadLabel}</span>
          </button>
        </section>
      </aside>
    </div>

    ${liveStatsMarkup(stats, { active: Number(stats.activeTotal) > 0 ? Number(stats.activeTotal) : rules.active })}

    <section class="blk-section" aria-labelledby="cat-title">
      <div class="blk-section-head">
        <div>
          <h2 id="cat-title">${t("home.catTitle")}</h2>
          <p>${t("home.catLead")}</p>
        </div>
        <button class="blk-section-btn" type="button" data-action="reload-filters" ${ui.reloadingFilters ? "disabled" : ""}>
          ${icon("refresh", 15)}<span>${reloadLabel}</span>
        </button>
      </div>
      <div class="blk-cat-grid" id="cat-grid">${categoriesMarkup(info)}</div>
    </section>

    <footer class="home-footer">
      <p>${t("footer.line")}</p>
      <p class="footer-small">${t("footer.small")} · v${escapeHtml(catalogData().version || "2.0.5")}</p>
    </footer>
  </main>`;
}
