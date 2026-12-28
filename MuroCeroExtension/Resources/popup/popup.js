(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;
  const SUPPORTED_LANGS = ["es", "en", "pt", "fr", "de"];
  const I18N = {
    es: {
      status: "Protección activa",
      statusOff: "Protección desactivada",
      powerOn: "Bloqueo activo · Pausar",
      powerOff: "Bloqueo en pausa · Activar",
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
      quickSettings: "Ajustes rápidos",
      error: "No se pudo guardar el cambio. Inténtalo de nuevo.",
    },
    en: {
      status: "Protection is on",
      statusOff: "Protection is off",
      powerOn: "Blocking on · Pause",
      powerOff: "Blocking paused · Turn on",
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
      quickSettings: "Quick settings",
      error: "Could not save the change. Please try again.",
    },
    pt: {
      status: "Proteção ativa",
      statusOff: "Proteção desativada",
      powerOn: "Bloqueio ativo · Pausar",
      powerOff: "Bloqueio em pausa · Ativar",
      hero: "Anúncios, rastreadores e muros anti-bloqueador, sob controle.",
      rules: "Regras ativas",
      blocked: "Bloqueios recentes",
      walls: "Muros removidos",
      free: "Grátis",
      plus: "Plus",
      ads: "Anúncios",
      adsSub: "Banners, vídeo e anúncios nativos",
      trackers: "Rastreadores",
      trackersSub: "Análise, pixels e perfilamento",
      annoyances: "Incômodos",
      annoyancesSub: "Avisos de cookies e pop-ups",
      bypass: "Bypass básico",
      bypassSub: "Remove modais anti-bloqueador e restaura o scroll",
      advanced: "Bypass avançado",
      advancedSub: "Detecção mais profunda de muros. Incluído no Plus",
      plusPill: "Plus",
      promise: "Grátis é o app completo. Plus só adiciona extras.",
      hint: "Abra o app MuroCero para o tutorial e todas as configurações.",
      locked: "O bypass avançado é um extra do Plus. O bypass básico continua ativo no Grátis.",
      quickSettings: "Ajustes rápidos",
      error: "Não foi possível salvar a alteração. Tente novamente.",
    },
    fr: {
      status: "La protection est active",
      statusOff: "La protection est désactivée",
      powerOn: "Blocage actif · Mettre en pause",
      powerOff: "Blocage en pause · Activer",
      hero: "Publicités, traqueurs et murs anti-bloqueur, sous contrôle.",
      rules: "Règles actives",
      blocked: "Blocages récents",
      walls: "Murs retirés",
      free: "Gratuit",
      plus: "Plus",
      ads: "Publicités",
      adsSub: "Bannières, vidéo et publicités natives",
      trackers: "Traqueurs",
      trackersSub: "Analyse, pixels et profilage",
      annoyances: "Nuisances",
      annoyancesSub: "Bandeaux cookies et pop-ups",
      bypass: "Bypass de base",
      bypassSub: "Retire les modales anti-bloqueur et restaure le défilement",
      advanced: "Bypass avancé",
      advancedSub: "Détection plus profonde des murs. Inclus dans Plus",
      plusPill: "Plus",
      promise: "Gratuit est l’app complète. Plus n’ajoute que des extras.",
      hint: "Ouvrez l’app MuroCero pour le tutoriel et tous les réglages.",
      locked: "Le bypass avancé est un extra Plus. Le bypass de base reste actif en Gratuit.",
      quickSettings: "Réglages rapides",
      error: "Impossible d’enregistrer la modification. Réessayez.",
    },
    de: {
      status: "Schutz ist aktiv",
      statusOff: "Schutz ist aus",
      powerOn: "Blockierung an · Pausieren",
      powerOff: "Blockierung pausiert · Einschalten",
      hero: "Werbung, Tracker und Anti-Blocker-Mauern unter Kontrolle.",
      rules: "Aktive Regeln",
      blocked: "Letzte Blockierungen",
      walls: "Entfernte Mauern",
      free: "Kostenlos",
      plus: "Plus",
      ads: "Werbung",
      adsSub: "Banner, Video und native Werbung",
      trackers: "Tracker",
      trackersSub: "Analyse, Pixel und Profilerstellung",
      annoyances: "Belästigungen",
      annoyancesSub: "Cookie-Hinweise und Pop-ups",
      bypass: "Basis-Bypass",
      bypassSub: "Entfernt Anti-Blocker-Modale und stellt Scrollen wieder her",
      advanced: "Erweiterter Bypass",
      advancedSub: "Tiefere Mauer-Erkennung. In Plus enthalten",
      plusPill: "Plus",
      promise: "Kostenlos ist die vollständige App. Plus fügt nur Extras hinzu.",
      hint: "Öffne die MuroCero-App für das Tutorial und alle Einstellungen.",
      locked: "Der erweiterte Bypass ist ein Plus-Extra. Der Basis-Bypass bleibt in Kostenlos aktiv.",
      quickSettings: "Schnelleinstellungen",
      error: "Änderung konnte nicht gespeichert werden. Bitte erneut versuchen.",
    },
  };

  const FILTER_KEYS = ["blockAds", "blockTrackers", "blockSocial", "blockAnnoyances", "bypassEnabled"];
  let lang = "es";
  let config = null;
  let stats = null;
  let noteText = "";

  const $ = (id) => document.getElementById(id);

  function detectLanguage() {
    const candidates = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || "es"];
    for (const candidate of candidates) {
      const code = String(candidate).toLowerCase().split("-")[0];
      if (SUPPORTED_LANGS.includes(code)) return code;
    }
    return "es";
  }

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
    lang = SUPPORTED_LANGS.includes(config.language) ? config.language : detectLanguage();
    const locale = { es: "es-ES", en: "en-US", pt: "pt-PT", fr: "fr-FR", de: "de-DE" }[lang] || "es-ES";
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
    $("toggles").setAttribute("aria-label", t("quickSettings"));

    const allOn = FILTER_KEYS.every((key) => config[key] !== false);
    const powerBtn = $("powerBtn");
    powerBtn.textContent = allOn ? t("powerOn") : t("powerOff");
    powerBtn.classList.toggle("is-on", allOn);
    powerBtn.setAttribute("aria-pressed", allOn ? "true" : "false");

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

  $("powerBtn").addEventListener("click", () => {
    if (!config) return;
    const turnOn = !FILTER_KEYS.every((key) => config[key] !== false);
    const patch = {};
    for (const key of FILTER_KEYS) {
      config[key] = turnOn;
      patch[key] = turnOn;
    }
    noteText = "";
    render();
    void (async () => {
      try {
        const response = await api.runtime.sendMessage({ type: "updateConfig", patch });
        if (response && response.ok) config = response.config;
        else noteText = t("error");
      } catch (_error) {
        noteText = t("error");
      }
      render();
    })();
  });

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
