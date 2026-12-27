/* MuroCero — inline SVG icons and brand artwork (no external assets). */
const ICON_PATHS = {
  shield: '<path d="M12 3 5 5.7v5.8c0 4.5 2.9 7.9 7 9.8 4.1-1.9 7-5.3 7-9.8V5.7L12 3Z"/>',
  shieldCheck: '<path d="M12 3 5 5.7v5.8c0 4.5 2.9 7.9 7 9.8 4.1-1.9 7-5.3 7-9.8V5.7L12 3Z"/><path d="m9 11.8 2.2 2.2 3.9-4"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2.5Z"/><path d="M8 7h8M8 11h5"/>',
  sparkles: '<path d="m12 3 1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c5.2 0 9.2 4.4 10 7-.3 1.2-1.4 3.1-3.2 4.7"/><path d="M6.2 6.8C4.2 8.2 2.7 10.3 2 12c.8 2.6 4.8 7 10 7 1.5 0 2.9-.3 4.2-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13"/><path d="M12 8c-1.5-3-5.5-3-5.5-.8 0 1.5 2 1.8 5.5.8ZM12 8c1.5-3 5.5-3 5.5-.8 0 1.5-2 1.8-5.5.8Z"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  auto: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-3M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 3M20 20v-4h-4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.5A4.5 4.5 0 0 1 12 7.6 4.5 4.5 0 0 1 19 10.5c0 5.1-7 9.5-7 9.5Z"/>',
  share: '<path d="M12 16V4M8 8l4-4 4 4"/><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  wall: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M3 12h18M8 6v6M16 12v6"/>',
  scroll: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v4"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"/><path d="M5 19h14"/>',
};

function icon(name, size = 20, className = "") {
  const body = ICON_PATHS[name] || ICON_PATHS.info;
  const cls = className ? `icon ${className}` : "icon";
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

let logoSequence = 0;

/** Small MuroCero mark: a shield containing a small "wall with a gap". */
function logoMark(size = 30) {
  const id = `mc-logo-${++logoSequence}`;
  return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-a" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
        <stop stop-color="#7EE8FA"/><stop offset=".55" stop-color="#0A84FF"/><stop offset="1" stop-color="#5E5CE6"/>
      </linearGradient>
    </defs>
    <path d="M20 3.5 7 8.3v10.2c0 8 5.2 13.7 13 17 7.8-3.3 13-9 13-17V8.3L20 3.5Z" fill="url(#${id}-a)"/>
    <path d="M20 5.2 8.6 9.4v9.1c0 7 4.5 12.1 11.4 15.1 6.9-3 11.4-8.1 11.4-15.1V9.4L20 5.2Z" stroke="rgba(255,255,255,.32)" stroke-width="1.2"/>
    <path d="M13 15.5h14M13 20h5M22.5 20H27M15.5 24.5h9" stroke="#fff" stroke-width="2.3" stroke-linecap="round" opacity=".95"/>
  </svg>`;
}

/** Decorative hero illustration: a layered shield built like a brick wall. */
function heroArt() {
  const bricks = [];
  const highlight = {
    "1-2": "url(#hs-brick-a)",
    "2-3": "url(#hs-brick-b)",
    "3-1": "url(#hs-brick-c)",
    "4-2": "url(#hs-brick-a)",
    "4-3": "rgba(255,255,255,.08)",
  };
  for (let row = 0; row < 6; row += 1) {
    const offset = row % 2 === 0 ? 42 : 21;
    for (let col = 0; col < 6; col += 1) {
      const x = offset + col * 43;
      const y = 74 + row * 34;
      const fill = highlight[`${row}-${col}`] || "rgba(255,255,255,.055)";
      bricks.push(`<rect x="${x}" y="${y}" width="38" height="27" rx="4" fill="${fill}"/>`);
    }
  }

  return `<div class="hero-visual" aria-hidden="true">
    <div class="hero-halo"></div>
    <div class="hero-ring ring-a"></div>
    <div class="hero-ring ring-b"></div>
    <div class="hero-ring ring-c"></div>
    <svg class="hero-shield" viewBox="0 0 300 340" fill="none">
      <defs>
        <linearGradient id="hs-body" x1="60" y1="40" x2="240" y2="300" gradientUnits="userSpaceOnUse">
          <stop stop-color="#1B3A60"/><stop offset=".52" stop-color="#0E2341"/><stop offset="1" stop-color="#081729"/>
        </linearGradient>
        <linearGradient id="hs-edge" x1="48" y1="30" x2="252" y2="310" gradientUnits="userSpaceOnUse">
          <stop stop-color="#B6F1FF"/><stop offset=".45" stop-color="#5AC8FA"/><stop offset="1" stop-color="#30D158"/>
        </linearGradient>
        <linearGradient id="hs-brick-a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7EE8FA"/><stop offset="1" stop-color="#0A84FF"/></linearGradient>
        <linearGradient id="hs-brick-b" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#A7F3D0"/><stop offset="1" stop-color="#30D158"/></linearGradient>
        <linearGradient id="hs-brick-c" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5AC8FA" stop-opacity=".55"/><stop offset="1" stop-color="#5E5CE6" stop-opacity=".55"/></linearGradient>
        <linearGradient id="hs-gloss" x1="150" y1="26" x2="150" y2="310" gradientUnits="userSpaceOnUse">
          <stop stop-color="#fff" stop-opacity=".2"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/>
        </linearGradient>
        <clipPath id="hs-clip"><path d="M150 26 48 62v92c0 78 42 127 102 156 60-29 102-78 102-156V62L150 26Z"/></clipPath>
        <filter id="hs-shadow" x="0" y="0" width="300" height="340" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="22" stdDeviation="20" flood-color="#020617" flood-opacity=".55"/>
        </filter>
      </defs>
      <path d="M150 26 48 62v92c0 78 42 127 102 156 60-29 102-78 102-156V62L150 26Z" fill="url(#hs-body)" filter="url(#hs-shadow)"/>
      <g clip-path="url(#hs-clip)">
        ${bricks.join("")}
        <path d="M150 26 48 62v92c0 78 42 127 102 156 60-29 102-78 102-156V62L150 26Z" fill="url(#hs-gloss)"/>
      </g>
      <path d="M150 26 48 62v92c0 78 42 127 102 156 60-29 102-78 102-156V62L150 26Z" stroke="url(#hs-edge)" stroke-width="2.6"/>
      <path d="M150 45 66 73v80c0 64 34 106 84 131 50-25 84-67 84-131V73L150 45Z" stroke="rgba(255,255,255,.13)" stroke-width="1.4"/>
      <circle cx="150" cy="16" r="4" fill="#A7F3D0"/>
      <circle cx="150" cy="16" r="9" fill="none" stroke="#A7F3D0" stroke-opacity=".35"/>
    </svg>
    <div class="visual-chip chip-ads"><span class="chip-ic">${icon("check", 13)}</span><span>${t("hero.chipAds")}</span></div>
    <div class="visual-chip chip-walls"><span class="chip-ic">${icon("check", 13)}</span><span>${t("hero.chipWalls")}</span></div>
    <div class="visual-chip chip-scroll"><span class="chip-ic">${icon("scroll", 13)}</span><span>${t("hero.chipScroll")}</span></div>
  </div>`;
}

/** Compact illustration used by tutorial steps 2 and 3. */
function tutorialMock(step) {
  const row2 = step === 2 ? t("tut.mockRow2") : t("tut.mockRow2");
  return `<div class="mock-panel" aria-hidden="true">
    <div class="mock-window">
      <div class="mock-bar"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span><em>${t("tut.mockTitle")}</em></div>
      <div class="mock-row">
        <span class="mock-ic">${icon("shieldCheck", 18)}</span>
        <div><strong>${t("tut.mockRow1")}</strong><small>${t("tut.mockRow1Sub")}</small></div>
        <span class="mock-switch on"></span>
      </div>
      <div class="mock-row">
        <span class="mock-ic alt">${icon("globe", 18)}</span>
        <div><strong>${row2}</strong><small>${t("tut.mockRow2Sub")}</small></div>
        <span class="mock-check">${icon("check", 13)}</span>
      </div>
    </div>
    <p class="mock-caption">${t("tut.s2PreviewHint")}</p>
  </div>`;
}
