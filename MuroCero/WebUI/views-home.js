/* MuroCero — home / dashboard view. */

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
  const plusDelta = rules.plusTotal;
  const allOn = filtersAllOn();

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
        <div class="hero-status" role="status" aria-live="polite">
          <span class="status-dot ${isOn.on ? "on" : "pending"}"></span>
          <span id="hero-status-text">${isOn.label}</span>
          <span class="dot-sep">·</span>
          <span>${t("hero.statusNote")}</span>
        </div>
      </div>
      ${heroArt()}
    </section>

    <section class="stats-grid" aria-label="${t("stats.rules")}">
      ${statCard("layers", "blue", t("stats.rules"), compact(rules.active), t("stats.rulesHint"), "", { stat: "rules" })}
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
        <button class="quick-btn" type="button" data-action="reload-filters">
          <span class="tile tile-blue">${icon("refresh", 20)}</span>
          <span class="quick-copy"><strong>${t("qa.restart")}</strong><span>${t("qa.restartSub")}</span></span>
        </button>
      </div>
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
      <p class="footer-small">${t("footer.small")} · v${escapeHtml(catalog.version || "2.0.0")}</p>
    </footer>
  </main>`;
}

/* Decorative art for the hero card: a shield guarding a small browser window. */
function heroArt() {
  return `<svg class="hero-art" viewBox="0 0 320 240" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="hero-g" x1="50" y1="26" x2="280" y2="216" gradientUnits="userSpaceOnUse">
        <stop stop-color="#5AC8FA"/><stop offset="0.55" stop-color="#0A84FF"/><stop offset="1" stop-color="#30D158"/>
      </linearGradient>
    </defs>
    <rect x="46" y="28" width="228" height="146" rx="18" fill="url(#hero-g)" fill-opacity="0.08"/>
    <rect x="46" y="28" width="228" height="146" rx="18" stroke="url(#hero-g)" stroke-opacity="0.4" stroke-width="1.6"/>
    <circle cx="68" cy="48" r="3.5" style="fill:var(--text); opacity:0.30"/>
    <circle cx="80" cy="48" r="3.5" style="fill:var(--text); opacity:0.22"/>
    <circle cx="92" cy="48" r="3.5" style="fill:var(--text); opacity:0.14"/>
    <rect x="66" y="66" width="92" height="10" rx="5" style="fill:var(--text); opacity:0.16"/>
    <rect x="66" y="88" width="140" height="8" rx="4" style="fill:var(--text); opacity:0.10"/>
    <rect x="66" y="106" width="112" height="8" rx="4" style="fill:var(--text); opacity:0.10"/>
    <rect x="66" y="132" width="64" height="26" rx="8" fill="url(#hero-g)" fill-opacity="0.14"/>
    <path d="M76 140h44M76 148h28" stroke="url(#hero-g)" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
    <rect x="206" y="132" width="48" height="26" rx="8" fill="url(#hero-g)" fill-opacity="0.14"/>
    <path d="M216 140h28M216 148h18" stroke="url(#hero-g)" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
    <path d="M226 128l8 34" stroke="#FF3B30" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>
    <g transform="translate(232 84)">
      <path d="M0 -34 26 -24v22c0 18-11 30-26 38-15-8-26-20-26-38v-22L0 -34Z" fill="url(#hero-g)" fill-opacity="0.18" stroke="url(#hero-g)" stroke-width="2.4"/>
      <path d="M-10 0l7 7 15-16" stroke="url(#hero-g)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>
  </svg>`;
}
