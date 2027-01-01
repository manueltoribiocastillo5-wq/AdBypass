/*
 * MuroCero — anti-detection userscript (page context, document_start, top frame).
 *
 * Three layers, one goal: stop anti-adblock walls without fighting the page:
 *   1) API decoys and fake detector scripts (answered 200 OK, empty body).
 *   2) Wall, dark backdrop, overlay and scroll removal.
 *   3) Preventive wall CSS injected by the bridge plus continuous observation
 *      and late rescans (stronger with Plus).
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
    viewMode: "auto",
    adSelectors: [],
    observedClassChanges: false,
    removeCount: 0,
    removeWindowStartedAt: 0,
    lastWallAt: 0,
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
    "isAdBlockDetected",
    "adBlockIsDetected",
    "adblockDetectedFlag",
    "AdBlockDetectedFlag",
    "detectAdBlock",
    "adblockDetectedResult",
    "adblockInstalled",
    "adBlockInstalled",
    "adblockerActive",
    "adBlockerActive",
    "adblockerDetected",
    "adblockerInstalled",
    "adBlockingEnabled",
    "adblockingEnabled",
    "isAdblockerActive",
    "isAdblockerDetected",
    "isAdblockDetected",
    "isAdBlocking",
    "hasAdblocker",
    "hasAdBlocker",
    "uBlockDetected",
    "ublockDetected",
    "uBlockActive",
    "ublockActive",
    "adsBlocked",
    "adsBlockedCount",
    "adBlocked",
    "adblockDetectedCount",
    "adblockStatus",
    "adBlockStatus",
    "adBlockDetectedFlag",
    "AdBlockDetectedFlag",
    "blockAdBlockEnabled",
    "adblockDetectionResult",
    "adBlockEnabledFlag",
    "adsBlockedByBlocker",
    "isUsingAdblock",
    "usingAdblock",
    "adblockerPresent",
    "adBlockPresent",
    "haveAdblock",
    "haveAdBlock",
    "detectedAdblock",
    "detectedAdBlock",
    "adBlockIsActive",
    "adblockingActive",
    "adBlockerRunning",
    "adblock_is_active",
  ];

  const DECOY_TRUE = [
    "canRunAds",
    "canShowAds",
    "adsEnabled",
    "adsAllowed",
    "areAdsAllowed",
    "showAds",
    "canDisplayAds",
    "canLoadAds",
    "adBlockNotDetected",
    "adsNotBlocked",
    "adsLoaded",
    "canRunAdsNow",
    "adsAllowedNow",
    "displayAds",
    "adsVisible",
    "advertisingEnabled",
    "adsReady",
    "adblockNotDetected",
    "adBlockNotDetectedFlag",
    "isAdblockDisabled",
    "adBlockDisabled",
  ];

  // Decoy counters that pages expect to be a positive number (for example
  // the classic `google_ad_status = 1` check used by anti-adblock scripts).
  const DECOY_ONE = [
    "google_ad_status",
    "adsbygoogle_status",
    "adblock_status",
    "adBlockStatusFlag",
  ];

  function makeFakeDetector(globalName) {
    // Pages fingerprint detectors by `Function.prototype.name`; each decoy gets
    // the name the real library would use, so `name` checks cannot tell.
    const noop = function noop() {};
    // Works both as `FuckAdBlock(...)` and `new FuckAdBlock(...)`.
    let detector;
    try {
      detector = new Function(
        `return function ${/^[A-Za-z_$][\w$]*$/.test(globalName) ? globalName : "BlockAdBlock"}() {};`,
      )();
    } catch (_error) {
      detector = function muroceroDetector() {};
    }
    const notifyNotDetected = (callback) => {
      if (typeof callback === "function") {
        try {
          callback();
        } catch (_error) {
          // Page callback errors must not break the page.
        }
      }
    };
    const decorate = (target) => {
      if (!target || typeof target !== "object") return target;
      try {
        Object.defineProperties(target, {
          detected: { get: () => false, enumerable: true, configurable: true },
          isDetected: { get: () => false, enumerable: true, configurable: true },
          adBlockDetected: { get: () => false, enumerable: true, configurable: true },
          adBlockDetectedCount: { get: () => 0, enumerable: true, configurable: true },
          _options: { value: {}, enumerable: false, configurable: true },
          check: { value: () => false, enumerable: false, configurable: true },
          onDetected: {
            value: function onDetected() {
              return target;
            },
            enumerable: false,
            configurable: true,
          },
          onNotDetected: {
            value: function onNotDetected(callback) {
              notifyNotDetected(callback);
              return target;
            },
            enumerable: false,
            configurable: true,
          },
          on: {
            value: function on(eventName, callback) {
              if (/not/i.test(String(eventName))) notifyNotDetected(callback);
              return target;
            },
            enumerable: false,
            configurable: true,
          },
          off: {
            value: function off() {
              return target;
            },
            enumerable: false,
            configurable: true,
          },
          emitEvent: {
            value: function emitEvent(eventName, callback) {
              if (/not/i.test(String(eventName))) notifyNotDetected(callback);
              return target;
            },
            enumerable: false,
            configurable: true,
          },
          clearEvent: { value: noop, enumerable: false, configurable: true },
          setOption: {
            value: function setOption() {
              return target;
            },
            enumerable: false,
            configurable: true,
          },
          options: { value: {}, enumerable: false, configurable: true },
        });
      } catch (_error) {
        // Non-fatal: callable detector is still enough for most pages.
      }
      return target;
    };
    detector.prototype.onNotDetected = function onNotDetected(callback) {
      notifyNotDetected(callback);
      return this;
    };
    decorate(detector);
    decorate(detector.prototype);
    const originalDetector = detector;
    const wrapper = disguise(function Detected() {
      const instance = new.target ? this : {};
      decorate(instance);
      return instance;
    }, originalDetector);
    try {
      native.defineProperty(wrapper, "name", { value: detector.name, configurable: true });
    } catch (_error) {
      // Non-fatal.
    }
    wrapper.prototype = detector.prototype;
    decorate(wrapper);
    return wrapper;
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
  for (const name of DECOY_ONE) installDecoy(name, 1, true);
  for (const name of [
    "blockAdBlock",
    "fuckAdBlock",
    "FuckAdBlock",
    "BlockAdBlock",
    "blockAdBlockDetector",
    "adBlockDetector",
    "AdBlockDetector",
    "adblockDetect",
    "AdblockDetect",
    "detectAdblock",
    "detectAdBlock",
    "AdBlockDetect",
  ]) {
    installDecoy(name, makeFakeDetector(name), true);
  }

  // adsbygoogle is the most common ad slot loader. Keep a working stub so
  // pages that check `window.adsbygoogle` do not conclude it was blocked.
  try {
    const adsbygoogleStub = {
      loaded: true,
      loadedIns: true,
      requestNonPersonalizedAds: 0,
      enable_page_level_ads: true,
      push: function push() {
        return 1;
      },
    };
    native.defineProperty(window, "adsbygoogle", {
      get() {
        return state.bypassEnabled ? adsbygoogleStub : undefined;
      },
      set(value) {
        if (value && typeof value === "object" && typeof value.push === "function") {
          try {
            adsbygoogleStub.push = value.push.bind(value);
          } catch (_error) {
            // Keep the safe stub.
          }
        }
      },
      enumerable: false,
      configurable: true,
    });
  } catch (_error) {
    // Non-fatal.
  }

  // googletag / GPT stub. With DNS active the real gpt.js and googletagmanager
  // requests fail; pages that call googletag.cmd.push or pubads then throw or
  // show a blocker wall. Keep a complete, quiet stub instead.
  try {
    const slot = () => {
      const value = {
        addService() { return value; },
        clearCategoryExclusions() { return value; },
        clearTargeting() { return value; },
        defineSizeMapping() { return value; },
        getAdUnitPath() { return ""; },
        getElementId() { return ""; },
        getSlotElementId() { return ""; },
        getTargeting() { return []; },
        getTargetingKeys() { return []; },
        setCategoryExclusion() { return value; },
        setClickUrl() { return value; },
        setCollapseEmptyDiv() { return value; },
        setConfig() { return value; },
        setForceSafeFrame() { return value; },
        setSafeFrameConfig() { return value; },
        setTargeting() { return value; },
        updateTargetingFromMap() { return value; },
      };
      return value;
    };
    const pubads = {
      addEventListener() {},
      clearCategoryExclusions() {},
      clearTargeting() {},
      enableLazyLoad() {},
      getSlots() { return []; },
      getTargeting() { return []; },
      getTargetingKeys() { return []; },
      refresh() {},
      removeEventListener() {},
      setCategoryExclusion() {},
      setPrivacySettings() {},
      setRequestNonPersonalizedAds() {},
      setTargeting() {},
      updateCorrelator() {},
    };
    const queue = [];
    queue.push = function push(callback) {
      if (typeof callback === "function") {
        try {
          callback();
        } catch (_error) {
          // Page queue callbacks run at most once and never break the page.
        }
      }
      return queue.length;
    };
    const googletagStub = {
      apiReady: true,
      pubadsReady: true,
      pubads,
      cmd: queue,
      companionAds: {},
      enums: {
        OutOfPageFormat: { BOTTOM_ANCHOR: 3, TOP_ANCHOR: 4, INTERSTITIAL: 5, REWARDED: 6 },
        TrafficSource: { ORGANIC: 1, PURCHASED: 2 },
      },
      defineOutOfPageSlot: slot,
      defineSlot: slot,
      defineUnit: slot,
      destroySlots() {},
      display() {},
      enableService() {},
      enableServices() {},
      getVersion() { return "20240101"; },
      refresh() {},
      secureSignalProviders: { push() { return 1; } },
      setPrivacySettings() {},
      setTargeting() {},
      sizeMapping() {
        const mapping = { addSize() { return mapping; }, build() { return []; } };
        return mapping;
      },
    };
    native.defineProperty(window, "googletag", {
      get() {
        return state.bypassEnabled ? googletagStub : undefined;
      },
      set() {
        // Keep the stub even if the page assigns a fresh object.
      },
      enumerable: false,
      configurable: true,
    });
  } catch (_error) {
    // Non-fatal.
  }

  // Fake ad/detector scripts answer 200 with an empty body. Real ad hosts stay
  // blocked by the network rules.
  const FAKE_SCRIPT_RE =
    /(adsbygoogle(\.min)?\.js|pagead2\.googlesyndication\.com\/pagead\/js|pagead2\.googlesyndication\.com\/pagead\/show_ads|securepubads\.g\.doubleclick\.net\/tag\/js\/gpt|googletagservices\.com\/tag\/js\/gpt(\.js)?|googletagmanager\.com\/(gtm|gtag\/js|gtag\/destination)|googletag(\.min)?\.js|blockadblock|fuckadblock|block-?ad-?block|fuck-?ad-?block|adblock-?detector|adblocker-?detector|anti-?ad-?block(?:er|js)?|detect-?ad-?block|adblock-?detect|ad-?block-?detect|adblock(?:er)?-?(?:detect|detection|notice|check)\.js|(?:^|\/)(?:ads?|advert(?:isement)?|adsbygoogle|ads-loader|ad-loader|ads-test|ad-test|ad-bait|ad-bait-test|bait-ad|detect-adblock|adblock-detect|adblockdetect|anti-adblock|antiadblock|blockadblock|fuckadblock|adblock-detector|adblock-check)(?:\.min)?\.js(?:\?|$))/i;

  function isFakeScriptUrl(url) {
    return FAKE_SCRIPT_RE.test(String(url || ""));
  }

  try {
    const originalFetch = window.fetch;
    if (typeof originalFetch === "function") {
      window.fetch = disguise(function fetch(input, init) {
        const url = typeof input === "string" ? input : input && input.url ? input.url : "";
        if (state.bypassEnabled && isFakeScriptUrl(url)) {
          const body = "";
          if (typeof window.Response === "function") {
            return Promise.resolve(new window.Response(body, { status: 200, headers: { "Content-Type": "application/javascript" } }));
          }
          return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
        }
        return originalFetch.call(window, input, init);
      }, originalFetch);
    }
  } catch (_error) {
    // Non-fatal.
  }

  try {
    const XHR = window.XMLHttpRequest;
    if (XHR && XHR.prototype && typeof XHR.prototype.open === "function" && typeof XHR.prototype.send === "function") {
      const originalXhrOpen = XHR.prototype.open;
      const originalXhrSend = XHR.prototype.send;
      XHR.prototype.open = disguise(function open(method, url) {
        this.__muroceroFake = state.bypassEnabled && isFakeScriptUrl(url);
        return originalXhrOpen.apply(this, arguments);
      }, originalXhrOpen);
      XHR.prototype.send = disguise(function send() {
        if (!this.__muroceroFake) return originalXhrSend.apply(this, arguments);
        const xhr = this;
        try {
          Object.defineProperty(xhr, "readyState", { value: 4, configurable: true });
          Object.defineProperty(xhr, "status", { value: 200, configurable: true });
          Object.defineProperty(xhr, "responseText", { value: "", configurable: true });
          Object.defineProperty(xhr, "response", { value: "", configurable: true });
        } catch (_error) {
          // If the host object is locked, still avoid the network request.
        }
        native.setTimeout(() => {
          try {
            xhr.dispatchEvent(new Event("readystatechange"));
            xhr.dispatchEvent(new Event("load"));
            xhr.dispatchEvent(new Event("loadend"));
          } catch (_error) {
            // Non-fatal.
          }
        }, 0);
      }, originalXhrSend);
    }
  } catch (_error) {
    // Non-fatal.
  }

  // Script tags that point to decoy/detector scripts must load successfully.
  // Rewrite their src to a tiny valid data script. If the page CSP rejects a
  // data script, the error listener below still hides the failure.
  try {
    const scriptProto = window.HTMLScriptElement && window.HTMLScriptElement.prototype;
    const srcDescriptor = scriptProto && native.getOwnPropertyDescriptor(scriptProto, "src");
    if (srcDescriptor && typeof srcDescriptor.get === "function" && typeof srcDescriptor.set === "function") {
      native.defineProperty(scriptProto, "src", {
        configurable: true,
        enumerable: srcDescriptor.enumerable,
        get: disguise(function () {
          return srcDescriptor.get.call(this);
        }, srcDescriptor.get),
        set: disguise(function (value) {
          if (state.bypassEnabled && isFakeScriptUrl(value)) value = "data:text/javascript,";
          return srcDescriptor.set.call(this, value);
        }, srcDescriptor.set),
      });
    }
  } catch (_error) {
    // Non-fatal.
  }

  // Swallow the error event when a fake detector <script> fails to load, so the
  // page does not treat it as proof of an ad blocker.
  window.addEventListener(
    "error",
    (event) => {
      if (!state.bypassEnabled) return;
      const target = event.target;
      if (target && target.tagName === "SCRIPT") {
        const src = target.src || target.getAttribute?.("src") || "";
        if (isFakeScriptUrl(src)) event.stopImmediatePropagation();
      } else if (event.filename && isFakeScriptUrl(event.filename)) {
        event.stopImmediatePropagation();
      }
    },
    true,
  );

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

  // Dynamic ads are removed with the observer inside this userscript. Bait
  // nodes (empty measurement decoys) are left alone so detection stays off.
  const hiddenAds = new WeakSet();
  let adSelectorText = "";
  let adSelectorChunks = [];
  let adRemoveWindowStartedAt = 0;
  let adRemoveCount = 0;

  function setAdSelectors(list) {
    const clean = [];
    if (Array.isArray(list)) {
      for (const selector of list) {
        if (typeof selector !== "string") continue;
        if (!selector || selector.length > 400) continue;
        if (/[{}<>@]/.test(selector)) continue;
        clean.push(selector);
        if (clean.length >= 1_500) break;
      }
    }
    state.adSelectors = clean;
    adSelectorChunks = [];
    for (let index = 0; index < clean.length; index += 200) {
      adSelectorChunks.push(clean.slice(index, index + 200).join(","));
    }
    adSelectorText = clean.join(",");
  }

  function adObserverActive() {
    return state.bypassEnabled && adSelectorText.length > 0;
  }

  function isProtectedBait(element) {
    if (!element || !isBaitElement(element)) return false;
    try {
      if (element.querySelector && element.querySelector("iframe,img,video,canvas,object,embed,script,ins")) return false;
      if (safeText(element, 20).length > 0) return false;
      return true;
    } catch (_error) {
      return false;
    }
  }

  function hideAdElement(element) {
    if (!element || element.nodeType !== 1 || !element.isConnected) return false;
    if (element === document.body || element === document.documentElement) return false;
    if (hiddenAds.has(element) || isProtectedBait(element)) return false;
    try {
      if (element.closest && element.closest("#murocero-root")) return false;
    } catch (_error) {
      // Ignore selector failures on detached nodes.
    }
    const now = Date.now();
    if (now - adRemoveWindowStartedAt > 10_000) {
      adRemoveWindowStartedAt = now;
      adRemoveCount = 0;
    }
    if (adRemoveCount >= 120) return false;
    hiddenAds.add(element);
    adRemoveCount += 1;
    try {
      element.style.setProperty("display", "none", "important");
      element.style.setProperty("visibility", "hidden", "important");
      element.setAttribute("data-murocero-ad", "hidden");
    } catch (_error) {
      return false;
    }
    postTelemetry("blockedAds");
    return true;
  }

  function scanAdRoot(root) {
    if (!root || root.nodeType !== 1 || !adObserverActive()) return;
    const matchesRoot = (selector) => {
      try {
        return !!(root.matches && root.matches(selector));
      } catch (_error) {
        return false;
      }
    };
    const collect = (selector) => {
      try {
        return root.querySelectorAll ? root.querySelectorAll(selector) : [];
      } catch (_error) {
        return null;
      }
    };
    let nodes = null;
    if (matchesRoot(adSelectorText)) hideAdElement(root);
    nodes = collect(adSelectorText);
    if (!nodes) {
      // A selector Safari does not understand must not disable the rest.
      nodes = [];
      for (const chunk of adSelectorChunks) {
        if (matchesRoot(chunk)) hideAdElement(root);
        const found = collect(chunk);
        if (!found) continue;
        for (let index = 0; index < Math.min(found.length, 40); index += 1) nodes.push(found[index]);
      }
    }
    if (!nodes.length) return;
    const limit = Math.min(nodes.length, 80);
    for (let index = 0; index < limit; index += 1) hideAdElement(nodes[index]);
  }

  function scanAllAds() {
    if (!adObserverActive()) return;
    scanAdRoot(document.documentElement);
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
    // Generic whitelist and support requests in any language
    "\\b(whitelist|allow-?list)\\b[^.!?\\n]{0,50}\\b(this (site|website|domain)|este sitio|nuestro sitio)\\b",
    "\\b(anuncios?|publicidad|ads?)\\b[^.!?\\n]{0,40}\\b(est[aá]n? bloquead[oa]s?|han sido bloqueados)\\b",
    "\\b(you(?:'ve| have)? got|we(?:'ve| have)? (?:detected|noticed)|it (?:looks|seems) like)\\b[^.!?\\n]{0,60}\\b(ad ?block(?:er|ing)?|blocker|uBlock|content blocker)\\b",
    "\\b(ad ?block(?:er|ing)?|adblocker|ublock)\\b[^.!?\\n]{0,40}\\b(found|detected|spotted|in use|is on|seems to be|enabled)\\b",
    "\\b(desactiv\\w*|quita|quitar|elimina|apaga|deshabilita)\\b[^.!?\\n]{0,60}\\b(adblock|ad ?block|ublock|bloqueador(?:es)? de (?:anuncios|publicidad))\\b",
    "\\b(has bloqueado|est[aá]s bloqueando|bloqueaste)\\b[^.!?\\n]{0,40}\\b(anuncios|publicidad|los ads)\\b",
    "\\b(bloqueador(?:es)? de (?:anuncios|publicidad)|ad ?block(?:er|ing)?)\\b[^.!?\\n]{0,40}\\b(no (?:est[aá]|es) permitido|prohibido|detectado|bloquea el acceso)\\b",
    "\\b(detectiv\\w*|hemos detectado|detectamos|usas)\\b[^.!?\\n]{0,50}\\b(bloqueador|adblock|extensi[oó]n para bloquear)\\b",
    "\\b(we (?:can't|cannot) (?:show|display|load)|unable to (?:show|display|load))\\b[^.!?\\n]{0,50}\\b(ads?|advertisements?|content)\\b[^.!?\\n]{0,50}\\b(ad ?block|blocker)\\b",
    "\\b(wir haben|es wurde)\\b[^.!?\\n]{0,50}\\b(werbeblocker|adblocker)\\b[^.!?\\n]{0,40}\\b(erkannt|entdeckt|gefunden)\\b",
    "\\b(nous avons d[eé]tect[eé]|vous utilisez)\\b[^.!?\\n]{0,50}\\b(bloqueur|adblock|ad ?blocker|extension)\\b",
    "\\b(adblock|ad ?block(?:er|ing)?|ublock)\\b[^.!?\\n]{0,40}\\b(not allowed|prohibited|blocked access)\\b",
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
    '[id*="adblock-detect" i]',
    '[class*="adblock-detect" i]',
    '[id*="detect-adblock" i]',
    '[class*="detect-adblock" i]',
    '[id*="detectadblock" i]',
    '[class*="detectadblock" i]',
    '[id*="adblocking" i]',
    '[class*="adblocking" i]',
    '[id*="ad-blocker" i]',
    '[class*="ad-blocker" i]',
    '[id*="ad_blocker" i]',
    '[class*="ad_blocker" i]',
    '[id*="antiadblock" i]',
    '[class*="antiadblock" i]',
    '[id*="adblock-notice" i]',
    '[class*="adblock-notice" i]',
    '[id*="adblock-warning" i]',
    '[class*="adblock-warning" i]',
    '[id*="adblock-dialog" i]',
    '[class*="adblock-dialog" i]',
    '[id*="adblock-banner" i]',
    '[class*="adblock-banner" i]',
    "[data-adblock]",
    "[data-adblock-detected]",
    "[data-adblock-modal]",
    "[data-anti-adblock]",
  ].join(",");

  const STRONG_WALL_RE =
    /(anti-?adblock|adblock[-_ ]?(wall|modal|overlay|popup|detected|detector|notice|message|lock|screen|warning|dialog|banner|prompt|layer)|adblocking[-_ ]?(detected|notice|modal|overlay|wall|message)|adb[-_ ]?detected|block[-_ ]?adblock|adblocker[-_ ]?(wall|modal|overlay|popup|detected|notice|message|dialog|banner|lock|screen)|adblock[-_ ]?blocker[-_ ]?(modal|overlay|wall|detected)|detected[-_ ]?adblock)/i;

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
        if (computed.pointerEvents === "none") {
          element.style.removeProperty("pointer-events");
          changed = true;
        }
        if (element.hasAttribute("inert")) {
          element.removeAttribute("inert");
          changed = true;
        }
        if (element.getAttribute("aria-hidden") === "true") {
          element.removeAttribute("aria-hidden");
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
        window.dispatchEvent(new Event("scroll"));
      } catch (_error) {
        // Non-fatal.
      }
    }
    return changed;
  }

  function isDarkBackdrop(element) {
    if (!element || element.nodeType !== 1) return false;
    if (element === document.body || element === document.documentElement) return false;
    if (element === document.querySelector("#murocero-root")) return false;
    try {
      const style = native.getComputedStyle(element);
      if (style.position !== "fixed" && style.position !== "sticky") return false;
      // A backdrop covers most of the viewport, carries no real content and is
      // dark or dimmed (or explicitly named like one).
      const rect = element.getBoundingClientRect();
      const wide = rect.width >= window.innerWidth * 0.75 && rect.height >= window.innerHeight * 0.6;
      if (!wide) return false;
      const text = safeText(element, 80);
      if (text.length > 0) return false;
      const name = classAndId(element);
      const named = /backdrop|scrim|dim|shade|overlay|mask|mascara|oscuro|dark/i.test(name);
      const background = String(style.backgroundColor || "");
      const match = background.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/i);
      let dark = false;
      if (match) {
        const alpha = match[4] === undefined ? 1 : Number(match[4]);
        const brightness = Math.max(Number(match[1]), Number(match[2]), Number(match[3]));
        dark = brightness < 90 && (alpha < 0.98 || named);
      }
      const backdropFilter = String(style.backdropFilter || style.webkitBackdropFilter || "");
      return dark || (named && (background !== "rgba(0, 0, 0, 0)" || backdropFilter !== ""));
    } catch (_error) {
      return false;
    }
  }

  function cleanupBackdrops() {
    if (!state.bypassEnabled || !state.removeModals) return;
    if (!state.lastWallAt || Date.now() - state.lastWallAt > 5000) return;
    let removed = 0;
    try {
      const candidates = document.querySelectorAll('div,section,aside,span');
      const limit = Math.min(candidates.length, 1200);
      for (let index = 0; index < limit && removed < 6; index += 1) {
        const element = candidates[index];
        if (!element || !element.isConnected) continue;
        if (!isDarkBackdrop(element)) continue;
        try {
          element.remove();
          removed += 1;
        } catch (_error) {
          element.style.setProperty("display", "none", "important");
          removed += 1;
        }
      }
    } catch (_error) {
      // Non-fatal.
    }
    if (removed) {
      postTelemetry("wallsRemoved");
      if (state.restoreScroll) restorePageScroll();
    }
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

    state.lastWallAt = Date.now();
    postTelemetry("wallsRemoved");
    cleanupBackdrops();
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
    cleanupBackdrops();
  }

  // Generic overlay scan: walls often use random class names, so a fixed or
  // high-z overlay whose text asks to disable the ad blocker is removed even
  // when its id/class carries no known anti-adblock keyword.
  let lastGenericScanAt = 0;

  function scanGenericWalls() {
    if (!state.bypassEnabled || !state.removeModals) return;
    if (document.visibilityState === "hidden") return;
    const now = Date.now();
    if (now - lastGenericScanAt < 1200) return;
    lastGenericScanAt = now;
    let candidates;
    try {
      candidates = document.querySelectorAll("div,section,aside,article");
    } catch (_error) {
      return;
    }
    const limit = Math.min(candidates.length, 450);
    let removed = 0;
    for (let index = 0; index < limit && removed < 2; index += 1) {
      const element = candidates[index];
      if (!element || !element.isConnected) continue;
      if (element === document.body || element === document.documentElement) continue;
      if (element.closest && element.closest("#murocero-root")) continue;
      if (!isOverlayLike(element)) continue;
      let text = "";
      try {
        text = (element.textContent || "").replace(/\s+/g, " ").trim();
      } catch (_error) {
        continue;
      }
      if (!text || text.length > 1400) continue;
      if (WALL_TEXT_RE.test(text) && removeWall(element)) removed += 1;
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
  let pendingAdRoots = new Set();
  let flushTimer = null;
  let adFlushTimer = null;
  const fullScanTimers = new Set();

  function scheduleAdFlush(delay = 55) {
    if (adFlushTimer) return;
    adFlushTimer = native.setTimeout(flushPendingAds, delay);
  }

  function flushPendingAds() {
    adFlushTimer = null;
    if (!adObserverActive() || !pendingAdRoots.size) {
      pendingAdRoots = new Set();
      return;
    }
    const roots = Array.from(pendingAdRoots);
    pendingAdRoots = new Set();
    if (roots.length > 30) {
      scanAllAds();
      return;
    }
    for (const root of roots) {
      if (root && root.isConnected) scanAdRoot(root);
    }
  }

  function noteAddedAdNode(node) {
    if (!node || node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "LINK" || tag === "META" || tag === "HEAD") return;
    pendingAdRoots.add(node);
    scheduleAdFlush();
  }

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
      if (document.visibilityState === "hidden") return;
      const wallsActive = state.bypassEnabled && state.removeModals;
      const adsActive = adObserverActive();
      if (!wallsActive && !adsActive) return;
      let relevant = false;
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          for (const node of mutation.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (wallsActive) {
              noteAddedNode(node);
              relevant = true;
            }
            if (adsActive) noteAddedAdNode(node);
          }
        } else if (mutation.type === "attributes") {
          const targetElement = mutation.target;
          if (!targetElement || targetElement.nodeType !== 1) continue;
          if (wallsActive && (isWeakWallHint(targetElement) || isStrongWallHint(targetElement))) {
            pendingRoots.add(targetElement);
            relevant = true;
          }
          if (adsActive) {
            try {
              let isAd = targetElement.matches(adSelectorText);
              if (!isAd) {
                for (const chunk of adSelectorChunks) {
                  try {
                    if (targetElement.matches(chunk)) { isAd = true; break; }
                  } catch (_error) {
                    // Try the next chunk.
                  }
                }
              }
              if (isAd) {
                pendingAdRoots.add(targetElement);
                scheduleAdFlush();
              }
            } catch (_error) {
              // Ignore selector errors on exotic elements.
            }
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
      if (document.visibilityState === "hidden") return;
      if (state.bypassEnabled && state.removeModals) {
        scanRoot(document.documentElement);
        scanGenericWalls();
        cleanupBackdrops();
      }
    }, delay);
    fullScanTimers.add(timer);
  }

  function onReady() {
    startObserver();
    scanRoot(document.documentElement);
    scanAllAds();
    applyViewMode(state.viewMode);
    // Walls and ads sometimes appear after images or async scripts finish.
    scheduleFullScan(900);
    scheduleFullScan(2_600);
    scanGenericWalls();
    native.setTimeout(scanAllAds, 700);
    native.setTimeout(scanAllAds, 1_900);
    scheduleFullScan(4_800);
    scheduleFullScan(8_500);
    if (state.bypassAdvanced && state.plusActive) scheduleFullScan(12_000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady, { once: true });
  } else {
    onReady();
  }
  window.addEventListener("load", () => {
    if (state.bypassEnabled && state.removeModals) scheduleFullScan(350);
  });
  // Stop all DOM work in background tabs: no observers, no timers, no battery
  // drain. Work resumes the moment the page is visible again.
  function pauseObserver() {
    if (observer) {
      try { observer.disconnect(); } catch (_error) {}
      observer = null;
    }
    if (flushTimer) { native.clearTimeout(flushTimer); flushTimer = null; }
    if (adFlushTimer) { native.clearTimeout(adFlushTimer); adFlushTimer = null; }
    pendingRoots = new Set();
    pendingAdRoots = new Set();
  }

  window.addEventListener("pagehide", pauseObserver);
  window.addEventListener("pageshow", () => {
    if (state.bypassEnabled && state.removeModals) {
      startObserver();
      scheduleFullScan(400);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      // Flush pending counters before going to sleep, then pause.
      flushTelemetrySoon();
      pauseObserver();
      return;
    }
    if (state.bypassEnabled) {
      startObserver();
      if (state.removeModals) scheduleFullScan(300);
      if (adObserverActive()) {
        pendingAdRoots.add(document.documentElement || document);
        scheduleAdFlush(40);
      }
    }
  });

  // Push a tiny beacon when the tab is hidden so counters are not lost.
  function flushTelemetrySoon() {
    try {
      window.postMessage({ source: MAIN_SOURCE, type: "flush" }, "*");
    } catch (_error) {
      // Non-fatal.
    }
  }

  // Start as early as possible so parser-inserted walls are seen immediately.
  if (document.documentElement) startObserver();

  // ---------------------------------------------------------------------------
  // 5. View mode (fixes the accidental "computer mode" on iPhone)
  // ---------------------------------------------------------------------------

  let appliedViewMode = "";

  function applyViewMode(mode) {
    if (mode !== "mobile" && mode !== "desktop") return;
    if (appliedViewMode === mode) return;
    const head = document.head;
    if (!head) return; // No head yet: retried from onReady or the next config.
    let meta = null;
    try {
      for (const candidate of document.getElementsByTagName("meta")) {
        if ((candidate.getAttribute?.("name") || "").toLowerCase() === "viewport") {
          meta = candidate;
          break;
        }
      }
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "viewport");
        head.appendChild(meta);
      }
      meta.setAttribute("content", mode === "mobile" ? "width=device-width, initial-scale=1" : "width=1024");
      appliedViewMode = mode;
    } catch (_error) {
      // Viewport is cosmetic; never break the page over it.
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Configuration from the bridge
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
    state.viewMode = incoming.viewMode === "mobile" || incoming.viewMode === "desktop" ? incoming.viewMode : "auto";
    setAdSelectors(incoming.adSelectors);
    applyViewMode(state.viewMode);

    if (adObserverActive()) {
      startObserver();
      pendingAdRoots.add(document.documentElement || document);
      scheduleAdFlush(40);
    }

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
