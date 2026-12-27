/* MuroCero — home / dashboard view. */

function catalogData() {
  return globalThis.MUROCERO_CATALOG || {
    version: "1.0.0",
    builtAt: "",
    categories: {},
    totals: { free: 0, plus: 0, network: 0, cosmetic: 0 },
  };
}

function activeRuleStats() {
  const catalog = catalogData();
  const map = { ads: "blockAds", trackers: "blockTrackers", social: "blockSocial", annoyances: "blockAnnoyances" };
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
  return (ui.native && ui.native.stats) || {};
}

function statusInfo() {
  const enabled = ui.native.extensionEnabled;
  if (enabled === true) return { on: true, label: t("hero.statusOn") };
  return { on: false, label: t("hero.statusPending") };
}

function statCard(iconName, tint, label, value, hint, extra = "") {
  return `<div class="stat-card" ${extra}>
    <div class="stat-top"><span class="tile tile-${tint}">${icon(iconName, 20)}</span></div>
    <div class="stat-value" title="${value}">${value}</div>
    <div class="stat-label">${label}</div>
    <div class="stat-hint">${hint}</div>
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
  const plusDelta = rules.plusTotal;

  return `
  <main class="page home" id="main">
    <section class="hero-card" aria-labelledby="hero-title">
      <div class="hero-glow g1"></div>
      <div class="hero-glow g2"></div>
      <div class="hero-copy">
        <span class="eyebrow">${icon("sparkles", 14)}<span>${t("hero.badge")}</span></span>
        <h1 id="hero-title">${t("hero.titleA")} <span class="grad-text">${t("hero.titleB")}</span></h1>
        <p class="hero-lead">${t("hero.lead")}</p>
        <div class="hero-actions">
          <button class="btn btn-hero-primary" type="button" data-action="${isOn.on ? "open-tutorial" : "open-tutorial-activate"}">
            ${icon(isOn.on ? "book" : "shieldCheck", 18)}<span>${isOn.on ? t("hero.ctaActive") : t("hero.ctaActivate")}</span>
          </button>
          <button class="btn btn-hero-ghost" type="button" data-action="open-plus">
            ${icon("sparkles", 17)}<span>${t("hero.ctaPlus")}</span>
          </button>
        </div>
        <div class="hero-status">
          <span class="status-dot ${isOn.on ? "on" : "pending"}"></span>
          <span>${isOn.label}</span>
          <span class="dot-sep">·</span>
          <span>${t("hero.statusNote")}</span>
        </div>
      </div>
      ${heroArt()}
    </section>

    <section class="stats-grid" aria-label="${t("stats.rules")}">
      ${statCard("layers", "blue", t("stats.rules"), fmt(rules.active), t("stats.rulesHint"))}
      ${statCard("eyeOff", "violet", t("stats.blocked"), compact(Number(stats.recentBlocked) || 0), t("stats.blockedHint"), 'title="' + fmt(Number(stats.recentBlocked) || 0) + '"')}
      ${statCard("wall", "mint", t("stats.walls"), compact(Number(stats.wallsRemoved) || 0), t("stats.wallsHint"), 'title="' + fmt(Number(stats.wallsRemoved) || 0) + '"')}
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

    <section class="section" aria-labelledby="features-title">
      <div class="section-head">
        <span class="eyebrow eyebrow-light">${t("features.eyebrow")}</span>
        <h2 id="features-title">${t("features.title")}</h2>
        <p>${t("features.lead")}</p>
      </div>
      <div class="feature-grid">
        <article class="feature-card">
          <span class="tile tile-lg tile-blue">${icon("layers", 24)}</span>
          <h3>${t("features.nativeTitle")}</h3>
          <p>${t("features.nativeText")}</p>
        </article>
        <article class="feature-card">
          <span class="tile tile-lg tile-violet">${icon("eyeOff", 24)}</span>
          <h3>${t("features.bypassTitle")}</h3>
          <p>${t("features.bypassText")}</p>
        </article>
        <article class="feature-card">
          <span class="tile tile-lg tile-orange">${icon("bolt", 24)}</span>
          <h3>${t("features.speedTitle")}</h3>
          <p>${t("features.speedText")}</p>
        </article>
      </div>
    </section>

    <section class="promise-card" aria-labelledby="promise-title">
      <div class="promise-copy">
        <span class="eyebrow eyebrow-light">${icon("heart", 14)}<span>${t("promise.eyebrow")}</span></span>
        <h2 id="promise-title">${t("promise.title")}</h2>
        <p>${t("promise.text")}</p>
        <p class="promise-note">${icon("info", 15)}<span>${t("promise.note")}</span></p>
      </div>
      <div class="promise-board">
        <div class="promise-row">
          <div class="promise-row-head">
            <span class="badge badge-free">${t("promise.freeBadge")}</span>
            <span class="promise-check">${icon("check", 16)}</span>
          </div>
          <strong>${t("promise.freeTitle")}</strong>
          <p>${t("promise.freeText")}</p>
        </div>
        <button class="promise-row promise-row-plus" type="button" data-action="open-plus">
          <div class="promise-row-head">
            <span class="badge badge-plus">${icon("sparkles", 12)}${t("promise.plusBadge")}</span>
            <span class="promise-arrow">${icon("arrowRight", 17)}</span>
          </div>
          <strong>${t("promise.plusTitle")}</strong>
          <p>${formatTemplate(t("promise.plusText"), { plus: fmt(plusDelta) })}</p>
        </button>
      </div>
    </section>

    <footer class="home-footer">
      <p>${t("footer.line")}</p>
      <p class="footer-small">${t("footer.small")} · v${escapeHtml(catalog.version || "1.0.0")}</p>
    </footer>
  </main>`;
}
