(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;
  const I18N = {
    es: {
      status: "Protección activa",
      statusOff: "Protección desactivada",
      hero: "Anuncios, rastreadores y muros anti-bloqueador, bajo control.",
      rules: "Reglas activas",
      blocked: "Bloqueos recientes",
      walls: "Muros retirados",
      free: "Gratis",
      plus: "Plus",
      ads: "Anuncios",
      adsSub: "Banners, vídeo y anuncios nativos",
      trackers: "Rastreadores",
      trackersSub: "Analítica, píxeles y perfilado",
      annoyances: "Molestias",
      annoyancesSub: "Avisos de cookies y ventanas emergentes",
      bypass: "Bypass básico",
      bypassSub: "Quita modales anti-bloqueador y restaura el scroll",
      advanced: "Bypass avanzado",
      advancedSub: "Detección más profunda de muros. Incluido en Plus",
      plusPill: "Plus",
      promise: "Gratis es la app completa. Plus solo añade mejoras.",
      hint: "Abre la app MuroCero para el tutorial y todos los ajustes.",
      locked: "El bypass avanzado es un extra de Plus. El bypass básico sigue activo en Gratis.",
      error: "No se pudo guardar el cambio. Inténtalo de nuevo.",
    },
    en: {
      status: "Protection is on",
      statusOff: "Protection is off",
      hero: "Ads, trackers and anti-adblock walls, under control.",
      rules: "Active rules",
      blocked: "Recent blocks",
      walls: "Walls removed",
      free: "Free",
      plus: "Plus",
      ads: "Ads",
      adsSub: "Banners, video and native ads",
      trackers: "Trackers",
      trackersSub: "Analytics, pixels and profiling",
      annoyances: "Annoyances",
      annoyancesSub: "Cookie notices and pop-ups",
      bypass: "Basic bypass",
      bypassSub: "Removes anti-adblock modals and restores scroll",
      advanced: "Advanced bypass",
      advancedSub: "Deeper wall detection. Included in Plus",
      plusPill: "Plus",
      promise: "Free is the complete app. Plus only adds extras.",
      hint: "Open the MuroCero app for the tutorial and all settings.",
      locked: "Advanced bypass is a Plus extra. Basic bypass stays on in Free.",
      error: "Could not save the change. Please try again.",
    },
  };

  let lang = "es";
  let config = null;
  let stats = null;
  let noteText = "";

  const $ = (id) => document.getElementById(id);

  function t(key) {
    return (I18N[lang] && I18N[lang][key]) || I18N.es[key] || key;
  }

  function compactNumber(value, locale) {
    const number = Number(value) || 0;
    try {
      if (number < 10000) return new Intl.NumberFormat(locale).format(number);
      return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(number);
    } catch (_error) {
      return String(number);
    }
  }

  function toggleRow(key, title, subtitle, checked, options = {}) {
    const locked = options.locked === true;
    const badge = options.badge ? `<span class="mini-pill">${options.badge}</span>` : "";
    return `
      <button class="toggle-row${locked ? " is-locked" : ""}" type="button" role="switch" aria-checked="${checked ? "true" : "false"}" data-key="${key}">
        <span class="toggle-copy">
          <strong>${title}${badge}</strong>
          <span>${subtitle}</span>
        </span>
        <span class="switch" aria-hidden="true"></span>
      </button>`;
  }

  function render() {
    if (!config || !stats) return;
    lang = config.language === "es" ? "es" : "en";
    const locale = lang === "es" ? "es-ES" : "en-US";
    document.documentElement.lang = lang;

    $("planPill").textContent = config.plusActive ? t("plus") : t("free");
    $("planPill").classList.toggle("is-plus", config.plusActive === true);
    const blockingOn = config.blockAds !== false || config.blockTrackers !== false || config.blockAnnoyances !== false || config.bypassEnabled !== false;
    const dot = document.querySelector(".status-dot");
    if (dot) dot.classList.toggle("off", !blockingOn);
    $("statusTitle").textContent = blockingOn ? t("status") : t("statusOff");
    $("heroCopy").textContent = t("hero");

    $("stats").innerHTML = `
      <div class="stat"><strong>${compactNumber(stats.activeTotal, locale)}</strong><span>${t("rules")}</span></div>
      <div class="stat"><strong>${compactNumber(stats.recentBlocked, locale)}</strong><span>${t("blocked")}</span></div>
      <div class="stat"><strong>${compactNumber(stats.wallsRemoved, locale)}</strong><span>${t("walls")}</span></div>`;

    const rows = [
      toggleRow("blockAds", t("ads"), t("adsSub"), config.blockAds !== false),
      toggleRow("blockTrackers", t("trackers"), t("trackersSub"), config.blockTrackers !== false),
      toggleRow("blockAnnoyances", t("annoyances"), t("annoyancesSub"), config.blockAnnoyances !== false),
      toggleRow("bypassEnabled", t("bypass"), t("bypassSub"), config.bypassEnabled !== false),
      toggleRow("bypassAdvanced", t("advanced"), t("advancedSub"), config.plusActive && config.bypassAdvanced !== false, {
        locked: !config.plusActive,
        badge: t("plusPill"),
      }),
    ];
    $("toggles").innerHTML = rows.join("");
    $("toggles").setAttribute("aria-label", lang === "es" ? "Ajustes rápidos" : "Quick settings");

    $("note").textContent = noteText;
    $("footPromise").textContent = t("promise");
    $("footHint").textContent = t("hint");
    $("popup").removeAttribute("aria-busy");
  }

  async function refresh() {
    try {
      const response = await api.runtime.sendMessage({ type: "getState" });
      if (!response || !response.ok) return;
      config = response.config;
      stats = response.stats;
      render();
    } catch (_error) {
      // Keep the static labels from the HTML if the worker is not ready.
      $("popup").removeAttribute("aria-busy");
    }
  }

  $("toggles").addEventListener("click", (event) => {
    const row = event.target.closest(".toggle-row");
    if (!row || !config) return;
    const key = row.dataset.key;
    if (!key) return;
    noteText = "";

    if (key === "bypassAdvanced" && !config.plusActive) {
      noteText = t("locked");
      render();
      return;
    }

    // Flip the switch at once, then save in the background.
    const next = config[key] === false;
    config[key] = next;
    render();

    void (async () => {
      try {
        const response = await api.runtime.sendMessage({ type: "updateConfig", patch: { [key]: next } });
        if (response && response.ok) {
          config = response.config;
          if (response.stats && typeof response.stats.activeTotal === "number") stats = response.stats;
        } else {
          config[key] = !next;
          noteText = t("error");
        }
      } catch (_error) {
        config[key] = !next;
        noteText = t("error");
      }
      render();
    })();
  });

  void refresh();
})();
