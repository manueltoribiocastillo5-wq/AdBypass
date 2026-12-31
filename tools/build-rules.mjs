#!/usr/bin/env node
/**
 * MuroCero rules builder
 *
 * Converts uBlock Origin / AdGuard / Adblock Plus filter syntax into Safari
 * declarativeNetRequest JSON rulesets and cosmetic filter data.
 *
 * - Network rules are split into files of at most MAX_RULES_PER_FILE (50,000).
 * - Cosmetic filters (##, #@#) are compiled into generic / domain-specific CSS.
 * - The manifest's declarative_net_request.rule_resources is refreshed.
 *
 * Usage: node tools/build-rules.mjs
 */

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Safari can reject rulesets that sit right at its documented 50k ceiling.
// Smaller chunks keep every list valid and make Safari apply all of them.
export const MAX_RULES_PER_FILE = 25_000;
export const MAX_URL_FILTER_LENGTH = 2_000;
export const MAX_REGEX_FILTER_LENGTH = 2_000;

// Cosmetic lists from public filter lists can contain tens of thousands of
// selectors. Injecting them all into every page is expensive, so the builder
// keeps a high-value subset in source order. Network blocking is not capped.
export const MAX_GENERIC_COSMETIC = 20_000;
export const MAX_SPECIFIC_COSMETIC = 40_000;
export const VERSION = "2.0.4";

/**
 * Six independent Safari extensions, each with its own filter list, rulesets
 * and chunks. "plus" is not a separate extension: it adds extra rules to the
 * Custom extension when the user has Plus.
 */
export const EXTENSION_CATEGORIES = [
  { id: "general", label: "General", bundle: "MuroCeroGeneral", setting: "blockAds" },
  { id: "other", label: "Otros", bundle: "MuroCeroOther", setting: "blockAnnoyances" },
  { id: "custom", label: "Personalizado", bundle: "MuroCeroCustom", setting: "blockCustom" },
  { id: "privacy", label: "Privacidad", bundle: "MuroCeroPrivacy", setting: "blockTrackers" },
  { id: "social", label: "Redes sociales", bundle: "MuroCeroSocial", setting: "blockSocial" },
  { id: "security", label: "Seguridad", bundle: "MuroCeroSecurity", setting: "blockSecurity" },
];

/** Free categories are always complete. "plus" only adds extra protection. */
export const CATEGORIES = [
  { id: "general", source: "ads.txt", label: "General", free: true, extension: true, bundle: "MuroCeroGeneral" },
  { id: "other", source: "annoyances.txt", label: "Otros", free: true, extension: true, bundle: "MuroCeroOther" },
  { id: "custom", source: "custom.txt", label: "Personalizado", free: true, extension: true, bundle: "MuroCeroCustom" },
  { id: "privacy", source: "trackers.txt", label: "Privacidad", free: true, extension: true, bundle: "MuroCeroPrivacy" },
  { id: "social", source: "social.txt", label: "Redes sociales", free: true, extension: true, bundle: "MuroCeroSocial" },
  { id: "security", source: "malicious.txt", label: "Seguridad", free: true, extension: true, bundle: "MuroCeroSecurity" },
  { id: "plus", source: "plus.txt", label: "MuroCero Plus", free: false, extension: false },
];

const WEB_RESOURCE_TYPES = [
  "main_frame",
  "sub_frame",
  "stylesheet",
  "script",
  "image",
  "font",
  "xmlhttprequest",
  "ping",
  "media",
  "websocket",
  "other",
];

const SUBRESOURCE_TYPES = WEB_RESOURCE_TYPES.filter((type) => type !== "main_frame");

const TYPE_ALIASES = {
  document: "main_frame",
  doc: "main_frame",
  subdocument: "sub_frame",
  frame: "sub_frame",
  script: "script",
  image: "image",
  stylesheet: "stylesheet",
  css: "stylesheet",
  xmlhttprequest: "xmlhttprequest",
  xhr: "xmlhttprequest",
  font: "font",
  media: "media",
  websocket: "websocket",
  ping: "ping",
  other: "other",
  object: "object",
  all: "all",
};

const BOOLEAN_OPTIONS = new Set([
  "third-party",
  "first-party",
  "important",
  "match-case",
  "strict3p",
]);

const KNOWN_BUT_SKIPPED_OPTIONS = new Set([
  "popup",
  "popunder",
  "csp",
  "rewrite",
  "redirect",
  "redirect-rule",
  "removeparam",
  "queryprune",
  "replace",
  "urlskip",
  "method",
  "header",
  "permissions",
  "stealth",
  "generichide",
  "elemhide",
  "ghide",
  "ehide",
  "specifichide",
  "shide",
  "badfilter",
  "empty",
  "mp4",
  "inline-script",
  "inline-font",
  "jsonprune",
  "xmlprune",
  "hls",
  "referrerpolicy",
  "ipaddress",
  "to",
  "denyallow",
  "cookie",
  "extension",
  "webrtc",
  "sitekey",
  "donottrack",
  "csp-report",
]);

const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)*[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/i;
const PROCEDURAL_MARKERS = [
  ":has-text(",
  ":contains(",
  ":xpath(",
  ":upward(",
  ":remove(",
  ":style(",
  ":matches-css",
  ":nth-ancestor(",
  ":watch-attr(",
  ":others(",
  ":if(",
  ":if-not(",
  ":min-text-length(",
];

/** Normalise and validate a domain for DNR initiatorDomains. */
export function normaliseDomain(raw) {
  let domain = String(raw || "").trim().toLowerCase();
  if (!domain) return null;
  if (domain.startsWith("*.")) domain = domain.slice(2);
  if (domain.startsWith(".")) domain = domain.slice(1);
  if (domain.endsWith(".")) domain = domain.slice(0, -1);
  if (!DOMAIN_RE.test(domain)) return null;
  return domain;
}

/** Validate a DNR rule against the strict checks WebKit performs. */
export function validateRule(rule) {
  if (!rule || typeof rule !== "object") return "rule is not an object";
  if (!Number.isInteger(rule.id) || rule.id < 1) return "id must be a positive integer";
  if (!Number.isInteger(rule.priority) || rule.priority < 1) return "priority must be a positive integer";
  const { action, condition } = rule;
  if (!action || !["block", "allow", "allowAllRequests"].includes(action.type)) return "unsupported action";
  if (!condition || typeof condition !== "object") return "missing condition";
  const allowedConditionKeys = new Set([
    "urlFilter",
    "regexFilter",
    "isUrlFilterCaseSensitive",
    "domainType",
    "resourceTypes",
    "initiatorDomains",
    "excludedInitiatorDomains",
  ]);
  for (const key of Object.keys(condition)) {
    if (!allowedConditionKeys.has(key)) return `unsupported condition key ${key}`;
  }
  if (!condition.urlFilter && !condition.regexFilter) return "missing urlFilter or regexFilter";
  if (condition.urlFilter && condition.regexFilter) return "urlFilter and regexFilter are mutually exclusive";
  if (condition.urlFilter !== undefined) {
    if (typeof condition.urlFilter !== "string" || !condition.urlFilter.length) return "invalid urlFilter";
    if (condition.urlFilter.length > MAX_URL_FILTER_LENGTH) return "urlFilter too long";
    // eslint-disable-next-line no-control-regex
    if (/[^\x20-\x7e]/.test(condition.urlFilter)) return "urlFilter must be printable ASCII";
  }
  if (condition.regexFilter !== undefined) {
    if (typeof condition.regexFilter !== "string" || !condition.regexFilter.length) return "invalid regexFilter";
    if (condition.regexFilter.length > MAX_REGEX_FILTER_LENGTH) return "regexFilter too long";
    // eslint-disable-next-line no-control-regex
    if (/[^\x20-\x7e]/.test(condition.regexFilter)) return "regexFilter must be printable ASCII";
    if (/\(\?[=!<]|\\[1-9]|\\k</.test(condition.regexFilter)) return "unsupported regex construct";
  }
  if (condition.domainType !== undefined && !["firstParty", "thirdParty"].includes(condition.domainType)) {
    return "invalid domainType";
  }
  if (condition.resourceTypes !== undefined) {
    const types = condition.resourceTypes;
    if (!Array.isArray(types) || !types.length) return "resourceTypes must be non-empty";
    if (types.some((type) => !WEB_RESOURCE_TYPES.includes(type))) return "invalid resource type";
    if (action.type === "allowAllRequests" && types.some((type) => type !== "main_frame" && type !== "sub_frame")) {
      return "allowAllRequests only supports main_frame/sub_frame";
    }
  }
  if (action.type === "allowAllRequests" && condition.resourceTypes === undefined) {
    return "allowAllRequests requires resourceTypes";
  }
  for (const key of ["initiatorDomains", "excludedInitiatorDomains"]) {
    const domains = condition[key];
    if (domains === undefined) continue;
    if (!Array.isArray(domains) || !domains.length) return `${key} must be non-empty`;
    if (domains.some((domain) => typeof domain !== "string" || !DOMAIN_RE.test(domain))) {
      return `${key} contains an invalid domain`;
    }
  }
  if (condition.initiatorDomains && condition.excludedInitiatorDomains) {
    const excluded = new Set(condition.excludedInitiatorDomains);
    const overlap = condition.initiatorDomains.filter((domain) => excluded.has(domain));
    if (overlap.length) return "initiator/excluded domains overlap";
  }
  return null;
}

/** Parse a cosmetic filter line. Returns null when unsupported. */
export function parseCosmeticLine(rawLine, category) {
  const line = String(rawLine || "").trim();
  if (!line) return null;

  let match = line.match(/^(.*?)#@#(.*)$/);
  if (match) {
    const domains = parseDomainList(match[1]);
    const selector = cleanCosmeticSelector(match[2]);
    if (!selector) return { skipped: "cosmetic-procedural" };
    if (domains.invalid) return { skipped: "cosmetic-invalid-domain" };
    if (domains.include.length) {
      return { kind: "specific-exception", domains: domains.include, selector, category };
    }
    return { kind: "generic-exception", domains: domains.exclude, selector, category };
  }

  match = line.match(/^(.*?)##(.*)$/);
  if (match) {
    const selector = cleanCosmeticSelector(match[2]);
    if (!selector) return { skipped: "cosmetic-procedural" };
    const domains = parseDomainList(match[1]);
    if (domains.invalid) return { skipped: "cosmetic-invalid-domain" };
    if (domains.exclude.length) return { skipped: "cosmetic-domain-exclusion" };
    if (domains.include.length) {
      return { kind: "specific", domains: domains.include, selector, category };
    }
    return { kind: "generic", selector, category };
  }

  // Extended cosmetic syntax (#?#, #$#, #$?#, #@$#) is intentionally skipped.
  if (/#[?$@]+#/.test(line) || /#\$#/.test(line)) return { skipped: "cosmetic-extended" };
  return null;
}

function cleanCosmeticSelector(raw) {
  const selector = String(raw || "").trim();
  if (!selector) return null;
  if (selector.startsWith("+js(") || selector.startsWith("^")) return null;
  if (PROCEDURAL_MARKERS.some((marker) => selector.includes(marker))) return null;
  // Keep selectors single-line and reasonably short for stylesheet performance.
  if (selector.length > 500 || /[\r\n]/.test(selector)) return null;
  // Never let a cosmetic rule hide a whole document or inject raw CSS.
  if (/[{}<>@]/.test(selector)) return null;
  if (/^\s*(?:html|body|\*|:root)(?=$|[\s.#:[,>+~])/i.test(selector)) return null;
  // One bad selector makes Safari drop the whole selector list; keep the
  // style syntax simple and balanced.
  if ((selector.match(/\[/g) || []).length !== (selector.match(/\]/g) || []).length) return null;
  if ((selector.match(/\(/g) || []).length !== (selector.match(/\)/g) || []).length) return null;
  if ((selector.match(/"/g) || []).length % 2 !== 0) return null;
  return selector;
}

/** Rank generic selectors so high-value ad slots survive the list cap. */
function genericSelectorScore(selector) {
  let score = 0;
  if (/adsbygoogle|googlesyndication|doubleclick|google_ads_iframe|div-gpt-ad|gpt-ad/i.test(selector)) score += 120;
  if (/taboola|outbrain|zergnet|mgid|revcontent|trc_related|sponsored/i.test(selector)) score += 80;
  if (/adblock|antiadblock|anti-adblock|ad-blocker|ad_blocker|adb-detected|adblocker/i.test(selector)) score += 110;
  if (/\.(?:ad|ads|advert|advertisement|ad-banner|ad-container|ad-wrapper|ad-slot|ad-unit|promo|adsbox)(?=$|[\s.#:[,>+~])/i.test(selector)) score += 75;
  if (/^#(?:ad|ads|advert|advertisement)(?:[-_]|$)/i.test(selector)) score += 60;
  if (/\[(?:id|class)[*^$~|]?=.*(?:ad|sponsor|banner)/i.test(selector)) score += 45;
  if (/:has\(/.test(selector)) score -= 10;
  if (selector.length > 180) score -= 15;
  return score;
}

function parseDomainList(raw) {
  const include = [];
  const exclude = [];
  let invalid = false;
  // Cosmetic domain lists use commas; $domain= options use pipes (and some
  // lists also accept commas). Supporting both keeps multi-domain options.
  const parts = String(raw || "")
    .split(/[,|]/)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const negated = part.startsWith("~");
    const domain = normaliseDomain(negated ? part.slice(1) : part);
    if (!domain) {
      invalid = true;
      continue;
    }
    (negated ? exclude : include).push(domain);
  }
  return { include: [...new Set(include)], exclude: [...new Set(exclude)], invalid };
}

/** Parse the options part of a network filter. */
export function parseOptions(optionString) {
  const result = {
    skip: null,
    thirdParty: false,
    firstParty: false,
    important: false,
    matchCase: false,
    document: false,
    includeTypes: new Set(),
    excludeTypes: new Set(),
    includeDomains: [],
    excludeDomains: [],
  };
  if (!optionString) return result;

  for (const rawOption of optionString.split(",")) {
    const option = rawOption.trim();
    if (!option) continue;
    const negated = option.startsWith("~");
    const name = (negated ? option.slice(1) : option).toLowerCase();
    const eq = name.indexOf("=");

    if (eq > 0) {
      const key = name.slice(0, eq);
      const value = name.slice(eq + 1);
      if (key === "domain") {
        const parsed = parseDomainList(value);
        if (parsed.invalid || !parsed.include.length && !parsed.exclude.length) {
          result.skip = "invalid-domain-option";
          return result;
        }
        result.includeDomains.push(...parsed.include);
        result.excludeDomains.push(...parsed.exclude);
      } else {
        // Any option with a value (csp=, removeparam=, redirect=, ...) is not
        // translatable to a plain Safari block/allow rule.
        result.skip = KNOWN_BUT_SKIPPED_OPTIONS.has(key) ? `unsupported-option:${key}` : `unknown-option:${key}`;
        return result;
      }
      continue;
    }

    if (KNOWN_BUT_SKIPPED_OPTIONS.has(name)) {
      result.skip = `unsupported-option:${name}`;
      return result;
    }

    if (name === "domain") {
      result.skip = "invalid-domain-option";
      return result;
    }

    if (BOOLEAN_OPTIONS.has(name)) {
      if (negated) {
        if (name === "third-party") result.firstParty = true;
        else if (name === "first-party") result.thirdParty = true;
        else result.skip = `unsupported-negated-option:${name}`;
      } else {
        if (name === "third-party" || name === "strict3p") result.thirdParty = true;
        else if (name === "first-party") result.firstParty = true;
        else if (name === "important") result.important = true;
        else if (name === "match-case") result.matchCase = true;
      }
      continue;
    }

    const type = TYPE_ALIASES[name];
    if (!type) {
      // Unknown option: skip the whole rule instead of shipping something that
      // behaves differently from the original filter.
      result.skip = `unknown-option:${name}`;
      return result;
    }

    if (type === "all") {
      if (negated) {
        result.skip = "negated-all";
        return result;
      }
      for (const resourceType of WEB_RESOURCE_TYPES) result.includeTypes.add(resourceType);
      result.document = true;
      continue;
    }

    if (type === "object") {
      // Safari does not expose the "object" resource type. `$~object` is a no-op
      // for the supported web resource types, while `$object` cannot be honoured.
      if (negated) continue;
      result.skip = "unsupported-type:object";
      return result;
    }

    if (type === "main_frame") result.document = !negated || result.document;
    if (negated) result.excludeTypes.add(type);
    else result.includeTypes.add(type);
  }

  if (result.thirdParty && result.firstParty) result.skip = "conflicting-party-options";
  return result;
}

/**
 * Parse one network filter line.
 * Returns { rules: [...] } (0, 1 or 2 rules) or { skipped: reason }.
 */
export function parseNetworkLine(rawLine) {
  const line = String(rawLine || "").trim();
  if (!line) return { skipped: "empty" };

  let exception = false;
  let body = line;
  if (body.startsWith("@@")) {
    exception = true;
    body = body.slice(2);
  }

  let filterText;
  let optionString = "";
  let isRegex = false;

  if (body.startsWith("/")) {
    const regexMatch = body.match(/^\/(.+)\/(\$.*)?$/s);
    if (!regexMatch) return { skipped: "invalid-regex" };
    filterText = regexMatch[1];
    optionString = regexMatch[2] ? regexMatch[2].slice(1) : "";
    isRegex = true;
  } else {
    const dollar = body.indexOf("$");
    if (dollar >= 0) {
      filterText = body.slice(0, dollar);
      optionString = body.slice(dollar + 1);
    } else {
      filterText = body;
    }
  }

  if (!filterText) return { skipped: "empty-filter" };
  // Cosmetic filters that slipped past the line detector must never become
  // network rules (for example wildcard cosmetic domains).
  if (!isRegex && (filterText.includes("##") || filterText.includes("#@#"))) {
    return { skipped: "cosmetic-leak" };
  }

  const options = parseOptions(optionString);
  if (options.skip) return { skipped: options.skip };

  // --- URL matcher -------------------------------------------------------
  const condition = {};
  let priority = exception ? 2 : 1;

  if (options.matchCase) condition.isUrlFilterCaseSensitive = true;

  if (isRegex) {
    if (!/^[\x20-\x7e]+$/.test(filterText)) return { skipped: "non-ascii-filter" };
    if (filterText.length > MAX_REGEX_FILTER_LENGTH) return { skipped: "regex-too-long" };
    if (/\(\?[=!<]|\\[1-9]|\\k</.test(filterText)) return { skipped: "unsupported-regex" };
    condition.regexFilter = filterText;
  } else {
    if (!/^[\x20-\x7e]+$/.test(filterText)) return { skipped: "non-ascii-filter" };
    if (/\s/.test(filterText)) return { skipped: "whitespace-in-filter" };

    let urlFilter = filterText;
    const hasDomainAnchor = urlFilter.startsWith("||");
    if (hasDomainAnchor) urlFilter = urlFilter.slice(2);
    else if (urlFilter.startsWith("|")) urlFilter = urlFilter.slice(1);

    let hasEndAnchor = false;
    if (urlFilter.endsWith("|")) {
      hasEndAnchor = true;
      urlFilter = urlFilter.slice(0, -1);
    }

    // Any remaining "|" is not valid DNR urlFilter syntax.
    if (urlFilter.includes("|")) return { skipped: "internal-pipe" };
    if (!urlFilter.length) return { skipped: "empty-url-filter" };
    if (urlFilter.length + (hasDomainAnchor ? 2 : 0) + (hasEndAnchor ? 1 : 0) > MAX_URL_FILTER_LENGTH) {
      return { skipped: "url-filter-too-long" };
    }

    condition.urlFilter = `${hasDomainAnchor ? "||" : ""}${urlFilter}${hasEndAnchor ? "|" : ""}`;
  }

  // --- Party / domain conditions ----------------------------------------
  if (options.thirdParty && !options.firstParty) condition.domainType = "thirdParty";
  if (options.firstParty && !options.thirdParty) condition.domainType = "firstParty";

  const includeDomains = [...new Set(options.includeDomains)];
  const excludeDomains = [...new Set(options.excludeDomains)];
  if (includeDomains.length) condition.initiatorDomains = includeDomains;
  if (excludeDomains.length) condition.excludedInitiatorDomains = excludeDomains;

  // --- Resource types ----------------------------------------------------
  if (exception && options.document) {
    // `$document` exceptions are page-level allow rules in uBO/ABP.
    const types = options.includeTypes.size ? new Set(options.includeTypes) : new Set(["main_frame"]);
    if (types.size !== 1 || !types.has("main_frame")) {
      return { skipped: "unsupported-document-exception" };
    }
    condition.resourceTypes = ["main_frame"];
    return {
      rules: [
        {
          priority: options.important ? 5 : 2,
          action: { type: "allowAllRequests" },
          condition: orderCondition(condition),
        },
      ],
    };
  }

  const include = new Set(options.includeTypes);
  const exclude = new Set(options.excludeTypes);
  if (include.size) {
    for (const type of exclude) include.delete(type);
    if (!include.size) return { skipped: "no-resource-types" };
    if (include.size !== WEB_RESOURCE_TYPES.length || !include.has("main_frame")) {
      condition.resourceTypes = WEB_RESOURCE_TYPES.filter((type) => include.has(type));
    }
  } else if (exclude.size) {
    // Converting excludedResourceTypes to an explicit inclusive list keeps the
    // default "don't block main_frame unless $document" behaviour intact.
    const effective = SUBRESOURCE_TYPES.filter((type) => !exclude.has(type));
    if (!effective.length) return { skipped: "no-resource-types" };
    condition.resourceTypes = effective;
  } else if (options.document) {
    condition.resourceTypes = ["main_frame"];
  }

  if (exception) {
    priority = options.important ? 4 : 2;
  } else if (options.important) {
    priority = 3;
  }

  return {
    rules: [
      {
        priority,
        action: { type: exception ? "allow" : "block" },
        condition: orderCondition(condition),
      },
    ],
  };
}

function orderCondition(condition) {
  const ordered = {};
  if (condition.urlFilter !== undefined) ordered.urlFilter = condition.urlFilter;
  if (condition.regexFilter !== undefined) ordered.regexFilter = condition.regexFilter;
  if (condition.isUrlFilterCaseSensitive) ordered.isUrlFilterCaseSensitive = true;
  if (condition.domainType !== undefined) ordered.domainType = condition.domainType;
  if (condition.resourceTypes !== undefined) ordered.resourceTypes = condition.resourceTypes;
  if (condition.initiatorDomains !== undefined) ordered.initiatorDomains = condition.initiatorDomains;
  if (condition.excludedInitiatorDomains !== undefined) {
    ordered.excludedInitiatorDomains = condition.excludedInitiatorDomains;
  }
  return ordered;
}

/** Parse a complete filter list into network rules and cosmetic filters. */
export function parseFilterList(text, category = "ads", limits = {}) {
  const maxGeneric = limits.maxGeneric ?? MAX_GENERIC_COSMETIC;
  const maxSpecific = limits.maxSpecific ?? MAX_SPECIFIC_COSMETIC;
  const network = [];
  const rawNetwork = [];
  const seenNetwork = new Set();
  const cosmetic = createCosmeticBucket();
  const skipped = Object.create(null);
  let lines = 0;

  const skip = (reason) => {
    skipped[reason] = (skipped[reason] || 0) + 1;
  };

  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("!") || line.startsWith("[") || (line.startsWith("#") && !line.startsWith("##"))) {
      continue;
    }
    lines += 1;

    // Cosmetic filters are checked first because they contain `#` sequences.
    if (isCosmeticLine(line)) {
      const parsed = parseCosmeticLine(line, category);
      if (!parsed) {
        skip("cosmetic-unparsed");
      } else if (parsed.skipped) {
        skip(parsed.skipped);
      } else {
        addCosmetic(cosmetic, parsed);
      }
      continue;
    }

    // AdGuard HTML/scriptlet/extension syntax is not supported.
    if (/\$\$|\$@?\$|#%#/.test(line)) {
      skip("adguard-extended");
      continue;
    }

    const parsed = parseNetworkLine(line);
    if (parsed.skipped) {
      skip(parsed.skipped);
      continue;
    }
    for (const rule of parsed.rules || []) rawNetwork.push(rule);
  }

  // Remove exact duplicates (priority does not make a rule different) and
  // block rules that conflict with an allow rule for the same condition.
  const allowConditions = new Set();
  for (const rule of rawNetwork) {
    if (rule.action.type !== "block") allowConditions.add(JSON.stringify(rule.condition));
  }
  for (const rule of rawNetwork) {
    if (rule.action.type === "block" && allowConditions.has(JSON.stringify(rule.condition))) {
      skip("conflict");
      continue;
    }
    const key = JSON.stringify([rule.action, rule.condition]);
    if (seenNetwork.has(key)) {
      skip("duplicate");
      continue;
    }
    seenNetwork.add(key);
    network.push(rule);
  }

  return { category, lines, network, cosmetic: finaliseCosmetic(cosmetic, maxGeneric, maxSpecific), skipped };
}

function isCosmeticLine(line) {
  // Domain part cannot contain `/` or start with `|`/`@` (network filters).
  // Wildcards such as `www.google.*##...` are valid cosmetic domains; the
  // domain parser will skip them when they cannot be expressed as a domain.
  const at = line.search(/#(?:@?#|\?#|\$?#)/);
  if (at < 0) return false;
  const domainPart = line.slice(0, at);
  if (domainPart.startsWith("|") || domainPart.startsWith("@") || domainPart.includes("/")) return false;
  return true;
}

function createCosmeticBucket() {
  return {
    generic: new Set(),
    specific: new Map(),
    genericExceptions: new Map(),
    specificExceptions: new Map(),
  };
}

function addCosmetic(bucket, parsed) {
  switch (parsed.kind) {
    case "generic":
      bucket.generic.add(parsed.selector);
      break;
    case "specific":
      for (const domain of parsed.domains) addToSetMap(bucket.specific, domain, parsed.selector);
      break;
    case "generic-exception":
      for (const domain of parsed.domains) addToSetMap(bucket.genericExceptions, domain, parsed.selector);
      break;
    case "specific-exception":
      for (const domain of parsed.domains) addToSetMap(bucket.specificExceptions, domain, parsed.selector);
      break;
    default:
      break;
  }
}

function addToSetMap(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

function finaliseCosmetic(bucket, maxGeneric = MAX_GENERIC_COSMETIC, maxSpecific = MAX_SPECIFIC_COSMETIC) {
  // Keep selectors in source order: filter authors put the most useful generic
  // rules near the top of each section. Caps keep per-page style work small.
  const genericAll = [...bucket.generic];
  // Stable sort by usefulness; source order remains the tie breaker.
  const rankedGeneric = genericAll
    .map((selector, index) => ({ selector, index, score: genericSelectorScore(selector) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.selector);
  const generic = rankedGeneric.slice(0, Math.max(0, maxGeneric));
  const genericSet = new Set(generic);

  const specific = {};
  let specificCount = 0;
  for (const [domain, selectors] of bucket.specific) {
    if (specificCount >= maxSpecific) break;
    const exceptions = bucket.specificExceptions.get(domain) || new Set();
    const cleaned = [...selectors].filter((selector) => !exceptions.has(selector));
    const room = maxSpecific - specificCount;
    const kept = cleaned.slice(0, room);
    if (kept.length) {
      specific[domain] = kept;
      specificCount += kept.length;
    }
  }

  // Exceptions only matter for selectors that were kept.
  const genericExceptions = {};
  for (const [domain, selectors] of bucket.genericExceptions) {
    const relevant = [...selectors].filter((selector) => genericSet.has(selector));
    if (relevant.length) genericExceptions[domain] = relevant;
  }

  return {
    generic,
    specific,
    genericExceptions,
    specificExceptions: {},
    counts: {
      generic: generic.length,
      specific: specificCount,
      total: generic.length + specificCount,
      available: {
        generic: genericAll.length,
        specific: [...bucket.specific.values()].reduce((sum, set) => sum + set.size, 0),
      },
    },
  };
}

/** Merge cosmetic buckets from multiple lists of the same category. */
export function mergeCosmeticBuckets(buckets) {
  const merged = {
    generic: new Set(),
    specific: new Map(),
    genericExceptions: new Map(),
    specificExceptions: new Map(),
  };
  for (const bucket of buckets) {
    for (const selector of bucket.generic) merged.generic.add(selector);
    for (const [domain, selectors] of Object.entries(bucket.specific)) {
      for (const selector of selectors) addToSetMap(merged.specific, domain, selector);
    }
    for (const [domain, selectors] of Object.entries(bucket.genericExceptions)) {
      for (const selector of selectors) addToSetMap(merged.genericExceptions, domain, selector);
    }
    for (const [domain, selectors] of Object.entries(bucket.specificExceptions)) {
      for (const selector of selectors) addToSetMap(merged.specificExceptions, domain, selector);
    }
  }
  return finaliseCosmetic(merged);
}

/** Split an array into chunks of at most `size` items. */
export function chunkRules(rules, size = MAX_RULES_PER_FILE) {
  if (!Number.isInteger(size) || size < 1) throw new Error("size must be a positive integer");
  const chunks = [];
  for (let index = 0; index < rules.length; index += size) {
    chunks.push(rules.slice(index, index + size));
  }
  return chunks;
}

/** Convert generic rule templates into numbered ruleset chunks.
 *
 * Safari/WebKit expects declarativeNetRequest rule ids to be unique across the
 * whole extension, not just inside each file. A split list therefore keeps
 * counting ids in the next chunk (50000, 50001, ...).
 */
export function numberRulesetChunks(category, rules, maxPerFile = MAX_RULES_PER_FILE, startId = 1) {
  const chunks = chunkRules(rules, maxPerFile);
  let nextId = startId;
  return chunks.map((chunk, index) => ({
    id: `${category}_${index + 1}`,
    path: `rules/${category}_${index + 1}.json`,
    rules: chunk.map((rule) => ({
      id: nextId++,
      priority: rule.priority,
      action: rule.action,
      condition: rule.condition,
    })),
  }));
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function writeText(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

const EXTENSION_DESCRIPTIONS = {
  general: "MuroCero General: bloquea anuncios y contenido patrocinado con reglas nativas de Safari.",
  other: "MuroCero Otros: quita avisos de cookies, ventanas emergentes y barras flotantes.",
  custom: "MuroCero Personalizado: filtros curados para huecos publicitarios y muros anti-bloqueador.",
  privacy: "MuroCero Privacidad: bloquea rastreadores, analítica y píxeles de seguimiento.",
  social: "MuroCero Redes sociales: oculta botones de compartir y widgets incrustados.",
  security: "MuroCero Seguridad: bloquea dominios maliciosos, estafas y phishing.",
};

function extensionManifest(categoryId, ruleResources) {
  const meta = EXTENSION_CATEGORIES.find((entry) => entry.id === categoryId);
  const name = `MuroCero ${meta.label}`;
  const contentScripts = [];
  // Every extension ships the anti-detect userscript so anti-adblock walls
  // stay hidden whichever category is on. The script guards itself with a
  // shared symbol and runs only once per page. Each extension also has its
  // own bridge for its own cosmetic CSS and counters.
  contentScripts.push({
    matches: ["<all_urls>"],
    js: ["content/anti-detect.js"],
    run_at: "document_start",
    world: "MAIN",
    all_frames: false,
    match_about_blank: false,
  });
  contentScripts.push({
    matches: ["<all_urls>"],
    js: ["content/bridge.js"],
    run_at: "document_start",
    world: "ISOLATED",
    all_frames: false,
    match_about_blank: false,
  });
  return {
    manifest_version: 3,
    name,
    short_name: meta.label,
    description: EXTENSION_DESCRIPTIONS[categoryId],
    version: VERSION,
    default_locale: "es",
    icons: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
      96: "icons/icon-96.png",
      128: "icons/icon-128.png",
      256: "icons/icon-256.png",
      512: "icons/icon-512.png",
    },
    action: {
      default_title: name,
      default_popup: "popup/popup.html",
      default_icon: {
        16: "icons/icon-16.png",
        19: "icons/icon-19.png",
        32: "icons/icon-32.png",
        38: "icons/icon-38.png",
      },
    },
    background: { service_worker: "background.js" },
    permissions: [
      "declarativeNetRequestWithHostAccess",
      "declarativeNetRequestFeedback",
      "storage",
      "nativeMessaging",
    ],
    host_permissions: ["<all_urls>"],
    content_scripts: contentScripts,
    declarative_net_request: { rule_resources: ruleResources },
  };
}

export function build({ root = process.cwd(), quiet = false } = {}) {
  const sourceDir = join(root, "filter-sources");
  const extensionDir = join(root, "MuroCeroExtension");
  const sharedDir = join(extensionDir, "Resources");
  const extensionsDir = join(extensionDir, "Extensions");
  const webUiDir = join(root, "MuroCero", "WebUI");

  mkdirSync(sourceDir, { recursive: true });
  mkdirSync(sharedDir, { recursive: true });
  rmSync(extensionsDir, { recursive: true, force: true });
  mkdirSync(extensionsDir, { recursive: true });

  const index = {
    version: VERSION,
    maxRulesPerFile: MAX_RULES_PER_FILE,
    categories: {},
    totals: { network: 0, cosmetic: 0, free: 0, plus: 0 },
  };
  const cosmeticData = {};
  const catalogCategories = {};
  const reports = [];
  const extensionOutputs = {};
  const allRuleResources = {};

  // Read and parse every source first so allow rules can cancel matching
  // blocks even when they come from another category.
  const parsedCategories = CATEGORIES.map((category) => {
    const sourcePath = join(sourceDir, category.source || `${category.id}.txt`);
    if (!existsSync(sourcePath)) {
      throw new Error(`Missing filter source: ${sourcePath}`);
    }
    return { category, parsed: parseFilterList(readFileSync(sourcePath, "utf8"), category.id) };
  });
  const globalAllowConditions = new Set();
  for (const { parsed } of parsedCategories) {
    for (const rule of parsed.network) {
      if (rule.action.type !== "block") globalAllowConditions.add(JSON.stringify(rule.condition));
    }
  }
  const allKeys = new Set();
  const uniqueByCategory = {};

  for (const { category, parsed } of parsedCategories) {
    // Drop rules that duplicate a rule from an earlier category and blocks
    // that conflict with an exact allow condition. The Plus list stays
    // strictly additive: anything already covered by a free list stays free.
    const uniqueRules = [];
    for (const rule of parsed.network) {
      const conditionKey = JSON.stringify(rule.condition);
      if (rule.action.type === "block" && globalAllowConditions.has(conditionKey)) continue;
      const key = JSON.stringify([rule.action, rule.condition]);
      if (allKeys.has(key)) continue;
      allKeys.add(key);
      uniqueRules.push(rule);
    }
    uniqueByCategory[category.id] = uniqueRules;

    const cosmetic = parsed.cosmetic;
    cosmeticData[category.id] = {
      generic: cosmetic.generic,
      specific: cosmetic.specific,
      specificExceptions: cosmetic.specificExceptions,
      genericExceptions: cosmetic.genericExceptions,
    };

    const networkCount = uniqueRules.length;
    const cosmeticCount = cosmetic.counts.total;
    const totalCount = networkCount + cosmeticCount;
    const duplicatesRemoved = parsed.network.length - networkCount;
    index.categories[category.id] = {
      free: category.free,
      rules: networkCount,
      cosmetic: cosmeticCount,
      total: totalCount,
      chunks: [],
    };
    catalogCategories[category.id] = {
      free: category.free,
      total: totalCount,
      network: networkCount,
      cosmetic: cosmeticCount,
    };
    index.totals.network += networkCount;
    index.totals.cosmetic += cosmeticCount;
    if (category.free) index.totals.free += totalCount;
    else index.totals.plus += totalCount;

    reports.push({
      category: category.id,
      extension: category.bundle || null,
      sourceLines: parsed.lines,
      network: networkCount,
      cosmetic: cosmeticCount,
      duplicatesRemoved,
      chunks: 0,
      skipped: parsed.skipped,
    });
  }

  // Each extension gets its own manifest, generated index, cosmetic data and
  // rules folder. Rule IDs restart at 1 in each extension, as Safari expects.
  for (const meta of EXTENSION_CATEGORIES) {
    const scope = meta.id === "custom" ? ["custom", "plus"] : [meta.id];
    const resDir = join(extensionsDir, meta.id, "Resources");
    const rulesDir = join(resDir, "rules");
    const generatedDir = join(resDir, "generated");
    mkdirSync(rulesDir, { recursive: true });
    mkdirSync(generatedDir, { recursive: true });

    const scopedIndex = {
      version: VERSION,
      extensionCategory: meta.id,
      maxRulesPerFile: MAX_RULES_PER_FILE,
      categories: {},
      totals: { network: 0, cosmetic: 0, free: 0, plus: 0 },
    };
    const scopedCosmetic = {};
    const scopedCatalog = {};
    const ruleResources = [];
    let nextRuleId = 1;

    for (const categoryId of scope) {
      const category = CATEGORIES.find((entry) => entry.id === categoryId);
      const uniqueRules = uniqueByCategory[categoryId] || [];
      const chunks = numberRulesetChunks(categoryId, uniqueRules, MAX_RULES_PER_FILE, nextRuleId);
      nextRuleId += uniqueRules.length;
      const chunkIndex = [];
      for (const chunk of chunks) {
        for (const rule of chunk.rules) {
          const problem = validateRule(rule);
          if (problem) throw new Error(`Invalid rule in ${meta.bundle}/${chunk.path} (#${rule.id}): ${problem}`);
        }
        writeJson(join(resDir, chunk.path), chunk.rules);
        ruleResources.push({
          id: chunk.id,
          enabled: categoryId !== "plus",
          path: chunk.path,
        });
        const entry = {
          id: chunk.id,
          path: chunk.path,
          rules: chunk.rules.length,
          startId: chunk.rules[0]?.id ?? nextRuleId,
          endId: chunk.rules[chunk.rules.length - 1]?.id ?? nextRuleId,
        };
        chunkIndex.push(entry);
        index.categories[categoryId].chunks.push({
          ...entry,
          path: `Extensions/${meta.id}/Resources/${entry.path}`,
          extension: meta.id,
        });
      }
      const networkCount = uniqueRules.length;
      const cosmetic = cosmeticData[categoryId];
      const cosmeticCount = index.categories[categoryId].cosmetic;
      const totalCount = networkCount + cosmeticCount;
      scopedIndex.categories[categoryId] = {
        free: category.free,
        rules: networkCount,
        cosmetic: cosmeticCount,
        total: totalCount,
        chunks: chunkIndex,
      };
      scopedIndex.totals.network += networkCount;
      scopedIndex.totals.cosmetic += cosmeticCount;
      if (category.free) scopedIndex.totals.free += totalCount;
      else scopedIndex.totals.plus += totalCount;
      scopedCosmetic[categoryId] = cosmetic;
      scopedCatalog[categoryId] = catalogCategories[categoryId];
      const report = reports.find((entry) => entry.category === categoryId);
      if (report) report.chunks = chunks.length;
    }

    scopedIndex.totals.freeNetwork = scope.filter((id) => id !== "plus").reduce((sum, id) => sum + scopedIndex.categories[id].rules, 0);
    scopedIndex.totals.plusNetwork = scopedIndex.categories.plus?.rules || 0;

    writeJson(join(resDir, "manifest.json"), extensionManifest(meta.id, ruleResources));
    writeJson(join(generatedDir, "rules-index.json"), scopedIndex);
    writeText(
      join(generatedDir, "rules-index.js"),
      `/* Generated by tools/build-rules.mjs. Do not edit. */\nglobalThis.MUROCERO_RULES_INDEX = ${JSON.stringify(scopedIndex)};\n`,
    );
    writeText(
      join(generatedDir, "cosmetic-data.js"),
      `/* Generated by tools/build-rules.mjs. Do not edit. */\nglobalThis.MuroCeroCosmetic = ${JSON.stringify(scopedCosmetic)};\n`,
    );
    const scopedCatalogData = {
      version: VERSION,
      builtAt: new Date().toISOString().slice(0, 10),
      extensionCategory: meta.id,
      maxRulesPerFile: MAX_RULES_PER_FILE,
      categories: scopedCatalog,
      totals: scopedIndex.totals,
    };
    writeText(
      join(generatedDir, "catalog.js"),
      `/* Generated by tools/build-rules.mjs. Do not edit. */\nglobalThis.MUROCERO_CATALOG = ${JSON.stringify(scopedCatalogData)};\n`,
    );
    extensionOutputs[meta.id] = { manifest: extensionManifest(meta.id, ruleResources), index: scopedIndex, catalog: scopedCatalogData, ruleResources };
    allRuleResources[meta.id] = ruleResources;
  }

  // Keep WebKit's per-file promise visible in the generated index.
  for (const category of Object.values(index.categories)) {
    for (const chunk of category.chunks) {
      if (chunk.rules > MAX_RULES_PER_FILE) throw new Error(`Chunk ${chunk.id} exceeds the 50k rule limit`);
    }
  }

  index.totals.freeNetwork = CATEGORIES.filter((c) => c.free).reduce((sum, c) => sum + index.categories[c.id].rules, 0);
  index.totals.plusNetwork = index.categories.plus?.rules || 0;

  // Global catalog for the app UI. Each extension keeps its own scoped copy.
  const catalog = {
    version: index.version,
    builtAt: new Date().toISOString().slice(0, 10),
    maxRulesPerFile: MAX_RULES_PER_FILE,
    categories: catalogCategories,
    totals: index.totals,
  };
  const catalogScript = `/* Generated by tools/build-rules.mjs. Do not edit. */\nglobalThis.MUROCERO_CATALOG = ${JSON.stringify(catalog)};\n`;
  writeText(join(webUiDir, "catalog.js"), catalogScript);

  // Compatibility copy for the General extension at the old Resources paths.
  // Xcode copies the per-extension folders under Extensions/, not this copy.
  const generalDir = join(extensionsDir, "general", "Resources");
  rmSync(join(sharedDir, "rules"), { recursive: true, force: true });
  rmSync(join(sharedDir, "generated"), { recursive: true, force: true });
  rmSync(join(sharedDir, "manifest.json"), { force: true });
  cpSync(generalDir, sharedDir, { recursive: true });
  writeText(join(sharedDir, "generated", "catalog.js"), catalogScript);

  if (!quiet) {
    console.log("MuroCero rules built");
    for (const report of reports) {
      const skippedTotal = Object.values(report.skipped).reduce((sum, count) => sum + count, 0);
      console.log(
        `  ${report.category.padEnd(10)} ${String(report.network).padStart(6)} network  ${String(report.cosmetic).padStart(5)} cosmetic  ${String(report.chunks).padStart(2)} file(s)  ${String(skippedTotal).padStart(6)} skipped  ${report.extension || "plus"}`,
      );
    }
    console.log(
      `  TOTAL      ${String(index.totals.network).padStart(6)} network  ${String(index.totals.cosmetic).padStart(5)} cosmetic  free=${index.totals.free}  plus=${index.totals.plus}  limit=${MAX_RULES_PER_FILE}/file`,
    );
  }

  return { index, catalog, cosmeticData, reports, ruleResources: allRuleResources, extensions: extensionOutputs };
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  try {
    build({ root: resolve(dirname(fileURLToPath(import.meta.url)), "..") });
  } catch (error) {
    console.error(`build-rules failed: ${error.message}`);
    process.exitCode = 1;
  }
}
