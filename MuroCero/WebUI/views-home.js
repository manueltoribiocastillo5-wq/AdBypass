/* MuroCero — home / blocker dashboard. */

function catalogData() {
  return globalThis.MUROCERO_CATALOG || {
    version: "2.0.0",
    builtAt: "",
    categories: {},
    totals: { free: 0, plus: 0, network: 0, cosmetic: 0 },
  };
}

function activeRuleStats() {
  const catalog = catalogData();
  const map = { ads: "blockAds", trackers: "blockTrackers", malicious: "blockTrackers", social: "blockSocial", annoyances: "blockAnnoyances" };
  let active = 0;
  let freeBase = 0;
  let plusBase = 0;
  for (const [id, category] of Object.entries(catalog.categories || {})) {
    if (category.free) {
      freeBase += category.total || 0;
      if (settings[map[id]] !== false) active += category.total || 0;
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

function statusInfo() {
  const enabled = ui.native.extensionEnabled;
  if (enabled === true) return { on: true, label: t("hero.statusOn") };
  return { on: false, label: t("hero.statusPending") };
}

function statCard(iconName, tint, label, value, hint, extra = "", stats = {}) {
  const attr = stats.stat ? ` data-stat="${stats.stat}"` : "";
  return `<div class="stat-card" ${extra}>
    <div class="stat-top"><span class="tile tile-${tint}">${icon(iconName, 20)}</span></div>
    <div class="stat-value"${attr} title="${value}">${value}</div>
    <div class="stat-label">${label}</div>
    <div class="stat-hint">${hint}</div>
    ${stats.detail ? `<div class="stat-detail"${stats.detailId ? ` id="${stats.detailId}"` : ""}>${stats.detail}</div>` : ""}
  </div>`;
}

function renderHome() {
  const catalog = catalogData();
  const rules = activeRuleStats();
  const stats = nativeStats();
  const isOn = statusInfo();
  const plus = isPlus();
  const locale = localeCode();
  const fmt = (value) => formatNumber(value, locale);
  const compact = (value) => formatCompact(value, locale);
  const allOn = filtersAllOn();

  return `
  <main class="page home blocker-page" id="main">
    <section class="hero-card blocker-hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <span class="eyebrow">${icon("shieldCheck", 14)}<span>${t("hero.badge")}</span></span>
        <h1 id="hero-title">${t("hero.titleA")} <span class="grad-text">${t("hero.titleB")}</span></h1>
        <p class="hero-lead">${t("hero.lead")}</p>
        <div class="hero-status" role="status" aria-live="polite">
          <span class="status-dot ${isOn.on ? "on" : "pending"}"></span>
          <span id="hero-status-text">${isOn.label}</span>
          <span class="dot-sep">·</span>
          <span>${t("hero.statusNote")}</span>
        </div>
        <div class="hero-actions">
          <button class="btn btn-hero-power ${allOn ? "is-on" : ""}" type="button" data-action="toggle-blocking" aria-pressed="${allOn}" aria-label="${t(allOn ? "qa.powerOn" : "qa.powerOff")}">
            ${icon(allOn ? "shieldCheck" : "ban", 18)}<span>${t(allOn ? "qa.powerOn" : "qa.powerOff")}</span>
          </button>
          <button class="btn btn-hero-primary" type="button" id="hero-cta-primary" data-action="${isOn.on ? "open-tutorial" : "open-tutorial-activate"}">
            ${icon(isOn.on ? "book" : "shieldCheck", 18)}<span>${isOn.on ? t("hero.ctaActive") : t("hero.ctaActivate")}</span>
          </button>
          <button class="btn btn-hero-ghost" type="button" data-action="open-plus">
            ${icon("sparkles", 17)}<span>${t("hero.ctaPlus")}</span>
          </button>
        </div>
      </div>
    </section>

    <section class="stats-grid" aria-label="${t("stats.rules")}">
      ${statCard("layers", "blue", t("stats.rules"), compact(rules.active), t("stats.rulesHint"), 'title="' + fmt(rules.active) + '"', { stat: "rules" })}
      ${statCard("eyeOff", "violet", t("stats.blocked"), compact(Number(stats.recentBlocked) || 0), t("stats.blockedHint"), 'title="' + fmt(Number(stats.recentBlocked) || 0) + '"', { stat: "blocked", detail: `<span id="blocked-breakdown">${blockedBreakdownText(stats)}</span>` })}
      ${statCard("wall", "mint", t("stats.walls"), compact(Number(stats.wallsRemoved) || 0), t("stats.wallsHint"), 'title="' + fmt(Number(stats.wallsRemoved) || 0) + '"', { stat: "walls", detail: `<span id="walls-detail">${formatTemplate(t("stats.wallsDetail"), { scroll: fmt(Number(stats.scrollRestored) || 0) })}</span>` })}
      <button class="stat-card plan-stat ${plus ? "is-plus" : ""}" type="button" data-action="open-plus" aria-label="${t("stats.planAria")}">
        <div class="stat-top">
          <span class="tile tile-${plus ? "gold" : "slate"}">${icon(plus ? "crown" : "gift", 20)}</span>
          <span class="plan-arrow">${icon("chevronRight", 18)}</span>
        </div>
        <div class="stat-value stat-value-text">${plus ? t("stats.planPlus") : t("stats.planFree")}</div>
        <div class="stat-label">${t("stats.plan")}</div>
        <div class="stat-hint">${plus ? t("stats.planHintPlus") : t("stats.planHintFree")}</div>
      </button>
    </section>

    <section class="quick-card" aria-labelledby="quick-title">
      <span class="eyebrow eyebrow-light" id="quick-title">${t("qa.eyebrow")}</span>
      <div class="quick-actions">
        <button class="quick-btn" type="button" data-action="toggle-all-filters">
          <span class="tile tile-${allOn ? "mint" : "slate"}">${icon(allOn ? "eyeOff" : "shieldCheck", 20)}</span>
          <span class="quick-copy"><strong>${t(allOn ? "qa.disable" : "qa.enable")}</strong><span>${t(allOn ? "qa.disableSub" : "qa.enableSub")}</span></span>
        </button>
        <button class="quick-btn" type="button" data-action="reload-filters" ${ui.reloadingFilters ? "disabled" : ""}>
          <span class="tile tile-blue">${icon("refresh", 20)}</span>
          <span class="quick-copy"><strong>${ui.reloadingFilters ? t("set.reloadingFilters") : t("qa.restart")}</strong><span>${t("qa.restartSub")}</span></span>
        </button>
      </div>
    </section>

    <footer class="home-footer">
      <p>${t("footer.line")}</p>
      <p class="footer-small">${t("footer.small")} · v${escapeHtml(catalog.version || "2.0.0")}</p>
    </footer>
  </main>`;
}
