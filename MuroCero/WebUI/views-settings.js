/* MuroCero — settings sheet. */

function switchControl(key, label, checked) {
  return `<button class="switch" type="button" role="switch" aria-checked="${checked ? "true" : "false"}" data-toggle="${key}" aria-label="${escapeHtml(label)}"><span class="switch-knob"></span></button>`;
}

function toggleRow(iconName, tint, key, title, subtitle) {
  const checked = settings[key] !== false;
  return `<div class="row">
    <span class="tile tile-${tint}">${icon(iconName, 18)}</span>
    <div class="row-copy"><span class="row-title">${title}</span><span class="row-sub">${subtitle}</span></div>
    ${switchControl(key, title, checked)}
  </div>`;
}

function actionRow(iconName, tint, title, subtitle, action, extra = "", right = icon("chevronRight", 18)) {
  return `<button class="row row-action ${extra}" type="button" data-action="${action}">
    <span class="tile tile-${tint}">${icon(iconName, 18)}</span>
    <span class="row-copy"><span class="row-title">${title}</span><span class="row-sub">${subtitle}</span></span>
    <span class="row-right">${right}</span>
  </button>`;
}

function settingsGroup(title, rows) {
  return `<section class="settings-group">
    <h3 class="group-title">${title}</h3>
    <div class="group-card">${rows.join("")}</div>
  </section>`;
}

function renderSettingsSheet() {
  const plus = isPlus();
  const theme = settings.theme || "auto";
  const lang = settings.language || "es";
  const catalog = catalogData();
  const rules = activeRuleStats();
  const locale = localeCode();
  const languageOptions = LANGUAGES.map((language) => `<option value="${language.code}" ${language.code === lang ? "selected" : ""}>${language.name}</option>`).join("");

  const themeRow = `<div class="row">
    <span class="tile tile-purple">${icon("sun", 18)}</span>
    <div class="row-copy"><span class="row-title">${t("set.theme")}</span><span class="row-sub">${theme === "auto" ? t("set.themeAuto") : theme === "light" ? t("set.themeLight") : t("set.themeDark")}</span></div>
    <div class="segmented icon-segmented" role="group" aria-label="${t("set.theme")}">
      ${[["auto", "auto", t("set.themeAuto")], ["light", "sun", t("set.themeLight")], ["dark", "moon", t("set.themeDark")]].map(([value, ic, label]) => `<button type="button" class="${theme === value ? "is-active" : ""}" data-action="set-theme" data-theme="${value}" aria-label="${label}" aria-pressed="${theme === value}" title="${label}">${icon(ic, 16)}</button>`).join("")}
    </div>
  </div>`;

  const languageRow = `<div class="row">
    <span class="tile tile-teal">${icon("globe", 18)}</span>
    <div class="row-copy"><span class="row-title">${t("set.language")}</span><span class="row-sub">${t("set.languageSub")}</span></div>
    <span class="select-wrap">${icon("chevronRight", 15, "select-chevron")}<select class="select" data-setting="language" aria-label="${t("set.language")}">${languageOptions}</select></span>
  </div>`;

  const advancedRow = plus
    ? toggleRow("sparkles", "violet", "bypassAdvanced", t("set.advanced"), t("set.advancedSub"))
    : `<button class="row row-action is-locked" type="button" data-action="open-plus" aria-label="${t("set.advanced")}: ${t("set.locked")}">
        <span class="tile tile-violet">${icon("sparkles", 18)}</span>
        <span class="row-copy"><span class="row-title">${t("set.advanced")} <span class="plus-badge">${icon("lock", 11)}${t("set.locked")}</span></span><span class="row-sub">${t("set.advancedSubPlus")}</span></span>
        <span class="row-right">${icon("chevronRight", 18)}</span>
      </button>`;

  const plusRows = plus
    ? [
        `<div class="row">
          <span class="tile tile-gold">${icon("crown", 18)}</span>
          <div class="row-copy"><span class="row-title">${t("set.plusActive")} <span class="active-dot"></span></span><span class="row-sub">${t("set.plusActiveSub")}</span></div>
        </div>`,
      ]
    : [
        `<button class="row row-action plus-row" type="button" data-action="open-plus">
          <span class="tile tile-violet">${icon("sparkles", 18)}</span>
          <span class="row-copy"><span class="row-title">${t("set.plusTitle")}</span><span class="row-sub">${t("set.plusSub")}</span></span>
          <span class="row-right"><span class="plus-badge plus-badge-solid">${t("plus.badge")}</span>${icon("chevronRight", 18)}</span>
        </button>`,
      ];

  const protectionRows = [
    toggleRow("shieldCheck", "blue", "blockAds", t("set.ads"), t("set.adsSub")),
    toggleRow("bell", "orange", "blockAnnoyances", t("set.annoyances"), t("set.annoyancesSub")),
    toggleRow("sliders", "violet", "blockCustom", t("set.custom"), t("set.customSub")),
    toggleRow("eyeOff", "teal", "blockTrackers", t("set.trackers"), t("set.trackersSub")),
    toggleRow("share", "pink", "blockSocial", t("set.social"), t("set.socialSub")),
    toggleRow("lock", "mint", "blockSecurity", t("set.security"), t("set.securitySub")),
    toggleRow("wall", "mint", "bypassEnabled", t("set.bypass"), t("set.bypassSub")),
    advancedRow,
    actionRow("dns", "teal", t("dns.title"), dnsInfo().on === true ? t("dns.cardSubActive") : dnsInfo().on === false ? t("dns.cardSubOff") : t("dns.cardSubUnknown"), "open-dns"),
    actionRow("external", "blue", t("set.openSafari"), t("set.openSafariSub"), "open-safari-settings"),
  ];

  const wallsRows = [
    toggleRow("wall", "pink", "removeModals", t("set.removeModals"), t("set.removeModalsSub")),
    toggleRow("scroll", "mint", "restoreScroll", t("set.restoreScroll"), t("set.restoreScrollSub")),
    toggleRow("layers", "slate", "countCleaned", t("set.countCleaned"), t("set.countCleanedSub")),
  ];

  const viewMode = settings.viewMode || "auto";
  const viewModeRow = `<div class="row">
    <span class="tile tile-blue">${icon("devices", 18)}</span>
    <div class="row-copy"><span class="row-title">${t("set.viewMode")}</span><span class="row-sub">${t("set.viewModeSub")}</span></div>
    <div class="segmented" role="group" aria-label="${t("set.viewMode")}">
      ${[["auto", t("set.viewAuto")], ["mobile", t("set.viewMobile")], ["desktop", t("set.viewDesktop")]].map(([value, label]) =>
        `<button type="button" class="${viewMode === value ? "is-active" : ""}" data-action="set-view-mode" data-mode="${value}" aria-pressed="${viewMode === value}">${label}</button>`
      ).join("")}
    </div>
  </div>`;

  const platformValue = settings.platform === "ios" || settings.platform === "macos" ? settings.platform : effectivePlatform();
  const platformRow = `<div class="row">
    <span class="tile tile-teal">${icon("devices", 18)}</span>
    <div class="row-copy"><span class="row-title">${t("set.platform")}</span><span class="row-sub">${t("set.platformSub")}</span></div>
    <div class="segmented" role="group" aria-label="${t("set.platform")}">
      ${[["ios", t("set.platformIos")], ["macos", t("set.platformMac")]].map(([value, label]) =>
        `<button type="button" class="${platformValue === value ? "is-active" : ""}" data-action="choose-platform" data-platform="${value}" aria-pressed="${platformValue === value}">${label}</button>`
      ).join("")}
    </div>
  </div>`;

  const appearanceRows = [
    themeRow,
    languageRow,
    platformRow,
    viewModeRow,
    toggleRow("bolt", "orange", "reduceMotion", t("set.reduceMotion"), t("set.reduceMotionSub")),
  ];

  const versionRow = `<div class="row">
    <span class="tile tile-slate">${icon("info", 18)}</span>
    <div class="row-copy"><span class="row-title">${t("set.version")}</span><span class="row-sub">${formatTemplate(t("set.versionSub"), { date: escapeHtml(catalog.builtAt || "—") })}</span></div>
    <span class="row-value">v${escapeHtml(catalog.version || "2.0.5")}</span>
  </div>`;

  const dataRows = [
    actionRow("trash", "red", t("set.reset"), t("set.resetSub"), "reset-confirm"),
    versionRow,
  ];
  return `<div class="overlay" data-action="backdrop">
    <div class="sheet settings-sheet" role="dialog" aria-modal="true" aria-labelledby="set-title">
      <header class="sheet-header">
        <div class="sheet-header-title"><span class="header-ic">${icon("sliders", 18)}</span><h2 id="set-title">${t("set.title")}</h2></div>
        <button class="close-btn" type="button" data-action="close-sheet" aria-label="${t("set.close")}">${icon("x", 18)}</button>
      </header>
      <div class="sheet-scroll settings-scroll">
        <p class="sheet-lead settings-lead">${t("set.lead")}</p>
        ${settingsGroup(t("set.groupProtection"), protectionRows)}
        ${settingsGroup(t("set.groupWalls"), wallsRows)}
        ${settingsGroup(t("set.groupAppearance"), appearanceRows)}
        ${settingsGroup(t("set.groupPlus"), plusRows)}
        ${settingsGroup(t("set.groupData"), dataRows)}
      </div>
    </div>
  </div>`;
}
