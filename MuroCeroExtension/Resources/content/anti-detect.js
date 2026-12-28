/*
 * MuroCero — anti-detection userscript (page context, document_start, top frame).
 *
 * Two layers, one goal: stop anti-adblock walls without fighting the page:
 *
 *  Basic (always in the free version)
 *   - Neutralises common decoy variables that anti-adblock scripts set or read.
 *   - Removes known anti-adblock modals by id/class.
 *   - Restores page scroll after removing a wall.
 *
 *  Advanced (MuroCero Plus, optional)
 *   - Makes bait elements report a visible box so measurement-based detectors
 *     do not conclude that an ad blocker is hiding them.
 *   - Finds generic modal overlays by their anti-adblock text (several languages).
 *   - Watches class/id changes so late walls are removed too.
 *
 * Configuration arrives from the isolated bridge through window.postMessage.
 * The script is intentionally dependency-free and uses one DOM observer.
 */
(() => {
  "use strict";

  const GUARD = Symbol.for("murocero.anti-detect.v1");
  if (window[GUARD]) return;
  try {
    Object.defineProperty(window, GUARD, { value: true, enumerable: false, configurable: false });
  } catch (_error) {
    return;
  }

  // Keep references before the page can replace them.
  const native = {
    defineProperty: Object.defineProperty,
    getOwnPropertyDescriptor: Object.getOwnPropertyDescriptor,
    getComputedStyle: window.getComputedStyle,
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    requestAnimationFrame: window.requestAnimationFrame
      ? window.requestAnimationFrame.bind(window)
      : (callback) => window.setTimeout(callback, 16),
  };

  const state = {
    bypassEnabled: true,
    bypassAdvanced: false,
    removeModals: true,
    restoreScroll: true,
    countCleaned: true,
    plusActive: false,
    observedClassChanges: false,
    removeCount: 0,
    removeWindowStartedAt: 0,
  };

  const BRIDGE_SOURCE = "murocero-bridge";
  const MAIN_SOURCE = "murocero-main";

  // ---------------------------------------------------------------------------
  // 0. Stealth helpers
  // ---------------------------------------------------------------------------

  // Pages often check `Function.prototype.toString.call(fn)` to see if a DOM
  // method was replaced. Patched functions keep the native source text.
  const disguisedFunctions = new WeakMap();
  const nativeFunctionToString = Function.prototype.toString;

  function disguise(patched, original) {
    try {
      disguisedFunctions.set(patched, original || patched);
    } catch (_error) {
      // WeakMap failure is non-fatal.
    }
    return patched;
  }

  try {
    const maskedToString = disguise(function toString() {
      const original = disguisedFunctions.get(this);
      if (original) {
        try {
          return nativeFunctionToString.call(original);
        } catch (_error) {
          // Fall through to the real function.
        }
      }
      return nativeFunctionToString.call(this);
    }, nativeFunctionToString);
    native.defineProperty(maskedToString, "name", { value: "toString", configurable: true });
    Function.prototype.toString = maskedToString;
  } catch (_error) {
    // Non-fatal: patches still work without the mask.
  }

  // ---------------------------------------------------------------------------
  // 1. Decoy variables
  // ---------------------------------------------------------------------------

  const DECOY_FALSE = [
    "adblock",
    "adBlock",
    "AdBlock",
    "adblockDetected",
    "adBlockDetected",
    "AdBlockDetected",
    "adblock_detected",
    "ad_block_detected",
    "adblockEnabled",
    "adBlockEnabled",
    "adblockActive",
    "adBlockActive",
    "adblockRunning",
    "adblocker",
    "adBlocker",
    "adBlockerDetected",
    "hasAdblock",
    "hasAdBlock",
    "AdblockPlus",
    "adblockPlus",
    "ABP",
    "abp",
    "isAdblockActive",
    "isAdBlockActive",
    "AdBlockingDetected",
    "adblockingDetected",
  ];

  const DECOY_TRUE = [
    "canRunAds",
    "canShowAds",
    "adsEnabled",
    "adsAllowed",
    "areAdsAllowed",
    "showAds",
    "canDisplayAds",
    "adBlockNotDetected",
    "adsNotBlocked",
    "adsLoaded",
  ];

  function makeFakeDetector() {
    const detector = function muroceroDetector() {
      return false;
    };
    const noop = function noop() {};
    try {
      Object.defineProperties(detector, {
        detected: { get: () => false, enumerable: true },
        isDetected: { get: () => false, enumerable: true },
        adBlockDetected: { get: () => false, enumerable: true },
        _options: { value: {}, enumerable: false },
      });
    } catch (_error) {
      // Non-fatal: callable detector is still enough for most pages.
    }
    detector.onDetected = noop;
    detector.onNotDetected = (callback) => {
      if (typeof callback === "function") {
        try {
          callback();
        } catch (_error) {
          // Page callback errors must not break the page.
        }
      }
    };
    detector.on = noop;
    detector.off = noop;
    detector.emitEvent = noop;
    detector.clearEvent = noop;
    detector.setOption = noop;
    detector.options = {};
    return detector;
  }

  function installDecoy(name, value, configurable) {
    try {
      if (configurable) {
        native.defineProperty(window, name, {
          get() {
            return state.bypassEnabled ? value : undefined;
          },
          set() {
            // Swallow page assignments so a stray `window.X = true` cannot
            // re-enable a detection flag.
          },
          enumerable: false,
          configurable: true,
        });
      }
    } catch (_error) {
      // Some hosts expose non-configurable globals; leave those alone.
    }
  }

  for (const name of DECOY_FALSE) installDecoy(name, false, true);
  for (const name of DECOY_TRUE) installDecoy(name, true, true);
  for (const name of ["blockAdBlock", "fuckAdBlock", "FuckAdBlock", "BlockAdBlock"]) {
    installDecoy(name, makeFakeDetector(), true);
  }

  // ---------------------------------------------------------------------------
  // 2. Advanced bait measurement patches (Plus)
  // ---------------------------------------------------------------------------

  const BAIT_NAME_RE =
    /(^|[\s_-])(ads?|advert(?:isement)?s?|adsbox|adsbygoogle|ad-?banner|ad-?box|ad-?container|ad-?slot|ad-?wrapper|ad-?unit|sponsor(?:ed)?|sponsored-?ad|banner-?ad|text-?ad|ad-?placeholder|adblock-?detect|ads-?test|ad-?leaderboard|ad-?billboard|ad-?rect)([\s_-]|$)/i;

  function elementName(element) {
    if (!element || typeof element !== "object") return "";
    let className = "";
    try {
      className = typeof element.className === "string" ? element.className : element.getAttribute?.("class") || "";
    } catch (_error) {
      className = "";
    }
    let id = "";
    try {
      id = typeof element.id === "string" ? element.id : "";
    } catch (_error) {
      id = "";
    }
    return `${id} ${className}`;
  }

  function isBaitElement(element) {
    if (!element || element.nodeType !== 1) return false;
    const name = elementName(element);
    if (name && BAIT_NAME_RE.test(name)) return true;
    try {
      if (element.hasAttribute?.("data-ad") || element.hasAttribute?.("data-ad-slot") || element.hasAttribute?.("data-ad-client")) return true;
    } catch (_error) {
      return false;
    }
    return false;
  }

  function advancedBaitActive() {
    // Bait measurement protection is part of the basic bypass: every user must
    // look like a normal browser to silent anti-adblock scripts.
    return state.bypassEnabled;
  }

  function patchBaitMeasurements() {
    // offsetWidth / offsetHeight: return a plausible box for hidden bait nodes.
    for (const property of ["offsetWidth", "offsetHeight", "clientWidth", "clientHeight"]) {
      try {
        const descriptor = native.getOwnPropertyDescriptor(HTMLElement.prototype, property);
        if (!descriptor || typeof descriptor.get !== "function") continue;
        native.defineProperty(HTMLElement.prototype, property, {
          configurable: true,
          enumerable: descriptor.enumerable,
          get: disguise(function () {
            const value = descriptor.get.call(this);
            if (value === 0 && advancedBaitActive() && isBaitElement(this)) return property.toLowerCase().includes("height") ? 250 : 300;
            return value;
          }, descriptor.get),
        });
      } catch (_error) {
        // Ignore hosts where the prototype cannot be changed.
      }
    }

    try {
      const originalOffsetParent = native.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");
      if (originalOffsetParent && typeof originalOffsetParent.get === "function") {
        native.defineProperty(HTMLElement.prototype, "offsetParent", {
          configurable: true,
          enumerable: originalOffsetParent.enumerable,
          get: disguise(function () {
            const value = originalOffsetParent.get.call(this);
            if (value === null && advancedBaitActive() && isBaitElement(this)) return document.body || document.documentElement;
            return value;
          }, originalOffsetParent.get),
        });
      }
    } catch (_error) {
      // Non-fatal.
    }

    try {
      const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
      if (typeof originalGetBoundingClientRect === "function") {
        Element.prototype.getBoundingClientRect = disguise(function getBoundingClientRect() {
          const rect = originalGetBoundingClientRect.call(this);
          if (rect.width === 0 && rect.height === 0 && advancedBaitActive() && isBaitElement(this)) {
            return { x: 0, y: 0, top: 0, left: 0, right: 300, bottom: 250, width: 300, height: 250, toJSON() { return {}; } };
          }
          return rect;
        }, originalGetBoundingClientRect);
      }
    } catch (_error) {
      // Non-fatal.
    }

    try {
      const originalGetClientRects = Element.prototype.getClientRects;
      if (typeof originalGetClientRects === "function") {
        Element.prototype.getClientRects = disguise(function getClientRects() {
          const rects = originalGetClientRects.call(this);
          if ((!rects || rects.length === 0) && advancedBaitActive() && isBaitElement(this)) {
            return [{ x: 0, y: 0, top: 0, left: 0, right: 300, bottom: 250, width: 300, height: 250, toJSON() { return {}; } }];
          }
          return rects;
        }, originalGetClientRects);
      }
    } catch (_error) {
      // Non-fatal.
    }

    try {
      const originalGetComputedStyle = native.getComputedStyle;
      window.getComputedStyle = disguise(function getComputedStyle(element, pseudoElement) {
        const style = originalGetComputedStyle.call(window, element, pseudoElement);
        if (!advancedBaitActive() || pseudoElement || !isBaitElement(element)) return style;
        try {
          return new Proxy(style, {
            get(target, property) {
              if (property === "display" || property === "visibility" || property === "opacity") {
                const real = target[property];
                if (property === "display" && real === "none") return "block";
                if (property === "visibility" && real === "hidden") return "visible";
                if (property === "opacity" && Number(real) === 0) return "1";
                return real;
              }
              if (property === "getPropertyValue") {
                return (name) => {
                  const real = target.getPropertyValue(name);
                  const key = String(name).toLowerCase();
                  if (key === "display" && real === "none") return "block";
                  if (key === "visibility" && real === "hidden") return "visible";
                  return real;
                };
              }
              const value = target[property];
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
        } catch (_error) {
          return style;
        }
      }, originalGetComputedStyle);
    } catch (_error) {
      // Non-fatal.
    }

    try {
      if (typeof Element.prototype.checkVisibility === "function") {
        const originalCheckVisibility = Element.prototype.checkVisibility;
        Element.prototype.checkVisibility = disguise(function checkVisibility(...args) {
          if (advancedBaitActive() && isBaitElement(this)) return true;
          return originalCheckVisibility.apply(this, args);
        }, originalCheckVisibility);
      }
    } catch (_error) {
      // Non-fatal.
    }
  }

  if (state.bypassEnabled) patchBaitMeasurements();

  // ---------------------------------------------------------------------------
  // 3. Anti-adblock wall detection and removal
  // ---------------------------------------------------------------------------

  const WALL_TEXT_SOURCES = [
    // Spanish
    "\\b(desactiva|deshabilita|desactiva|quita|elimina|apaga|desbloquea|permite|permitir|whitelist)\\b[^.!?\\n]{0,70}\\b(bloqueador|adblock|bloqueo de anuncios|extensi[oó]n|anuncios)\\b",
    "\\b(bloqueador de anuncios?|adblock|ad ?block(?:er|ing)?)\\b[^.!?\\n]{0,50}\\b(detectad[oa]|activ[oa]|habilitad[oa]|instalad[oa]|presente|en uso)\\b",
    "\\b(est[aá]s usando|usas|tienes instalado|hemos detectado)\\b[^.!?\\n]{0,50}\\b(bloqueador|adblock|extensi[oó]n)\\b",
    // English
    "\\b(disable|turn off|remove|deactivate|pause|allowlist|whitelist)\\b[^.!?\\n]{0,70}\\b(adblock|ad blocker|ad blocking|adblocker|blocker|extension)\\b",
    "\\b(adblock|ad blocker|ad blocking|adblocker)\\b[^.!?\\n]{0,50}\\b(detected|enabled|active|installed|present|running)\\b",
    "\\b(you(?:'re| are)? using|we(?:'ve| have)? detected|it looks like you(?:'re| are)? using)\\b[^.!?\\n]{0,60}\\b(ad ?block(?:er|ing)?|blocker)\\b",
    "\\b(anti-?adblock|adblock wall|ad blocker wall)\\b",
    // Portuguese
    "\\b(desative|desativar|desliga|remova|desbloqueie)\\b[^.!?\\n]{0,60}\\b(bloqueador|adblock|extens[aã]o)\\b",
    "\\b(bloqueador de an[uú]ncios?)\\b[^.!?\\n]{0,50}\\b(detectad[oa]|ativ[oa]|instalad[oa])\\b",
    // French
    "\\b(d[eé]sactivez|d[eé]sactiver|d[eé]sactive|retirez|enlevez)\\b[^.!?\\n]{0,60}\\b(bloqueur|adblock|extension|publicit[eé]s?)\\b",
    "\\b(bloqueur de publicit[eé]|bloqueur de pub|adblock)\\b[^.!?\\n]{0,50}\\b(d[eé]tect[eé]|activ[eé]|install[eé])\\b",
    // German
    "\\b(deaktiviere|deaktivieren|deaktiviere|entferne|schalte)\\b[^.!?\\n]{0,60}\\b(werbeblocker|adblocker|adblock|erweiterung)\\b",
    "\\b(werbeblocker|adblocker|adblock)\\b[^.!?\\n]{0,50}\\b(erkannt|aktiv|installiert|eingeschaltet)\\b",
    // Italian
    "\\b(disattiva|disattivare|rimuovi|togli)\\b[^.!?\\n]{0,60}\\b(adblock|blocco annunci|blocco pubblicitario|estensione)\\b",
    "\\b(blocco annunci|adblock|ad blocker)\\b[^.!?\\n]{0,50}\\b(rilevato|attivo|installato)\\b",
    // Catalan
    "\\b(desactiva|desactivar|treu|elimina)\\b[^.!?\\n]{0,60}\\b(bloquejador|adblock|extensi[oó])\\b",
  ];
  const WALL_TEXT_RE = new RegExp(WALL_TEXT_SOURCES.join("|"), "i");

  // Known anti-adblock code names. These are specific enough to remove when
  // they look like an overlay or contain wall text.
  const WALL_SELECTOR = [
    '[id*="adblock" i]',
    '[class*="adblock" i]',
    '[id*="ad-block" i]',
    '[class*="ad-block" i]',
    '[id*="ad_block" i]',
    '[class*="ad_block" i]',
    '[id*="anti-adblock" i]',
    '[class*="anti-adblock" i]',
    '[id*="adblocker" i]',
    '[class*="adblocker" i]',
    '[id*="adb-detected" i]',
    '[class*="adb-detected" i]',
    '[class*="block-adblock" i]',
    '[class*="adblock-wall" i]',
    '[class*="adblock-modal" i]',
    '[class*="adblock-overlay" i]',
    '[class*="adblock-popup" i]',
    "[data-adblock]",
    "[data-adblock-detected]",
  ].join(",");

  const STRONG_WALL_RE =
    /(anti-?adblock|adblock[-_ ]?(wall|modal|overlay|popup|detected|detector|notice|message|lock|screen)|adb[-_ ]?detected|block[-_ ]?adblock|adblocker[-_ ]?(wall|modal|overlay|popup|detected)|adblock[-_ ]?blocker[-_ ]?(modal|overlay|wall|detected))/i;

  const OVERLAY_SELECTOR = [
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[aria-modal="true"]',
    '[class*="modal" i]',
    '[class*="overlay" i]',
    '[class*="popup" i]',
    '[id*="modal" i]',
    '[id*="overlay" i]',
    '[id*="popup" i]',
  ].join(",");

  const LOCK_CLASS_RE =
    /^(modal-open|modal-active|no-scroll|noscroll|scroll-lock|scroll-locked|scroll-disabled|overflow-hidden|body-locked|popup-open|adblock-open|adblock-active|adblock-lock|adblock-modal-open|adblock-overlay-open)$/i;

  function classAndId(element) {
    return `${element.id || ""} ${typeof element.className === "string" ? element.className : ""}`;
  }

  function isStrongWallHint(element) {
    const value = classAndId(element);
    return !!value.trim() && STRONG_WALL_RE.test(value);
  }

  function isWeakWallHint(element) {
    return /adblock|ad-block|ad_block|adb-detected/i.test(classAndId(element));
  }

  function safeText(element, limit = 1200) {
    try {
      return (element.textContent || "").replace(/\s+/g, " ").trim().slice(0, limit);
    } catch (_error) {
      return "";
    }
  }

  function isOverlayLike(element) {
    if (!element || element.nodeType !== 1) return false;
    if (element === document.body || element === document.documentElement) return false;
    try {
      if (element.getAttribute("role") === "dialog" || element.getAttribute("role") === "alertdialog" || element.getAttribute("aria-modal") === "true") {
        return true;
      }
      const style = native.getComputedStyle(element);
      if (style.position === "fixed" || style.position === "sticky") return true;
      const zIndex = parseInt(style.zIndex, 10);
      return Number.isFinite(zIndex) && zIndex >= 900;
    } catch (_error) {
      return false;
    }
  }

  function findRemovalTarget(element) {
    if (!element || element.nodeType !== 1) return null;
    if (element === document.body || element === document.documentElement) return null;

    let target = element;
    let current = element;
    // Climb to the outer modal wrapper while it still looks like part of the
    // wall. Cap the climb so a page-wide fixed layout is never removed.
    for (let depth = 0; depth < 7; depth += 1) {
      const parent = current.parentElement;
      if (!parent || parent === document.body || parent === document.documentElement) break;
      const parentStrong = isStrongWallHint(parent);
      const parentTextWall = WALL_TEXT_RE.test(safeText(parent, 1200));
      if (parentStrong || (isOverlayLike(parent) && parentTextWall)) {
        target = parent;
        current = parent;
      } else {
        break;
      }
    }
    return target;
  }

  function postTelemetry(kind) {
    if (!state.countCleaned) return;
    try {
      window.postMessage({ source: MAIN_SOURCE, type: "telemetry", kind }, "*");
    } catch (_error) {
      // Ignore postMessage failures.
    }
  }

  function unlockElement(element) {
    if (!element || !element.style) return false;
    let changed = false;
    try {
      for (const property of ["overflow", "overflow-x", "overflow-y"]) {
        const value = element.style.getPropertyValue(property).toLowerCase();
        if (value === "hidden" || value === "clip") {
          element.style.removeProperty(property);
          changed = true;
        }
      }
      if (element.classList) {
        for (const className of Array.from(element.classList)) {
          if (LOCK_CLASS_RE.test(className)) {
            element.classList.remove(className);
            changed = true;
          }
        }
      }
    } catch (_error) {
      // Ignore readonly style objects.
    }
    return changed;
  }

  function restorePageScroll() {
    let changed = false;
    const html = document.documentElement;
    const body = document.body;

    if (html) changed = unlockElement(html) || changed;
    if (body) changed = unlockElement(body) || changed;

    for (const element of [html, body]) {
      if (!element) continue;
      try {
        const computed = native.getComputedStyle(element);
        if (computed.overflow === "hidden" || computed.overflowY === "hidden") {
          element.style.setProperty("overflow-y", "auto", "important");
          element.style.setProperty("overflow-x", "auto", "important");
          changed = true;
        }
      } catch (_error) {
        // Non-fatal.
      }
    }

    // Some walls pin <body> while open. Only reset it when overflow was also
    // locked, so normal fixed-position layouts stay untouched.
    if (body) {
      try {
        const inline = body.style;
        if (inline.position === "fixed" && (inline.overflow === "hidden" || inline.overflowY === "hidden")) {
          inline.removeProperty("position");
          inline.removeProperty("top");
          inline.removeProperty("left");
          inline.removeProperty("width");
          changed = true;
        }
      } catch (_error) {
        // Non-fatal.
      }
    }

    if (changed) {
      postTelemetry("scrollRestored");
      try {
        window.dispatchEvent(new Event("resize"));
      } catch (_error) {
        // Non-fatal.
      }
    }
    return changed;
  }

  function removeWall(element) {
    if (!state.bypassEnabled || !state.removeModals) return false;
    const target = findRemovalTarget(element);
    if (!target || !target.isConnected) return false;

    // Safety valve: a pathological page that recreates walls forever should
    // not turn into an endless remove loop.
    const now = Date.now();
    if (now - state.removeWindowStartedAt > 10_000) {
      state.removeWindowStartedAt = now;
      state.removeCount = 0;
    }
    if (state.removeCount > 60) return false;
    state.removeCount += 1;

    try {
      target.remove();
    } catch (_error) {
      try {
        target.style.setProperty("display", "none", "important");
      } catch (_inner) {
        return false;
      }
    }

    postTelemetry("wallsRemoved");
    if (state.restoreScroll) restorePageScroll();
    return true;
  }

  function processCandidate(element) {
    if (!element || element.nodeType !== 1 || !element.isConnected) return;
    if (!state.bypassEnabled || !state.removeModals) return;
    if (element === document.body || element === document.documentElement) return;

    const strong = isStrongWallHint(element);
    const weak = !strong && isWeakWallHint(element);
    if (!strong && !weak) return;

    if (strong) {
      // Strong wall names are removed when they are overlays or contain wall
      // text. A tiny inline "adblock detected" note counts as a wall too.
      const text = safeText(element, 1200);
      if (WALL_TEXT_RE.test(text) || isOverlayLike(element)) {
        removeWall(element);
      }
      return;
    }

    const text = safeText(element, 1200);
    if (text && WALL_TEXT_RE.test(text)) {
      removeWall(element);
      return;
    }
    // A plain "adblock" id/class is often just the wall's inner container;
    // remove it only when it sits inside an overlay.
    try {
      const overlay = element.closest('[role="dialog"],[aria-modal="true"],[class*="modal" i],[class*="overlay" i],[class*="popup" i]');
      if (overlay && overlay !== document.body && overlay !== document.documentElement) {
        removeWall(overlay);
      }
    } catch (_error) {
      // Non-fatal.
    }
  }

  // Text-based wall detection is part of the free bypass: it only removes
  // overlay-like elements whose text explicitly asks to disable an ad blocker.
  function scanTextWalls(root) {
    if (!state.bypassEnabled || !state.removeModals) return;
    const nodes = [];
    try {
      if (root.matches && root.matches(OVERLAY_SELECTOR)) nodes.push(root);
    } catch (_error) {
      // Ignore selector errors on exotic element types.
    }
    try {
      const found = root.querySelectorAll(OVERLAY_SELECTOR);
      const limit = Math.min(found.length, 120 - nodes.length);
      for (let index = 0; index < limit; index += 1) nodes.push(found[index]);
    } catch (_error) {
      // Ignore selector errors and keep whatever was collected.
    }
    for (const element of nodes) {
      if (!element.isConnected || element === document.body || element === document.documentElement) continue;
      const text = safeText(element, 1200);
      if (!text || !WALL_TEXT_RE.test(text)) continue;
      if (isOverlayLike(element)) removeWall(element);
    }
  }

  function scanRoot(root) {
    if (!root || root.nodeType !== 1 || !state.bypassEnabled || !state.removeModals) return;
    try {
      if (root.matches(WALL_SELECTOR)) processCandidate(root);
    } catch (_error) {
      // Ignore invalid selector errors on exotic element types.
    }
    if (root.childElementCount) {
      let found;
      try {
        found = root.querySelectorAll(WALL_SELECTOR);
      } catch (_error) {
        found = null;
      }
      if (found) {
        const limit = Math.min(found.length, 80);
        for (let index = 0; index < limit; index += 1) processCandidate(found[index]);
      }
    }
    scanTextWalls(root);
  }

  // ---------------------------------------------------------------------------
  // 4. One shared DOM observer
  // ---------------------------------------------------------------------------

  function isObservedRootReady() {
    return !!(document.documentElement || document.body);
  }

  let observer = null;
  let pendingRoots = new Set();
  let flushTimer = null;
  const fullScanTimers = new Set();

  function scheduleFlush(delay = 45) {
    if (flushTimer) return;
    flushTimer = native.setTimeout(flushPending, delay);
  }

  function flushPending() {
    flushTimer = null;
    if (!pendingRoots.size) return;
    const roots = Array.from(pendingRoots);
    pendingRoots = new Set();

    // A large burst of inserted nodes is cheaper to handle as one full scan.
    if (roots.length > 24) {
      scanRoot(document.documentElement);
      return;
    }

    // Drop roots contained in another pending root; scanning the outer root
    // already covers them.
    const topLevel = roots.filter((root, index) => {
      if (!root.isConnected) return false;
      for (let otherIndex = 0; otherIndex < roots.length; otherIndex += 1) {
        if (otherIndex === index) continue;
        const other = roots[otherIndex];
        if (other !== root && other.contains && other.contains(root)) return false;
      }
      return true;
    });

    for (const root of topLevel) scanRoot(root);
  }

  function noteAddedNode(node) {
    if (!node || node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "LINK" || tag === "META" || tag === "HEAD") return;
    pendingRoots.add(node);
  }

  function startObserver() {
    if (observer || !isObservedRootReady()) return;
    const target = document.documentElement || document;
    observer = new MutationObserver((mutations) => {
      if (!state.bypassEnabled || !state.removeModals) return;
      let relevant = false;
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) {
              noteAddedNode(node);
              relevant = true;
            }
          }
        } else if (mutation.type === "attributes") {
          const targetElement = mutation.target;
          if (targetElement && targetElement.nodeType === 1 && (isWeakWallHint(targetElement) || isStrongWallHint(targetElement))) {
            pendingRoots.add(targetElement);
            relevant = true;
          }
        }
      }
      if (relevant) scheduleFlush();
    });

    try {
      observer.observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "id"],
      });
    } catch (_error) {
      // Very old Safari without attributeFilter support: fall back to childList.
      try {
        observer.observe(target, { childList: true, subtree: true });
      } catch (_inner) {
        observer = null;
      }
    }
  }

  function scheduleFullScan(delay) {
    const timer = native.setTimeout(() => {
      fullScanTimers.delete(timer);
      if (state.bypassEnabled && state.removeModals) scanRoot(document.documentElement);
    }, delay);
    fullScanTimers.add(timer);
  }

  function onReady() {
    startObserver();
    scanRoot(document.documentElement);
    // Walls sometimes appear after images or async scripts finish.
    scheduleFullScan(900);
    scheduleFullScan(2_600);
    if (state.bypassAdvanced && state.plusActive) scheduleFullScan(4_500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady, { once: true });
  } else {
    onReady();
  }
  window.addEventListener("load", () => {
    if (state.bypassEnabled && state.removeModals) scheduleFullScan(350);
  });

  // Start as early as possible so parser-inserted walls are seen immediately.
  if (document.documentElement) startObserver();

  // ---------------------------------------------------------------------------
  // 5. Configuration from the bridge
  // ---------------------------------------------------------------------------

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== BRIDGE_SOURCE || event.data.type !== "config") return;
    const incoming = event.data.config || {};

    const wasAdvanced = state.bypassAdvanced && state.plusActive;
    state.bypassEnabled = incoming.bypassEnabled !== false;
    state.plusActive = incoming.plusActive === true;
    state.bypassAdvanced = state.plusActive && incoming.bypassAdvanced !== false;
    state.removeModals = incoming.removeModals !== false;
    state.restoreScroll = incoming.restoreScroll !== false;
    state.countCleaned = incoming.countCleaned !== false;

    const isAdvanced = state.bypassAdvanced && state.plusActive;

    if (isAdvanced && !wasAdvanced && observer) {
      // Upgrade the observer to watch class/id changes for late walls.
      try {
        observer.disconnect();
        observer.observe(document.documentElement || document, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class", "id"],
        });
      } catch (_error) {
        // Non-fatal.
      }
      scheduleFullScan(120);
    }

    if (state.bypassEnabled && state.removeModals) scheduleFullScan(60);
  });
})();
