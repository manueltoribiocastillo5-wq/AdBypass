import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { EXTENSION_CATEGORIES, MAX_GENERIC_COSMETIC, MAX_RULES_PER_FILE, MAX_SPECIFIC_COSMETIC, VERSION, validateRule } from "./build-rules.mjs";
import { DNS_DOH, DNS_DOT, DNS_HOST, DNS_IPV4, DNS_PAYLOAD_IDENTIFIER, DNS_PROFILE_IDENTIFIER, buildMobileConfig } from "./make-mobileconfig.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ext = (...parts) => join(ROOT, "MuroCeroExtension", ...parts);
const web = (...parts) => join(ROOT, "MuroCero", "WebUI", ...parts);
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const readText = (path) => readFileSync(path, "utf8");
const rootHasFile = (path, needle) => readText(path).includes(needle);

function loadGlobalScript(relativePath, globalName) {
  const source = readText(join(ROOT, relativePath));
  const context = vm.createContext({ globalThis: {} });
  context.globalThis = context;
  vm.runInContext(source, context);
  return context[globalName];
}

const categoryResources = (id, ...parts) => ext("Extensions", id, "Resources", ...parts);
const extensionManifestPath = (id) => categoryResources(id, "manifest.json");

test("six independent Safari extension manifests are complete", () => {
  assert.equal(VERSION, "2.0.5");
  assert.deepEqual(EXTENSION_CATEGORIES.map((entry) => entry.id), ["general", "other", "custom", "privacy", "social", "security"]);
  assert.deepEqual(EXTENSION_CATEGORIES.map((entry) => entry.label), ["General", "Otros", "Personalizado", "Privacidad", "Redes sociales", "Seguridad"]);

  const names = new Set();
  for (const meta of EXTENSION_CATEGORIES) {
    const manifest = readJson(extensionManifestPath(meta.id));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, "2.0.5");
    assert.equal(manifest.default_locale, "es");
    assert.ok(manifest.name.includes(meta.label), `${meta.id} manifest name should include ${meta.label}`);
    assert.ok(!names.has(manifest.name), "extension names must be distinct");
    names.add(manifest.name);
    assert.equal(manifest.background.service_worker, "background.js");
    assert.equal(manifest.action.default_popup, "popup/popup.html");
    for (const permission of ["declarativeNetRequestWithHostAccess", "storage", "nativeMessaging", "declarativeNetRequestFeedback", "alarms"]) {
      assert.ok(manifest.permissions.includes(permission), `${meta.id} missing permission ${permission}`);
    }
    assert.deepEqual(manifest.host_permissions, ["<all_urls>"]);
    const worlds = manifest.content_scripts.map((script) => script.world);
    assert.deepEqual(worlds, ["MAIN", "ISOLATED"], `${meta.id} content scripts`);
    assert.ok(manifest.content_scripts[0].js.includes("content/anti-detect.js"), `${meta.id} should inject the anti-detect userscript`);
    assert.ok(manifest.content_scripts.every((script) => script.run_at === "document_start"));

    for (const [size, path] of Object.entries(manifest.icons)) {
      assert.ok(existsSync(ext("Resources", path)), `missing shared icon ${path}`);
      assert.equal(readFileSync(ext("Resources", path)).readUInt32BE(16), Number(size), `icon ${path} has the wrong width`);
    }
    for (const path of Object.values(manifest.action.default_icon)) {
      assert.ok(existsSync(ext("Resources", path)), `missing action icon ${path}`);
    }
  }

  for (const path of [
    "Resources/background.js",
    "Resources/content/anti-detect.js",
    "Resources/content/bridge.js",
    "Resources/popup/popup.html",
    "Resources/popup/popup.css",
    "Resources/popup/popup.js",
    "Resources/_locales/es/messages.json",
    "Resources/_locales/en/messages.json",
    "Resources/manifest.json",
  ]) {
    assert.ok(existsSync(ext(path)), `missing runtime resource ${path}`);
  }
  assert.equal(readJson(ext("Resources/manifest.json")).version, "2.0.5");
  for (const locale of ["es", "en"]) {
    const messages = readJson(ext("Resources", "_locales", locale, "messages.json"));
    for (const key of ["extensionName", "extensionDescription", "actionTitle"]) {
      assert.ok(messages[key]?.message, `missing ${key} in ${locale} messages.json`);
    }
  }
});

test("all six extensions split rulesets below 25k with unique ids and valid WebKit schema", () => {
  let networkTotal = 0;
  let cosmeticTotal = 0;
  let plusChunks = 0;
  let freeChunks = 0;

  for (const meta of EXTENSION_CATEGORIES) {
    const manifest = readJson(extensionManifestPath(meta.id));
    const resources = manifest.declarative_net_request.rule_resources;
    const index = readJson(categoryResources(meta.id, "generated", "rules-index.json"));
    assert.equal(index.extensionCategory, meta.id);
    assert.equal(index.version, "2.0.5");
    assert.equal(new Set(resources.map((resource) => resource.id)).size, resources.length, `${meta.id} duplicate ruleset ids`);
    assert.ok(resources.length >= 1, `${meta.id} has no ruleset`);

    let expectedRuleId = 1;
    for (const resource of resources) {
      const path = categoryResources(meta.id, resource.path);
      assert.ok(existsSync(path), `missing ruleset ${meta.id}/${resource.path}`);
      const rules = readJson(path);
      assert.ok(Array.isArray(rules) && rules.length > 0, `${meta.id}/${resource.path} is empty`);
      assert.ok(rules.length <= MAX_RULES_PER_FILE, `${resource.path} exceeds ${MAX_RULES_PER_FILE}`);
      const ids = new Set();
      for (const [position, rule] of rules.entries()) {
        assert.equal(rule.id, expectedRuleId, `${meta.id}/${resource.path} rule #${position + 1} must restart at 1 and continue`);
        expectedRuleId += 1;
        ids.add(rule.id);
        assert.equal(validateRule(rule), null, `${meta.id}/${resource.path} #${rule.id}`);
        assert.deepEqual(Object.keys(rule).sort(), ["action", "condition", "id", "priority"]);
      }
      assert.equal(ids.size, rules.length);
      const category = resource.id.replace(/_\d+$/, "");
      assert.ok(index.categories[category], `${meta.id} unknown category ${category}`);
      if (category === "plus") {
        assert.equal(resource.enabled, false, "Plus rules must be opt-in");
        plusChunks += rules.length;
      } else {
        assert.equal(resource.enabled, true, "category rules must be enabled by default");
        assert.equal(category, meta.id, `${meta.id} manifest must only carry its own category`);
        freeChunks += rules.length;
      }
      networkTotal += rules.length;
    }

    // Scoped chunk totals and ids agree with the files.
    const scopedRuleIds = [];
    for (const [category, entry] of Object.entries(index.categories)) {
      const chunkRules = entry.chunks.reduce((sum, chunk) => sum + chunk.rules, 0);
      assert.equal(chunkRules, entry.rules, `${meta.id}/${category} chunk totals do not match`);
      for (const chunk of entry.chunks) {
        const rules = readJson(categoryResources(meta.id, chunk.path));
        assert.equal(rules.length, chunk.rules);
        assert.equal(rules[0].id, chunk.startId);
        assert.equal(rules[rules.length - 1].id, chunk.endId);
        assert.ok(chunk.rules <= MAX_RULES_PER_FILE);
        scopedRuleIds.push(...rules.map((rule) => rule.id));
      }
    }
    assert.deepEqual(scopedRuleIds, Array.from({ length: expectedRuleId - 1 }, (_, index) => index + 1), `${meta.id} ids must form one sequence`);
    assert.equal(index.totals.network, scopedRuleIds.length);
    cosmeticTotal += index.totals.cosmetic;
    networkTotal -= 0;
  }

  // Custom carries the optional Plus chunks; the other five carry none.
  const customManifest = readJson(extensionManifestPath("custom"));
  assert.ok(customManifest.declarative_net_request.rule_resources.some((resource) => resource.id === "plus_1" && resource.enabled === false));
  for (const meta of EXTENSION_CATEGORIES.filter((entry) => entry.id !== "custom")) {
    const manifest = readJson(extensionManifestPath(meta.id));
    assert.ok(!manifest.declarative_net_request.rule_resources.some((resource) => resource.id.startsWith("plus_")));
  }
  assert.ok(plusChunks > 0, "Plus should add extra rules");
  assert.ok(freeChunks > 100_000, "the free tier should contain the full blocklists");

  const catalog = loadGlobalScript("MuroCero/WebUI/catalog.js", "MUROCERO_CATALOG");
  assert.equal(catalog.version, "2.0.5");
  assert.equal(catalog.totals.network, networkTotal);
  assert.equal(catalog.totals.cosmetic, cosmeticTotal);
  assert.equal(catalog.totals.free + catalog.totals.plus, catalog.totals.network + catalog.totals.cosmetic);
  assert.ok(catalog.totals.free > 100_000, "the free catalog should contain the full blocklists");
  assert.ok(catalog.totals.free > catalog.totals.plus * 10, "Plus must be a small optional extra");
});

test("catalog, cosmetic data and per-extension resources agree with every scoped index", () => {
  const catalog = JSON.parse(JSON.stringify(loadGlobalScript("MuroCero/WebUI/catalog.js", "MUROCERO_CATALOG")));
  const extensionCatalog = JSON.parse(JSON.stringify(loadGlobalScript("MuroCeroExtension/Resources/generated/catalog.js", "MUROCERO_CATALOG")));
  assert.deepEqual(catalog, extensionCatalog, "the compatibility copy should match the app catalog");
  assert.equal(catalog.maxRulesPerFile, MAX_RULES_PER_FILE);
  assert.deepEqual(Object.keys(catalog.categories).sort(), ["custom", "general", "other", "plus", "privacy", "security", "social"]);

  let totalNetwork = 0;
  let totalCosmetic = 0;
  for (const meta of EXTENSION_CATEGORIES) {
    const index = readJson(categoryResources(meta.id, "generated", "rules-index.json"));
    const cosmetic = loadGlobalScript(`MuroCeroExtension/Extensions/${meta.id}/Resources/generated/cosmetic-data.js`, "MuroCeroCosmetic");
    const scopedCatalog = loadGlobalScript(`MuroCeroExtension/Extensions/${meta.id}/Resources/generated/catalog.js`, "MUROCERO_CATALOG");
    assert.equal(scopedCatalog.extensionCategory, meta.id);
    for (const [category, entry] of Object.entries(index.categories)) {
      assert.equal(scopedCatalog.categories[category].total, entry.rules + entry.cosmetic);
      assert.equal(catalog.categories[category].network, entry.rules);
      assert.equal(catalog.categories[category].cosmetic, entry.cosmetic);
      assert.equal(catalog.categories[category].free, entry.free);
      const data = cosmetic[category];
      assert.ok(data, `missing cosmetic category ${meta.id}/${category}`);
      assert.ok(data.generic.length <= MAX_GENERIC_COSMETIC, `${category} generic cosmetic cap exceeded`);
      const specificCount = Object.values(data.specific).reduce((sum, selectors) => sum + selectors.length, 0);
      assert.ok(specificCount <= MAX_SPECIFIC_COSMETIC, `${category} specific cosmetic cap exceeded`);
      assert.equal(data.generic.length + specificCount, entry.cosmetic, `${meta.id}/${category} cosmetic totals do not match`);
      totalNetwork += entry.rules;
      totalCosmetic += entry.cosmetic;
    }
  }
  assert.equal(catalog.totals.network, totalNetwork);
  assert.equal(catalog.totals.cosmetic, totalCosmetic);
});

test("all five UI languages have identical keys and cover every key used by the views", () => {
  const languages = ["es", "en", "pt", "fr", "de"];
  const dictionaries = {};
  for (const language of languages) {
    const context = vm.createContext({ globalThis: {} });
    context.globalThis = context;
    vm.runInContext(readText(web("locales", `${language}.js`)), context);
    const dictionary = context.MUROCERO_LOCALES?.[language];
    assert.ok(dictionary && typeof dictionary === "object", `locale ${language} did not register`);
    dictionaries[language] = dictionary;
  }

  const referenceKeys = Object.keys(dictionaries.es).sort();
  for (const language of languages.slice(1)) {
    assert.deepEqual(Object.keys(dictionaries[language]).sort(), referenceKeys, `locale ${language} keys differ from es`);
    for (const key of referenceKeys) {
      assert.equal(typeof dictionaries[language][key], "string");
      assert.ok(dictionaries[language][key].trim().length > 0, `${language}.${key} is empty`);
    }
  }

  const sourceFiles = ["app.js", "views-home.js", "views-language.js", "views-tutorial.js", "views-settings.js", "views-plus.js", "views-dns.js"];
  const usedKeys = new Set();
  for (const file of sourceFiles) {
    const source = readText(web(file));
    for (const match of source.matchAll(/\bt\(\s*["']([A-Za-z0-9_.]+)["']/g)) usedKeys.add(match[1]);
    // Keys selected through a statically known pair such as t(info.active ? "a" : "b").
    for (const match of source.matchAll(/\bt\([^)]*\?\s*["']([A-Za-z0-9_.]+)["']\s*:\s*["']([A-Za-z0-9_.]+)["']/g)) {
      usedKeys.add(match[1]);
      usedKeys.add(match[2]);
    }
    for (const match of source.matchAll(/\bkey:\s*["']([A-Za-z0-9_.]+)["']/g)) usedKeys.add(match[1]);
    for (const match of source.matchAll(/\b(?:labelKey|subKey):\s*["']([A-Za-z0-9_.]+)["']/g)) usedKeys.add(match[1]);
  }
  assert.ok(usedKeys.size > 100, `expected many translated keys, found ${usedKeys.size}`);
  for (const key of usedKeys) {
    assert.ok(referenceKeys.includes(key), `UI uses missing translation key ${key}`);
  }
  for (const language of languages) {
    for (const key of usedKeys) {
      assert.ok(dictionaries[language][key], `${language} is missing used key ${key}`);
    }
  }
  for (const key of ["home.on", "home.off", "home.catTitle", "home.warnExtensions", "cat.general", "cat.other", "cat.custom", "cat.privacy", "cat.social", "cat.security", "dns.title", "dns.activate", "dns.deactivate", "dns.statusOn", "dns.statusOff", "toast.dnsEnabled", "dns.download", "dns.downloadSub", "dns.profileTitle", "dns.downloadProfile", "toast.dnsProfileOpened", "home.quickTitle", "lang.platformTitle", "lang.platformIos", "lang.platformMac", "lang.platformContinue", "set.platform", "stats.boxTitle", "stats.live", "stats.ads", "stats.trackers", "stats.annoyances", "stats.malicious", "stats.wallsCount"]) {
    assert.ok(referenceKeys.includes(key), `missing 2.0.5 key ${key}`);
  }
});

test("WebUI HTML loads local assets in order and the DNS sheet uses integrated activation", () => {
  const html = readText(web("index.html"));
  for (const css of ["base.css", "sheets.css", "panels.css"]) {
    assert.ok(html.includes(`href="${css}"`), `index.html missing ${css}`);
    assert.ok(existsSync(web(css)));
  }
  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map((match) => match[1]);
  const expected = [
    "catalog.js",
    "locales/es.js",
    "locales/en.js",
    "locales/pt.js",
    "locales/fr.js",
    "locales/de.js",
    "icons.js",
    "views-home.js",
    "views-language.js",
    "views-tutorial.js",
    "views-settings.js",
    "views-plus.js",
    "views-dns.js",
    "app.js",
  ];
  assert.deepEqual(scripts, expected);
  for (const script of scripts) assert.ok(existsSync(web(script)), `missing WebUI script ${script}`);
  assert.ok(html.includes('id="app"'));
  assert.ok(html.includes('id="toast-root"'));
  assert.ok(/viewport-fit=cover/.test(html));
  assert.ok(!/<script[^>]+src="https?:/i.test(html), "WebUI must not load remote scripts");
  assert.ok(!/<link[^>]+href="https?:/i.test(html), "WebUI must not load remote styles");

  const hot = readText(web("views-dns.js"));
  for (const marker of ["94.140.14.14", "94.140.15.15", "https://dns.adguard-dns.com/dns-query", "tls://dns.adguard-dns.com", "dns.adguard-dns.com", "enable-dns", "disable-dns", "download-dns", "dns.downloadProfile"]) {
    assert.ok(hot.includes(marker), `DNS sheet missing ${marker}`);
  }
  const home = readText(web("views-home.js"));
  for (const marker of ["dns-download-btn", 'data-action="download-dns"', "dns.download", "home-reload-filters", 'data-action="reload-filters"']) {
    assert.ok(home.includes(marker), `home missing ${marker}`);
  }
  const settings = readText(web("views-settings.js"));
  assert.ok(!settings.includes('"reload-filters"'), "Restart filters must live on the home screen, not in Settings");
  const appSource = readText(web("app.js"));
  for (const marker of ["buildDnsProfileXml", "downloadDnsProfile", "openDnsProfile", "com.apple.dnsSettings.managed", "tls://dns.adguard-dns.com", "94.140.14.14", "94.140.15.15", "application/x-apple-aspen-config"]) {
    assert.ok(appSource.includes(marker), `app.js missing ${marker}`);
  }

  // The generated DNS profile is the same in the app, the tests and the release assets.
  const profile = buildMobileConfig("2.0.5");
  assert.ok(profile.startsWith("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"), "profile must be an XML plist");
  assert.ok(profile.includes("<plist version=\"1.0\">"));
  assert.ok(profile.includes("com.apple.dnsSettings.managed"));
  assert.ok(profile.includes("<key>DNSSettings</key>"));
  assert.ok(profile.includes("<string>HTTPS</string>"));
  for (const value of [...DNS_IPV4, DNS_DOH, DNS_DOT, DNS_HOST, DNS_PROFILE_IDENTIFIER, DNS_PAYLOAD_IDENTIFIER]) {
    assert.ok(profile.includes(value), `DNS profile missing ${value}`);
  }
  assert.ok(profile.includes(`<string>${DNS_IPV4[0]}</string>`));
  assert.ok(profile.includes(`<string>${DNS_IPV4[1]}</string>`));

  // 2.0.5: two-step onboarding (language then platform) and platform-aware UI.
  const languageView = readText(web("views-language.js"));
  for (const marker of ["langStep", 'data-action="choose-platform"', 'data-action="platform-continue"', 'data-action="language-back"', "lang-platform-option", 'option("ios"', 'option("macos"', 'data-platform="${value}"']) {
    assert.ok(languageView.includes(marker), `language view missing ${marker}`);
  }
  for (const marker of ["effectivePlatform", "root.dataset.platform", 'platformDraft', 'case "choose-platform"', 'case "platform-continue"']) {
    assert.ok(appSource.includes(marker), `app.js missing ${marker}`);
  }
  assert.ok(!readText(web("base.css")).includes("@import"), "base.css must inline the old b01-b03 styles");
  const panels = readText(web("panels.css"));
  for (const marker of ['[data-platform="ios"]', '[data-platform="macos"]', ".live-stats", ".live-grid", ".lang-platform-option"]) {
    assert.ok(panels.includes(marker), `panels.css missing ${marker}`);
  }
  for (const css of ["b01.css", "b02.css", "b03.css"]) {
    assert.ok(!existsSync(web(css)), `${css} should be inlined into base.css to cut app weight`);
  }
  // 2.0.5: live statistics box with the five real counters.
  for (const marker of ["live-stats", "live-grid", 'data-stat="${key}"', '["blockedAds"', '["blockedTrackers"', '["blockedAnnoyances"', '["blockedMalicious"', '["wallsRemoved"', "stats.boxTitle"]) {
    assert.ok(home.includes(marker), `home missing live stat ${marker}`);
  }
  for (const marker of ['setStat("blockedAds"', 'setStat("blockedTrackers"', 'setStat("blockedAnnoyances"', 'setStat("blockedMalicious"', 'setStat("wallsRemoved"', 'stats-foot']) {
    assert.ok(appSource.includes(marker), `app.js missing live stat update ${marker}`);
  }
  // 2.0.5: platform choice in Settings.
  for (const marker of ["set.platform", "choose-platform", '["ios", t("set.platformIos")]', '["macos", t("set.platformMac")]']) {
    assert.ok(settings.includes(marker), `settings missing platform row ${marker}`);
  }
});

test("Xcode project, plists, entitlements, scheme and icons are complete for six extensions", () => {
  const pbxprojPath = join(ROOT, "MuroCero.xcodeproj", "project.pbxproj");
  const schemePath = join(ROOT, "MuroCero.xcodeproj", "xcshareddata", "xcschemes", "MuroCero.xcscheme");
  assert.ok(existsSync(pbxprojPath));
  assert.ok(existsSync(schemePath));

  const text = readText(pbxprojPath);
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\.|[^"\\])*"/g, '""');
  for (const [open, close] of [["(", ")"], ["{", "}"]]) {
    assert.equal(clean.split(open).length, clean.split(close).length, `unbalanced ${open}${close} in project.pbxproj`);
  }
  const definitions = [...text.matchAll(/^\t\t([0-9A-F]{24}) (?:[/][*][\s\S]*?[*][/] )?= \{/gm)].map((match) => match[1]);
  const references = new Set(clean.match(/\b[0-9A-F]{24}\b/g) || []);
  assert.equal(new Set(definitions).size, definitions.length, "duplicate object ids in project.pbxproj");
  assert.deepEqual([...references].filter((id) => !definitions.includes(id)), [], "project.pbxproj references an undefined object");
  for (const marker of [
    "com.apple.product-type.application",
    "com.apple.product-type.app-extension",
    "SafariWebExtensionHandler.swift in Sources",
    "DNSProxyProvider.swift in Sources",
    "DNSController.swift in Sources",
    "WebUI in Resources",
    "background.js in Resources",
    "manifest.json in Resources",
    "rules in Resources",
  ]) {
    assert.ok(text.includes(marker), `project.pbxproj missing ${marker}`);
  }
  assert.equal((text.match(/productType = "com\.apple\.product-type\.application"/g) || []).length, 1);
  assert.equal((text.match(/productType = "com\.apple\.product-type\.app-extension"/g) || []).length, 7, "expected six Safari extensions plus the DNS proxy");
  for (const meta of EXTENSION_CATEGORIES) {
    const bundle = meta.bundle;
    assert.ok(text.includes(`PRODUCT_BUNDLE_IDENTIFIER = com.murocero.app.extension.${meta.id};`), `missing bundle id for ${meta.id}`);
    assert.ok(text.includes(`${bundle}.appex in Embed Foundation Extensions`), `missing embed phase for ${bundle}`);
  }
  assert.ok(text.includes("PRODUCT_BUNDLE_IDENTIFIER = com.murocero.app.dnsproxy;"), "missing DNS proxy bundle id");
  assert.ok(text.includes("MuroCeroDNSProxy.appex in Embed Foundation Extensions"), "missing DNS proxy embed phase");
  assert.ok(text.includes("MARKETING_VERSION = 2.0.5;"));
  assert.ok(text.includes("CURRENT_PROJECT_VERSION = 8;"));

  const dnsInfo = readText(join(ROOT, "MuroCeroDNSProxy", "Info.plist"));
  assert.ok(dnsInfo.includes("com.apple.networkextension.dns-proxy"));
  assert.ok(dnsInfo.includes("DNSProxyProvider"));
  const dnsController = readText(join(ROOT, "MuroCero", "App", "DNSController.swift"));
  for (const marker of ["NEDNSSettingsManager", "NEDNSOverHTTPSSettings", "https://dns.adguard-dns.com/dns-query", "94.140.14.14", "94.140.15.15", "saveToPreferences", "mobileConfigData", "tls://dns.adguard-dns.com", "com.apple.dnsSettings.managed", "MuroCeroProfileServer"]) {
    assert.ok(dnsController.includes(marker), `DNSController missing ${marker}`);
  }
  const dnsProvider = readText(join(ROOT, "MuroCeroDNSProxy", "DNSProxyProvider.swift"));
  assert.ok(dnsProvider.includes("NEDNSProxyProvider"), "DNS proxy must subclass NEDNSProxyProvider");
  const appEntitlements = readText(join(ROOT, "MuroCero", "App", "MuroCero-iOS.entitlements"));
  assert.ok(appEntitlements.includes("com.apple.developer.networking.networkextension"), "app needs the Network Extension entitlement");
  assert.ok(appEntitlements.includes("<string>dns-settings</string>"));
  const proxyEntitlements = readText(join(ROOT, "MuroCeroDNSProxy", "MuroCeroDNSProxy-iOS.entitlements"));
  assert.ok(proxyEntitlements.includes("dns-proxy-provider"), "DNS proxy needs dns-proxy-provider");

  const extInfo = readText(join(ROOT, "MuroCeroExtension", "Info.plist"));
  assert.ok(extInfo.includes("com.apple.Safari.web-extension"));
  assert.ok(extInfo.includes("$(PRODUCT_MODULE_NAME).SafariWebExtensionHandler"));
  assert.ok(extInfo.includes("<string>2.0.5</string>"));
  const appInfo = readText(join(ROOT, "MuroCero", "Info.plist"));
  assert.ok(appInfo.includes("<string>APPL</string>"));
  assert.ok(appInfo.includes("<string>2.0.5</string>"));

  for (const file of [
    "MuroCero/App/MuroCero-iOS.entitlements",
    "MuroCero/App/MuroCero-macOS.entitlements",
    "MuroCeroExtension/MuroCeroExtension-iOS.entitlements",
    "MuroCeroExtension/MuroCeroExtension-macOS.entitlements",
  ]) {
    const entitlements = readText(join(ROOT, file));
    assert.ok(entitlements.includes("group.com.murocero.shared"), `${file} missing App Group`);
  }
  for (const file of ["MuroCero/App/MuroCero-macOS.entitlements", "MuroCeroExtension/MuroCeroExtension-macOS.entitlements"]) {
    const entitlements = readText(join(ROOT, file));
    assert.ok(entitlements.includes("com.apple.security.app-sandbox"), `${file} missing App Sandbox`);
  }

  const scheme = readText(schemePath);
  const blueprintIds = [...scheme.matchAll(/BlueprintIdentifier = "([0-9A-F]{24})"/g)].map((match) => match[1]);
  assert.ok(blueprintIds.length >= 7, "scheme should reference the app and all six extension targets");
  for (const id of blueprintIds) assert.ok(definitions.includes(id), `scheme references undefined target ${id}`);
  assert.ok(scheme.includes('BuildableName = "MuroCero.app"'));
  for (const meta of EXTENSION_CATEGORIES) {
    const bundle = meta.bundle;
    assert.ok(scheme.includes(`BuildableName = "${bundle}.appex"`), `scheme missing ${bundle}.appex`);
  }

  const appIconDir = join(ROOT, "MuroCero", "App", "Assets.xcassets", "AppIcon.appiconset");
  const appIconJson = readJson(join(appIconDir, "Contents.json"));
  for (const image of appIconJson.images) {
    assert.ok(existsSync(join(appIconDir, image.filename)), `missing AppIcon file ${image.filename}`);
  }
  assert.ok(appIconJson.images.some((image) => image.platform === "ios" && image.size === "1024x1024"));
  assert.ok(appIconJson.images.some((image) => image.idiom === "mac" && image.filename === "icon_512x512@2x.png"));
  assert.ok(existsSync(join(ROOT, "MuroCero", "App", "Assets.xcassets", "AccentColor.colorset", "Contents.json")));
});

test("native bridge, extensions, categories and DNS detection share ids and keys", () => {
  const shared = readText(join(ROOT, "MuroCero", "App", "SharedConfig.swift"));
  assert.ok(shared.includes('appGroupID = "group.com.murocero.shared"'));
  assert.ok(shared.includes('plusProductID = "com.murocero.app.plus"'));
  assert.ok(shared.includes('settingsKey = "murocero.settings"'));
  assert.ok(shared.includes('statsKey = "murocero.stats"'));
  assert.ok(shared.includes('plusKey = "murocero.plus"'));
  assert.ok(shared.includes("extensionStatesKey"));
  assert.ok(shared.includes("dnsActiveKey"));
  for (const meta of EXTENSION_CATEGORIES) {
    assert.ok(shared.includes(`id: "${meta.id}"`), `SharedConfig missing category ${meta.id}`);
    assert.ok(shared.includes(`bundleID: "com.murocero.app.extension.${meta.id}"`), `SharedConfig missing bundle id ${meta.id}`);
    const manifest = readJson(extensionManifestPath(meta.id));
    assert.ok(manifest.name.includes(meta.label));
  }
  assert.ok(shared.includes("extensionEntries"));
  assert.ok(shared.includes("static func lastActiveKey(for"));

  const handler = readText(join(ROOT, "MuroCeroExtension", "SafariWebExtensionHandler.swift"));
  for (const message of ["getConfig", "saveSettings", "syncStats", "heartbeat"]) {
    assert.ok(handler.includes(`"${message}"`), `handler missing ${message}`);
  }
  assert.ok(handler.includes("lastActiveKey(for: categoryID)"), "handler must store a heartbeat per extension");

  const bridge = readText(ext("Resources", "content", "bridge.js"));
  assert.ok(bridge.includes("data-mc-style-${extensionCategory}"), "each extension needs its own cosmetic style element");
  assert.ok(bridge.includes('extensionCategory !== "general"'), "only General should inject wall CSS");
  assert.ok(bridge.includes('type: "heartbeat"'));

  const background = readText(ext("Resources", "background.js"));
  assert.ok(background.includes('importScripts("generated/rules-index.js", "generated/cosmetic-data.js")'));
  for (const setting of ["blockCustom", "blockSecurity", "extensionStates", "dnsActive", "heartbeat"]) {
    assert.ok(background.includes(setting), `background missing ${setting}`);
  }
  for (const category of ["general", "other", "custom", "privacy", "social", "security"]) {
    assert.ok(background.includes(`${category}:`), `background missing category mapping ${category}`);
  }

  const native = readText(join(ROOT, "MuroCero", "App", "NativeBridge.swift"));
  for (const marker of ["enableDns", "disableDns", "openDnsProfile", "profileOpened", "dnsActive", "dnsManaged", "extensions", "SFSafariExtensionManager.getStateOfSafariExtension", "MuroCeroDNSProbe", "getaddrinfo", "0.0.0.0", "MuroCeroDNS.enable", "MuroCeroDNS.disable"]) {
    assert.ok(native.includes(marker), `NativeBridge missing ${marker}`);
  }
  const app = readText(web("app.js"));
  for (const action of ["getState", "saveSettings", "openSafariSettings", "enableDns", "disableDns", "openDnsProfile", "refreshState"]) {
    assert.ok(app.includes(`"${action}"`), `app.js missing native action ${action}`);
  }
  const antiDetect = readText(ext("Resources", "content", "anti-detect.js"));
  for (const marker of ["canRunAds", "adsbygoogle", "googletag", "BlockAdBlock", "FuckAdBlock", "XMLHttpRequest", "window.fetch", "getBoundingClientRect", "offsetWidth", "status: 200", "google_ad_status", "DECOY_ONE", "pauseObserver"]) {
    assert.ok(antiDetect.includes(marker), `anti-detect.js missing ${marker}`);
  }
  const home = readText(web("views-home.js"));
  for (const marker of ["home.on", "home.off", "home.safariOn", "home.safariOff", "home.warnExtensions", "EXTENSION_CATEGORIES", "blockSecurity", "blockCustom"]) {
    assert.ok(home.includes(marker), `views-home missing ${marker}`);
  }
  const popup = readText(ext("Resources", "popup", "popup.js"));
  for (const marker of ["extensionStates", "warnExtensions", "Protección deshabilitada", "Protection off"]) {
    assert.ok(popup.includes(marker), `popup missing ${marker}`);
  }
});
