/* MuroCero — optional Plus sheet and reset confirmation. */

function planListItem(text, plus = false) {
  return `<li><span class="plan-check ${plus ? "is-plus" : ""}">${icon("check", 13)}</span><span>${text}</span></li>`;
}

function renderPlusSheet() {
  const plus = isPlus();
  const rules = activeRuleStats();
  const locale = localeCode();
  const fmt = (value) => formatNumber(value, locale);
  const priceDisplay = t("plus.soon");
  const plusActive = plus
    ? `<div class="active-banner">
        <span class="active-banner-ic">${icon("check", 18)}</span>
        <div><strong>${t("plus.activeTitle")}</strong><p>${t("plus.activeText")}</p></div>
      </div>`
    : "";

  const codeBox = plus
    ? ""
    : `<section class="code-card code-launch" id="plus-code-card" aria-labelledby="code-title">
        <div class="code-head">
          <span class="tile tile-violet">${icon("gift", 18)}</span>
          <div class="code-copy">
            <h3 id="code-title">${t("plus.codeTitle")}</h3>
            <p>${t("plus.codeLead")}</p>
          </div>
        </div>
        <button class="btn btn-primary btn-block" id="plus-code-open" type="button" data-action="open-redeem">${icon("gift", 16)}<span>${t("plus.codeTitle")}</span></button>
      </section>`;

  const plusCta = plus
    ? `<div class="plan-active"><span class="plan-check is-plus">${icon("check", 13)}</span><span>${t("plus.activeTitle")}</span></div>`
    : `<div class="plan-closed"><span class="plan-closed-ic">${icon("info", 15)}</span><p>${t("plus.closedNote")}</p></div>`;

  return `<div class="overlay" data-action="backdrop">
    <div class="sheet plus-sheet" role="dialog" aria-modal="true" aria-labelledby="plus-title">
      <header class="plus-head">
        <div class="plus-head-copy">
          <span class="eyebrow eyebrow-dark">${icon("sparkles", 14)}<span>${t("plus.badge")}</span></span>
          <h2 id="plus-title">${t("plus.title")}</h2>
          <p>${t("plus.lead")}</p>
        </div>
        <button class="close-btn plus-close" type="button" data-action="close-sheet" aria-label="${t("plus.close")}">${icon("x", 20)}</button>
      </header>
      <div class="sheet-scroll plus-body" tabindex="0">
        <div class="free-banner">
          <span class="free-banner-ic">${icon("shieldCheck", 22)}</span>
          <div><strong>${t("plus.freeBannerTitle")}</strong><p>${t("plus.freeBannerText")}</p></div>
        </div>
        ${plusActive}
        <div class="plans">
          <article class="plan-card">
            <span class="plan-tag">${t("plus.planFreeTag")}</span>
            <h3 class="plan-name">${t("plus.planFree")}</h3>
            <div class="plan-price">${t("plus.planFreePrice")}</div>
            <ul class="plan-list">
              ${planListItem(t("plus.free1"))}
              ${planListItem(t("plus.free2"))}
              ${planListItem(t("plus.free3"))}
              ${planListItem(formatTemplate(t("plus.free4"), { n: fmt(rules.freeTotal) }))}
              ${planListItem(t("plus.free5"))}
            </ul>
            <div class="plan-free-foot">${icon("heart", 15)}<span>${t("promise.freeTitle")}</span></div>
          </article>
          <article class="plan-card plan-card-plus">
            <span class="plan-tag plan-tag-plus">${icon("sparkles", 12)}${t("plus.planPlusTag")}</span>
            <h3 class="plan-name">${t("plus.planPlus")}</h3>
            <div class="plan-price">${priceDisplay}</div>
            <ul class="plan-list">
              ${planListItem(t("plus.plus1"), true)}
              ${planListItem(formatTemplate(t("plus.plus2"), { n: fmt(rules.plusTotal) }), true)}
              ${planListItem(t("plus.plus3"), true)}
              ${planListItem(t("plus.plus4"), true)}
              ${planListItem(t("plus.plus5"), true)}
            </ul>
            ${plusCta}
          </article>
        </div>
        ${codeBox}
        <div class="plus-actions">
          <button class="link-btn" type="button" data-action="restore-purchases" ${ui.restoring ? "disabled" : ""} aria-busy="${ui.restoring ? "true" : "false"}">${icon("refresh", 15)}<span>${ui.restoring ? t("plus.restoring") : t("plus.restore")}</span></button>
          <button class="btn btn-soft" type="button" data-action="close-sheet">${t("plus.closeCta")}</button>
        </div>
        ${ui.restoreFeedback ? `<p class="restore-feedback tone-${ui.restoreFeedback.tone}" id="restore-feedback" role="status" aria-live="polite">${escapeHtml(ui.restoreFeedback.text)}</p>` : ""}
        <p class="plus-optional">${icon("lock", 14)}<span>${t("plus.optionalNote")}</span></p>
      </div>
    </div>
  </div>`;
}

function renderResetSheet() {
  return `<div class="overlay overlay-center" data-action="backdrop">
    <div class="sheet confirm-sheet" role="alertdialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-text">
      <span class="confirm-ic">${icon("trash", 26)}</span>
      <h2 id="reset-title">${t("reset.title")}</h2>
      <p id="reset-text">${t("reset.text")}</p>
      <div class="confirm-actions">
        <button class="btn btn-soft" type="button" data-action="close-sheet">${t("reset.cancel")}</button>
        <button class="btn btn-danger" type="button" data-action="reset-apply">${t("reset.confirm")}</button>
      </div>
    </div>
  </div>`;
}

function renderRedeemSheet() {
  const err = ui.codeFeedback?.tone === "error";
  const ok = ui.codeFeedback?.tone === "ok";
  return `<div class="overlay overlay-center" data-action="backdrop">
    <div class="sheet redeem-sheet" role="dialog" aria-modal="true" aria-labelledby="redeem-title">
      <header class="sheet-header redeem-header">
        <div class="sheet-header-title">
          <span class="tile tile-violet">${icon("gift", 18)}</span>
          <h2 id="redeem-title">${t("plus.codeTitle")}</h2>
        </div>
        <button class="close-btn redeem-close" type="button" data-action="close-redeem" aria-label="${t("plus.close")}">${icon("x", 20)}</button>
      </header>
      <div class="redeem-body">
        <p class="redeem-lead">${t("plus.codeLead")}</p>
        <label class="redeem-label" for="plus-code">${t("plus.codeTitle")}</label>
        <input class="code-input redeem-input ${err ? "is-error" : ""}" id="plus-code" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${escapeHtml(t("plus.codePlaceholder"))}" aria-label="${escapeHtml(t("plus.codeTitle"))}" aria-invalid="${err ? "true" : "false"}" />
        <p class="code-feedback ${ok ? "is-ok" : err ? "is-error" : "is-empty"}" id="code-feedback" role="status" aria-live="polite"${ui.codeFeedback ? "" : " hidden"}>${ui.codeFeedback ? escapeHtml(ui.codeFeedback.text) : ""}</p>
        <div class="redeem-actions">
          <button class="btn btn-primary btn-block" id="plus-code-apply" type="button" data-action="redeem-code">${icon("check", 16)}<span>${t("plus.codeApply")}</span></button>
          <button class="btn btn-soft btn-block" type="button" data-action="close-redeem">${t("plus.closeCta")}</button>
        </div>
      </div>
    </div>
  </div>`;
}
