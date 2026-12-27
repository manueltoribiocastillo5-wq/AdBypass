/* MuroCero — language chooser (shown when the app opens). */

const LANGUAGES = [
  { code: "es", name: "Español", short: "ES" },
  { code: "en", name: "English", short: "EN" },
  { code: "pt", name: "Português", short: "PT" },
  { code: "fr", name: "Français", short: "FR" },
  { code: "de", name: "Deutsch", short: "DE" },
];

function renderLanguageSheet() {
  const isFirstRun = !settings.language;
  const draft = ui.langDraft || settings.language || "es";
  const options = LANGUAGES.map((language) => {
    const selected = draft === language.code;
    return `<button class="lang-option ${selected ? "is-selected" : ""}" type="button" role="radio" aria-checked="${selected ? "true" : "false"}" data-action="select-language" data-lang="${language.code}" aria-label="${escapeHtml(formatTemplate(t("lang.optionAria"), { name: language.name }))}">
      <span class="lang-code">${language.short}</span>
      <span class="lang-name">${language.name}</span>
      <span class="lang-radio">${selected ? icon("check", 15) : ""}</span>
    </button>`;
  }).join("");

  return `<div class="overlay language-overlay" data-action="backdrop">
    <div class="sheet language-sheet" role="dialog" aria-modal="true" aria-labelledby="lang-title">
      <div class="sheet-scroll language-inner">
        ${isFirstRun ? "" : `<button class="close-btn lang-close" type="button" data-action="close-sheet" aria-label="${t("lang.close")}">${icon("x", 18)}</button>`}
        <div class="lang-brand">
          <span class="lang-logo">${logoMark(52)}</span>
          <span class="lang-brand-name">MuroCero</span>
        </div>
        <span class="eyebrow eyebrow-light">${isFirstRun ? t("lang.eyebrowFirst") : t("lang.eyebrow")}</span>
        <h2 id="lang-title">${t("lang.title")}</h2>
        <p class="sheet-lead">${t("lang.lead")}</p>
        <div class="lang-list" role="radiogroup" aria-labelledby="lang-title">${options}</div>
        <button class="btn btn-primary btn-block lang-continue" type="button" data-action="language-continue">${t("lang.continue")}</button>
        <p class="lang-foot">${t("lang.footer")}</p>
      </div>
    </div>
  </div>`;
}
