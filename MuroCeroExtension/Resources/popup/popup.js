(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;
  const SUPPORTED_LANGS = ["es", "en", "pt", "fr", "de"];
  const I18N = {
    es: {
      status: "Protección activada",
      statusOff: "Protección deshabilitada",
      powerOn: "Pausar bloqueo",
      powerOff: "Activar bloqueo",
      rules: "Reglas activas",
      blocked: "Bloqueos recientes",
      walls: "Muros retirados",
      free: "Gratis",
      plus: "Plus",
      general: "General",
      generalSub: "Anuncios y contenido patrocinado",
      other: "Otros",
      otherSub: "Avisos de cookies, ventanas emergentes y barras",
      custom: "Personalizado",
      customSub: "Huecos publicitarios y muros anti-bloqueador",
      privacy: "Privacidad",
      privacySub: "Analítica, píxeles y perfilado",
      social: "Redes sociales",
      socialSub: "Botones de compartir y widgets",
      security: "Seguridad",
      securitySub: "Dominios maliciosos y phishing",
      bypass: "Bypass de muros",
      bypassSub: "Quita modales anti-bloqueador y restaura el scroll",
      advanced: "Bypass avanzado",
      advancedSub: "Detección más profunda de muros. Incluido en Plus",
      plusPill: "Plus",
      promise: "Gratis es la app completa. Plus solo añade mejoras.",
      hint: "Abre la app MuroCero para el tutorial, DNS y todos los ajustes.",
      locked: "El bypass avanzado es un extra de Plus. El bypass básico sigue activo en Gratis.",
      quickSettings: "Ajustes rápidos",
      error: "No se pudo guardar el cambio. Inténtalo de nuevo.",
      safariOn: "Safari: activo",
      safariOff: "Safari: revisar",
      safariUnknown: "Safari: sin comprobar",
      dnsOn: "DNS: activo",
      dnsOff: "DNS: sin configurar",
      dnsUnknown: "DNS: sin comprobar",
      warnExtensions: "Estas extensiones están en «No» en Ajustes → Safari → Extensiones: {list}. Actívalas para tener protección completa.",
      warnUnknown: "No se pudo comprobar Safari. Abre la app MuroCero y revisa Ajustes → Safari → Extensiones.",
      warnPaused: "El bloqueo está en pausa. Actívalo con el botón verde.",
    },
    en: {
      status: "Protection on",
      statusOff: "Protection off",
      powerOn: "Pause blocking",
      powerOff: "Turn on blocking",
      rules: "Active rules",
      blocked: "Recent blocks",
      walls: "Walls removed",
      free: "Free",
      plus: "Plus",
      general: "General",
      generalSub: "Ads and sponsored content",
      other: "Other",
      otherSub: "Cookie notices, pop-ups and bars",
      custom: "Custom",
      customSub: "Ad slots and anti-adblock walls",
      privacy: "Privacy",
      privacySub: "Analytics, pixels and profiling",
      social: "Social",
      socialSub: "Share buttons and widgets",
      security: "Security",
      securitySub: "Malicious domains and phishing",
      bypass: "Wall bypass",
      bypassSub: "Removes anti-adblock modals and restores scroll",
      advanced: "Advanced bypass",
      advancedSub: "Deeper wall detection. Included in Plus",
      plusPill: "Plus",
      promise: "Free is the complete app. Plus only adds extras.",
      hint: "Open the MuroCero app for the tutorial, DNS and all settings.",
      locked: "Advanced bypass is a Plus extra. Basic bypass stays on in Free.",
      quickSettings: "Quick settings",
      error: "Could not save the change. Please try again.",
      safariOn: "Safari: on",
      safariOff: "Safari: check",
      safariUnknown: "Safari: not checked",
      dnsOn: "DNS: on",
      dnsOff: "DNS: not set",
      dnsUnknown: "DNS: not checked",
      warnExtensions: "These extensions are set to “No” in Settings → Safari → Extensions: {list}. Turn them on for full protection.",
      warnUnknown: "Safari could not be checked. Open the MuroCero app and review Settings → Safari → Extensions.",
      warnPaused: "Blocking is paused. Turn it on with the green button.",
    },
    pt: {
      status: "Proteção ativada",
      statusOff: "Proteção desativada",
      powerOn: "Pausar bloqueio",
      powerOff: "Ativar bloqueio",
      rules: "Regras ativas",
      blocked: "Bloqueios recentes",
      walls: "Muros removidos",
      free: "Grátis",
      plus: "Plus",
      general: "General",
      generalSub: "Anúncios e conteúdo patrocinado",
      other: "Outros",
      otherSub: "Avisos de cookies, pop-ups e barras",
      custom: "Personalizado",
      customSub: "Espaços de anúncios e muros anti-bloqueador",
      privacy: "Privacidade",
      privacySub: "Análise, pixels e perfilamento",
      social: "Redes sociais",
      socialSub: "Botões de partilha e widgets",
      security: "Segurança",
      securitySub: "Domínios maliciosos e phishing",
      bypass: "Bypass de muros",
      bypassSub: "Remove modais anti-bloqueador e restaura o scroll",
      advanced: "Bypass avançado",
      advancedSub: "Detecção mais profunda de muros. Incluído no Plus",
      plusPill: "Plus",
      promise: "Grátis é o app completo. Plus só adiciona extras.",
      hint: "Abra o app MuroCero para o tutorial, DNS e todas as configurações.",
      locked: "O bypass avançado é um extra do Plus. O bypass básico continua ativo no Grátis.",
      quickSettings: "Ajustes rápidos",
      error: "Não foi possível salvar a alteração. Tente novamente.",
      safariOn: "Safari: ativo",
      safariOff: "Safari: verificar",
      safariUnknown: "Safari: não verificado",
      dnsOn: "DNS: ativo",
      dnsOff: "DNS: não configurado",
      dnsUnknown: "DNS: não verificado",
      warnExtensions: "Estas extensões estão em “Não” em Ajustes → Safari → Extensões: {list}. Ative-as para ter proteção completa.",
      warnUnknown: "Não foi possível verificar o Safari. Abra o app MuroCero e reveja Ajustes → Safari → Extensões.",
      warnPaused: "O bloqueio está em pausa. Ative-o com o botão verde.",
    },
    fr: {
      status: "Protection activée",
      statusOff: "Protection désactivée",
      powerOn: "Mettre en pause",
      powerOff: "Activer le blocage",
      rules: "Règles actives",
      blocked: "Blocages récents",
      walls: "Murs retirés",
      free: "Gratuit",
      plus: "Plus",
      general: "Général",
      generalSub: "Publicités et contenus sponsorisés",
      other: "Autres",
      otherSub: "Bandeaux cookies, fenêtres surgissantes et barres",
      custom: "Personnalisé",
      customSub: "Emplacements pub et murs anti-bloqueur",
      privacy: "Confidentialité",
      privacySub: "Analyse, pixels et profilage",
      social: "Réseaux sociaux",
      socialSub: "Boutons de partage et widgets",
      security: "Sécurité",
      securitySub: "Domaines malveillants et hameçonnage",
      bypass: "Bypass des murs",
      bypassSub: "Retire les modales anti-bloqueur et restaure le défilement",
      advanced: "Bypass avancé",
      advancedSub: "Détection plus profonde des murs. Inclus dans Plus",
      plusPill: "Plus",
      promise: "Gratuit est l’app complète. Plus n’ajoute que des extras.",
      hint: "Ouvrez l’app MuroCero pour le tutoriel, le DNS et tous les réglages.",
      locked: "Le bypass avancé est un extra Plus. Le bypass de base reste actif en Gratuit.",
      quickSettings: "Réglages rapides",
      error: "Impossible d’enregistrer la modification. Réessayez.",
      safariOn: "Safari : actif",
      safariOff: "Safari : à vérifier",
      safariUnknown: "Safari : non vérifié",
      dnsOn: "DNS : actif",
      dnsOff: "DNS : non configuré",
      dnsUnknown: "DNS : non vérifié",
      warnExtensions: "Ces extensions sont sur « Non » dans Réglages → Safari → Extensions : {list}. Activez-les pour une protection complète.",
      warnUnknown: "Impossible de vérifier Safari. Ouvrez l’app MuroCero et vérifiez Réglages → Safari → Extensions.",
      warnPaused: "Le blocage est en pause. Activez-le avec le bouton vert.",
    },
    de: {
      status: "Schutz ist aktiv",
      statusOff: "Schutz ist deaktiviert",
      powerOn: "Blockierung pausieren",
      powerOff: "Blockierung einschalten",
      rules: "Aktive Regeln",
      blocked: "Letzte Blockierungen",
      walls: "Entfernte Mauern",
      free: "Kostenlos",
      plus: "Plus",
      general: "Allgemein",
      generalSub: "Werbung und gesponserte Inhalte",
      other: "Andere",
      otherSub: "Cookie-Hinweise, Pop-ups und Leisten",
      custom: "Benutzerdefiniert",
      customSub: "Werbeplätze und Anti-Blocker-Mauern",
      privacy: "Privatsphäre",
      privacySub: "Analyse, Pixel und Profilerstellung",
      social: "Soziale Netzwerke",
      socialSub: "Teilen-Buttons und Widgets",
      security: "Sicherheit",
      securitySub: "Schädliche Domains und Phishing",
      bypass: "Mauer-Bypass",
      bypassSub: "Entfernt Anti-Blocker-Modale und stellt Scrollen wieder her",
      advanced: "Erweiterter Bypass",
      advancedSub: "Tiefere Mauer-Erkennung. In Plus enthalten",
      plusPill: "Plus",
      promise: "Kostenlos ist die vollständige App. Plus fügt nur Extras hinzu.",
      hint: "Öffne die MuroCero-App für Anleitung, DNS und alle Einstellungen.",
      locked: "Der erweiterte Bypass ist ein Plus-Extra. Der Basis-Bypass bleibt in Kostenlos aktiv.",
      quickSettings: "Schnelleinstellungen",
      error: "Änderung konnte nicht gespeichert werden. Bitte erneut versuchen.",
      safariOn: "Safari: aktiv",
      safariOff: "Safari: prüfen",
      safariUnknown: "Safari: nicht geprüft",
      dnsOn: "DNS: aktiv",
      dnsOff: "DNS: nicht eingerichtet",
      dnsUnknown: "DNS: nicht geprüft",
      warnExtensions: "Diese Erweiterungen stehen in Einstellungen → Safari → Erweiterungen auf „Nein“: {list}. Aktiviere sie für vollständigen Schutz.",
      warnUnknown: "Safari konnte nicht geprüft werden. Öffne die MuroCero-App und prüfe Einstellungen → Safari → Erweiterungen.",
      warnPaused: "Die Blockierung ist pausiert. Schalte sie mit der grünen Taste ein.",
    },
  };

  const EXT_CATEGORIES = [
    { id: "general", setting: "blockAds", label: "general", sub: "generalSub" },
    { id: "other", setting: "blockAnnoyances", label: "other", sub: "otherSub" },
    { id: "custom", setting: "blockCustom", label: "custom", sub: "customSub" },
    { id: "privacy", setting: "blockTrackers", label: "privacy", sub: "privacySub" },
    { id: "social", setting: "blockSocial", label: "social", sub: "socialSub" },
    { id: "security", setting: "blockSecurity", label: "security", sub: "securitySub" },
  ];
  const FILTER_KEYS = EXT_CATEGORIES.map((entry) => entry.setting).concat(["bypassEnabled"]);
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

  function protectionState() {
    const states = config.extensionStates && typeof config.extensionStates === "object" ? config.extensionStates : {};
    const offCats = EXT_CATEGORIES.filter((entry) => states[entry.id] === false);
    const known = EXT_CATEGORIES.filter((entry) => states[entry.id] === true || states[entry.id] === false);
    const allExtOn = EXT_CATEGORIES.every((entry) => states[entry.id] === true);
    const blockingOn = FILTER_KEYS.every((key) => config[key] !== false);
    return { states, offCats, known, allExtOn, blockingOn, protectionOn: blockingOn && allExtOn };
  }

  function stateLineMarkup(state) {
    const safari = state.allExtOn
      ? { cls: "is-good", text: t("safariOn") }
      : state.known.length
        ? { cls: "is-warn", text: t("safariOff") }
        : { cls: "is-dim", text: t("safariUnknown") };
    const dns = config.dnsActive === true
      ? { cls: "is-good", text: t("dnsOn") }
      : config.dnsActive === false
        ? { cls: "is-warn", text: t("dnsOff") }
        : { cls: "is-dim", text: t("dnsUnknown") };
    return `<span class="${safari.cls}">${safari.text}</span><span class="sep">·</span><span class="${dns.cls}">${dns.text}</span>`;
  }

  function warningText(state) {
    if (state.offCats.length) {
      const names = state.offCats.map((entry) => t(entry.label)).join(", ");
      return t("warnExtensions").replace("{list}", names);
    }
    if (!state.known.length) return t("warnUnknown");
    if (!state.blockingOn) return t("warnPaused");
    return "";
  }

  function render() {
    if (!config || !stats) return;
    lang = SUPPORTED_LANGS.includes(config.language) ? config.language : detectLanguage();
    const locale = { es: "es-ES", en: "en-US", pt: "pt-PT", fr: "fr-FR", de: "de-DE" }[lang] || "es-ES";
    document.documentElement.lang = lang;

    const state = protectionState();
    $("planPill").textContent = config.plusActive ? t("plus") : t("free");
    $("planPill").classList.toggle("is-plus", config.plusActive === true);
    $("statusTitle").textContent = state.protectionOn ? t("status") : t("statusOff");
    $("stateLine").innerHTML = stateLineMarkup(state);

    const warn = $("warn");
    const warnCopy = warningText(state);
    warn.hidden = !warnCopy;
    warn.textContent = warnCopy;
    warn.classList.toggle("is-off", state.offCats.length > 0);

    const bigSwitch = $("bigSwitch");
    bigSwitch.classList.toggle("is-on", state.protectionOn);
    bigSwitch.setAttribute("aria-pressed", state.protectionOn ? "true" : "false");
    bigSwitch.setAttribute("aria-label", state.protectionOn ? t("status") : t("statusOff"));

    $("glyphShield").classList.toggle("is-on", state.blockingOn);
    $("glyphSpeed").classList.toggle("is-on", state.protectionOn);
    $("glyphPrivacy").classList.toggle("is-on", config.blockTrackers !== false);

    $("stats").innerHTML = `
      <div class="stat"><strong>${compactNumber(stats.activeTotal, locale)}</strong><span>${t("rules")}</span></div>
      <div class="stat"><strong>${compactNumber(stats.recentBlocked, locale)}</strong><span>${t("blocked")}</span></div>
      <div class="stat"><strong>${compactNumber(stats.wallsRemoved, locale)}</strong><span>${t("walls")}</span></div>`;

    const rows = [
      toggleRow("blockAds", t("general"), t("generalSub"), config.blockAds !== false),
      toggleRow("blockTrackers", t("privacy"), t("privacySub"), config.blockTrackers !== false),
      toggleRow("blockSocial", t("social"), t("socialSub"), config.blockSocial !== false),
      toggleRow("blockAnnoyances", t("other"), t("otherSub"), config.blockAnnoyances !== false),
      toggleRow("blockCustom", t("custom"), t("customSub"), config.blockCustom !== false),
      toggleRow("blockSecurity", t("security"), t("securitySub"), config.blockSecurity !== false),
      toggleRow("bypassEnabled", t("bypass"), t("bypassSub"), config.bypassEnabled !== false),
      toggleRow("bypassAdvanced", t("advanced"), t("advancedSub"), config.plusActive && config.bypassAdvanced !== false, {
        locked: !config.plusActive,
        badge: t("plusPill"),
      }),
    ];
    $("toggles").innerHTML = rows.join("");
    $("toggles").setAttribute("aria-label", t("quickSettings"));

    const powerBtn = $("powerBtn");
    powerBtn.textContent = state.blockingOn ? t("powerOn") : t("powerOff");
    powerBtn.classList.toggle("is-on", state.blockingOn);
    powerBtn.setAttribute("aria-pressed", state.blockingOn ? "true" : "false");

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

  function toggleAll() {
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
  }

  $("powerBtn").addEventListener("click", toggleAll);
  $("bigSwitch").addEventListener("click", toggleAll);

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
