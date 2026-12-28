/* MuroCero — step-by-step tutorial sheet. */

function tutorialPlatformSwitch() {
  const platform = ui.tutorialPlatform === "iOS" ? "iOS" : "macOS";
  return `<div class="segmented platform-switch" role="group" aria-label="${t("tut.badge")}">
    <button type="button" class="${platform === "macOS" ? "is-active" : ""}" data-action="set-platform" data-platform="macOS" aria-pressed="${platform === "macOS"}">${icon("auto", 15)}<span>${t("tut.platformMac")}</span></button>
    <button type="button" class="${platform === "iOS" ? "is-active" : ""}" data-action="set-platform" data-platform="iOS" aria-pressed="${platform === "iOS"}">${icon("scroll", 15)}<span>${t("tut.platformIos")}</span></button>
  </div>`;
}

function tutorialList(items) {
  return `<ol class="instruction-list">${items.map((item, index) => `<li><span class="step-num">${index + 1}</span><p>${item}</p></li>`).join("")}</ol>`;
}

/* A tiny replica of Safari's extension settings, shown next to the steps. */
function tutorialMock() {
  return `<div class="tut-mock" role="img" aria-label="${escapeHtml(t("tut.mockTitle"))}">
    <div class="tut-mock-bar"><span></span><span></span><span></span><em>${escapeHtml(t("tut.mockTitle"))}</em></div>
    <div class="tut-mock-row">
      <span class="tut-mock-logo">${logoMark(20)}</span>
      <span class="tut-mock-copy"><strong>${t("tut.mockRow1")}</strong><span>${t("tut.mockRow1Sub")}</span></span>
      <span class="switch is-on" aria-hidden="true"><span class="switch-knob"></span></span>
    </div>
    <div class="tut-mock-row">
      <span class="tut-mock-copy"><strong>${t("tut.mockRow2")}</strong><span>${t("tut.mockRow2Sub")}</span></span>
      <span class="tut-mock-value">›</span>
    </div>
  </div>`;
}

function tutorialStepContent(step) {
  const platform = ui.tutorialPlatform === "iOS" ? "iOS" : "macOS";

  if (step === 0) {
    return `<div class="tut-welcome">
      <span class="tut-hero-icon">${logoMark(58)}</span>
      <h2 id="tut-title">${t("tut.s1Title")}</h2>
      <p class="sheet-lead">${t("tut.s1Lead")}</p>
      <div class="benefit-grid">
        <div class="benefit"><span class="tile tile-mint">${icon("gift", 20)}</span><h3>${t("tut.s1b1t")}</h3><p>${t("tut.s1b1d")}</p></div>
        <div class="benefit"><span class="tile tile-blue">${icon("shieldCheck", 20)}</span><h3>${t("tut.s1b2t")}</h3><p>${t("tut.s1b2d")}</p></div>
        <div class="benefit"><span class="tile tile-violet">${icon("sliders", 20)}</span><h3>${t("tut.s1b3t")}</h3><p>${t("tut.s1b3d")}</p></div>
      </div>
    </div>`;
  }

  if (step === 1) {
    const items = platform === "macOS"
      ? [t("tut.s2Mac1"), t("tut.s2Mac2"), t("tut.s2Mac3")]
      : [t("tut.s2Ios1"), t("tut.s2Ios2"), t("tut.s2Ios3")];
    return `<div class="tut-step">
      <span class="tut-step-icon">${icon("shieldCheck", 26)}</span>
      <h2 id="tut-title">${t("tut.s2Title")}</h2>
      <p class="sheet-lead">${t("tut.s2Lead")}</p>
      ${tutorialPlatformSwitch()}
      <div class="tut-grid">
        <div>
          ${tutorialList(items)}
          <button class="btn btn-primary tut-open-btn ${ui.openingSettings ? "is-busy" : ""}" type="button" data-action="open-safari-settings" ${ui.openingSettings ? "disabled" : ""}>
            ${icon(ui.openingSettings ? "refresh" : "external", 18)}<span>${ui.openingSettings ? t("tut.s2Opening") : t("tut.s2Open")}</span>
          </button>
          ${ui.native.available ? "" : `<p class="inline-hint">${icon("info", 15)}<span>${t("tut.s2PreviewHint")}</span></p>`}
          <p class="callout">${icon("info", 16)}<span>${t("tut.s2DevNote")}</span></p>
        </div>
        ${tutorialMock(2)}
      </div>
    </div>`;
  }

  if (step === 2) {
    const items = platform === "macOS"
      ? [t("tut.s3Mac1"), t("tut.s3Mac2"), t("tut.s3Mac3")]
      : [t("tut.s3Ios1"), t("tut.s3Ios2"), t("tut.s3Ios3")];
    return `<div class="tut-step">
      <span class="tut-step-icon">${icon("globe", 26)}</span>
      <h2 id="tut-title">${t("tut.s3Title")}</h2>
      <p class="sheet-lead">${t("tut.s3Lead")}</p>
      ${tutorialPlatformSwitch()}
      <div class="tut-grid">
        <div>
          ${tutorialList(items)}
          <p class="callout callout-safe">${icon("lock", 16)}<span>${t("tut.s3Note")}</span></p>
        </div>
        ${tutorialMock(3)}
      </div>
    </div>`;
  }

  if (step === 3) {
    const cards = [
      ["eyeOff", "tut.s4b1t", "tut.s4b1d"],
      ["wall", "tut.s4b2t", "tut.s4b2d"],
      ["sliders", "tut.s4b3t", "tut.s4b3d"],
    ].map(([ic, title, text]) => `<div class="check-card"><span class="tile tile-blue">${icon(ic, 20)}</span><div><h3>${t(title)}</h3><p>${t(text)}</p></div></div>`).join("");
    return `<div class="tut-step">
      <span class="tut-step-icon">${icon("play", 26)}</span>
      <h2 id="tut-title">${t("tut.s4Title")}</h2>
      <p class="sheet-lead">${t("tut.s4Lead")}</p>
      <div class="check-list">${cards}</div>
      <p class="callout">${icon("info", 16)}<span>${t("tut.s4Note")}</span></p>
    </div>`;
  }

  return `<div class="tut-final">
    <span class="final-icon">${icon("heart", 36)}</span>
    <span class="eyebrow eyebrow-light">${t("tut.s5Eyebrow")}</span>
    <h2 id="tut-title">${t("tut.s5Title")}</h2>
    <p class="sheet-lead">${t("tut.s5Lead")}</p>
    <div class="plus-box">
      <span class="tile tile-violet">${icon("sparkles", 20)}</span>
      <div class="plus-box-copy">
        <h3>${t("tut.s5PlusTitle")}</h3>
        <p>${t("tut.s5PlusText")}</p>
        <button class="link-btn" type="button" data-action="open-plus">${t("tut.seePlus")} ${icon("arrowRight", 15)}</button>
      </div>
    </div>
  </div>`;
}

function renderTutorialSheet() {
  const step = Math.max(0, Math.min(4, Number(ui.tutorialStep) || 0));
  const bars = Array.from({ length: 5 }, (_, index) => `<span class="${index < step ? "is-done" : index === step ? "is-current" : ""}"></span>`).join("");
  const isLast = step === 4;
  const nextLabel = isLast ? t("tut.finish") : step === 0 ? t("tut.start") : t("tut.next");

  return `<div class="overlay" data-action="backdrop">
    <div class="sheet tutorial-sheet" role="dialog" aria-modal="true" aria-labelledby="tut-title">
      <header class="sheet-header tut-header">
        <div class="sheet-header-title">
          <span class="header-ic">${icon("book", 18)}</span>
          <span>${t("tut.badge")}</span>
        </div>
        <span class="tut-header-count">${formatTemplate(t("tut.step"), { n: step + 1 })}</span>
        <button class="close-btn" type="button" data-action="close-sheet" aria-label="${t("tut.close")}">${icon("x", 18)}</button>
      </header>
      <div class="progress-bars" aria-hidden="true">${bars}</div>
      <div class="sheet-scroll tut-scroll">${tutorialStepContent(step)}</div>
      <footer class="sheet-footer tutorial-footer">
        <button class="btn btn-soft" type="button" data-action="tutorial-prev" ${step === 0 ? "disabled" : ""}>${icon("arrowLeft", 17)}<span>${t("tut.back")}</span></button>
        <span class="tutorial-count">${formatTemplate(t("tut.step"), { n: step + 1 })}</span>
        <button class="btn btn-primary" type="button" data-action="${isLast ? "tutorial-finish" : "tutorial-next"}"><span>${nextLabel}</span>${icon("arrowRight", 17)}</button>
      </footer>
    </div>
  </div>`;
}
