/* MuroCero — inline SVG icons (no external assets). */

const ICON_PATHS = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  sparkles: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3"/>',
  shieldCheck: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5 5 14 14"/>',
  eyeOff: '<path d="M10.7 5.1A10.9 10.9 0 0 1 12 5c7 0 10 7 10 7a18 18 0 0 1-1.7 2.6M6.6 6.6C3.6 8.4 2 12 2 12s3 7 10 7a9.8 9.8 0 0 0 4.4-1"/><path d="m2 2 20 20M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  wall: '<path d="M3 21h18M5 21V9h4v12M11 21V3h4v18M17 21V11h4v10"/>',
  scroll: '<path d="M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M10 8h4M10 12h4M10 16h2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  auto: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  devices: '<rect x="2" y="4" width="20" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><rect x="7" y="7" width="4" height="6" rx="0.8"/><rect x="13" y="6" width="5" height="8" rx="1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  crown: '<path d="m2 8 4 10h12l4-10-5 3-3-6-3 6-5-3Z"/><path d="M6 18h12"/>',
  external: '<path d="M14 4h6v6M10 14 20 4M18 14v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-3M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 3M20 20v-4h-4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<path d="M12 3 2.8 19h18.4L12 3Z"/><path d="M12 9v4M12 16.5h.01"/>',
  heart: '<path d="M19.5 12.6 12 20l-7.5-7.4A4.8 4.8 0 0 1 12 5.2a4.8 4.8 0 0 1 7.5 7.4Z"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8c-2-3-5-3.5-5-1.5S9.5 8 12 8c2-3 5-3.5 5-1.5S14.5 8 12 8Z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  play: '<path d="M8 5.5v13l11-6.5-11-6.5Z"/>',
  power: '<path d="M12 3v9"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
  speed: '<path d="M4.2 18a8.5 8.5 0 1 1 15.6 0"/><path d="m12 14 4.2-4.2"/><circle cx="12" cy="14" r="1.6"/><path d="M3 18h2M19 18h2"/>',
  dns: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  globe2: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z"/>',
};

function icon(name, size = 20, className = "") {
  const body = ICON_PATHS[name] || ICON_PATHS.info;
  const cls = className ? ` class="${className}"` : "";
  return `<svg${cls} class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function logoMark(size = 32) {
  // Own mark: a clean silver shield with an open doorway cut out of its base
  // (MuroCero = zero wall) over a deep ink squircle with a cool rim light.
  return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="mcLogoBg" x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
        <stop stop-color="#12243A"/><stop offset="0.55" stop-color="#0B1624"/><stop offset="1" stop-color="#0B4A46"/>
      </linearGradient>
      <linearGradient id="mcLogoShield" x1="20" y1="12" x2="44" y2="55" gradientUnits="userSpaceOnUse">
        <stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#D6E8FA"/>
      </linearGradient>
      <mask id="mcLogoOpen">
        <rect width="64" height="64" fill="#fff"/>
        <path d="M26.8 50V37.6a5.2 5.2 0 0 1 10.4 0V50Z" fill="#000"/>
      </mask>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#mcLogoBg)"/>
    <rect x="2.8" y="2.8" width="58.4" height="58.4" rx="16.2" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.4"/>
    <g mask="url(#mcLogoOpen)">
      <path d="M32 10.5 49 17v12.8c0 11.6-7 18.7-17 23.7-10-5-17-12.1-17-23.7V17l17-6.5Z" fill="url(#mcLogoShield)"/>
    </g>
    <circle cx="32" cy="27.4" r="2.7" fill="#5AC8FA"/>
  </svg>`;
}

globalThis.icon = icon;
globalThis.logoMark = logoMark;
