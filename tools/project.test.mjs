import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { MAX_GENERIC_COSMETIC, MAX_RULES_PER_FILE, MAX_SPECIFIC_COSMETIC, validateRule } from "./build-rules.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ext = (...parts) => join(ROOT, "MuroCeroExtension", "Resources", ...parts);
const web = (...parts) => join(ROOT, "MuroCero", "WebUI", ...parts);
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

function loadGlobalScript(relativePath, globalName) {
  const source = readFileSync(join(ROOT, relativePath), "utf8");
  const context = vm.createContext({ globalThis: {} });
  context.globalThis = context;
  vm.runInContext(source, context);
  return context[globalName];
}

test("manifest is a Safari-compatible MV3 web extension", () => {
  const manifest = readJson(ext("manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.default_locale, "es");
  for (const permission of ["declarativeNetRequestWithHostAccess", "storage", "nativeMessaging", "declarativeNetRequestFeedback"]) {
    assert.ok(manifest.permissions.includes(permission), `missing permission ${permission}`);
  }
  assert.deepEqual(manifest.host_permissions, ["<all_urls>"]);
  assert.equal(manifest.background.service_worker, "background.js");
  assert.equal(manifest.content_scripts.length, 2);
  assert.deepEqual(manifest.content_scripts.map((script) => script.world), ["MAIN", "ISOLATED"]);
  assert.ok(manifest.content_scripts.every((script) => script.run_at === "document_start"));

  for (const [size, path] of Object.entries(manifest.icons)) {
    assert.ok(existsSync(ext(path)), `missing icon ${path}`);
    assert.equal(readFileSync(ext(path)).readUInt32BE(16), Number(size), `icon ${path} has the wrong width`);
  }
  for (const path of Object.values(manifest.action.default_icon)) {
    assert.ok(existsSync(ext(path)), `missing action icon ${path}`);
  }
  for (const path of [
    "background.js",
    "content/anti-detect.js",
    "content/bridge.js",
    "popup/popup.html",
    "popup/popup.css",
    "popup/popup.js",
    "_locales/es/messages.json",
    "_locales/en/messages.json",
    "generated/rules-index.js",
    "generated/cosmetic-data.js",
  ]) {
    assert.ok(existsSync(ext(path)), `missing runtime resource ${path}`);
  }
  for (const locale of ["es", "en"]) {
    const messages = readJson(ext("_locales", locale, "messages.json"));
    for (const key of ["extensionName", "extensionDescription", "actionTitle"]) {
      assert.ok(messages[key]?.message, `missing ${key} in ${locale} messages.json`);
    }
  }
});

test("generated rulesets respect the 50k limit, unique ids and WebKit schema", () => {
  const manifest = readJson(ext("manifest.json"));
  const resources = manifest.declarative_net_request.rule_resources;
  assert.ok(resources.length >= 6, "expected the rule categories and Plus to be present");
  assert.equal(new Set(resources.map((resource) => resource.id)).size, resources.length);

  const index = readJson(ext("generated", "rules-index.json"));
  let networkTotal = 0;
  let freeNetwork = 0;
  let plusNetwork = 0;
  // WebKit wants rule ids unique across every ruleset of the extension.
  let expectedRuleId = 1;

  for (const resource of resources) {
    const path = ext(resource.path);
    assert.ok(existsSync(path), `missing ruleset ${resource.path}`);
    const rules = readJson(path);
    assert.ok(Array.isArray(rules));
    assert.ok(rules.length > 0, `${resource.path} is empty`);
    assert.ok(rules.length <= MAX_RULES_PER_FILE, `${resource.path} exceeds the 50k limit`);
    const ids = new Set();
    for (const [position, rule] of rules.entries()) {
      assert.equal(rule.id, expectedRuleId, `${resource.path} rule #${position + 1} must continue the global id sequence`);
      expectedRuleId += 1;
      ids.add(rule.id);
      const problem = validateRule(rule);
      assert.equal(problem, null, `${resource.path} #${rule.id}: ${problem}`);
      assert.deepEqual(Object.keys(rule).sort(), ["action", "condition", "id", "priority"]);
    }
    assert.equal(ids.size, rules.length);
    const category = resource.id.replace(/_\d+$/, "");
    assert.ok(index.categories[category], `unknown category ${category}`);
    networkTotal += rules.length;
    if (resource.enabled) freeNetwork += rules.length;
    else plusNetwork += rules.length;
  }

  assert.equal(index.totals.network, networkTotal);
  assert.equal(index.totals.freeNetwork, freeNetwork);
  assert.equal(index.totals.plusNetwork, plusNetwork);
  assert.equal(resources.find((resource) => resource.id.startsWith("plus_")).enabled, false, "Plus rules must be opt-in");
  assert.ok(resources.filter((resource) => !resource.id.startsWith("plus_")).every((resource) => resource.enabled), "Free rulesets must be enabled by default");
  assert.ok(index.totals.free > 100_000, "the free tier should contain the full blocklists");
  assert.ok(index.totals.plus > 0, "Plus should add extra rules");
  assert.ok(index.totals.free > index.totals.plus * 10, "Plus must be a small optional extra");
});

test("generated catalog, cosmetic data and WebUI catalog agree with the rules index", () => {
  const index = readJson(ext("generated", "rules-index.json"));
  const cosmetic = loadGlobalScript("MuroCeroExtension/Resources/generated/cosmetic-data.js", "MuroCeroCosmetic");
  // Clone the vm-context objects so deepEqual compares values across realms.
  const catalog = JSON.parse(JSON.stringify(loadGlobalScript("MuroCero/WebUI/catalog.js", "MUROCERO_CATALOG")));
  const extensionCatalog = JSON.parse(JSON.stringify(loadGlobalScript("MuroCeroExtension/Resources/generated/catalog.js", "MUROCERO_CATALOG")));

  assert.deepEqual(catalog, extensionCatalog);
  assert.equal(catalog.version, index.version);
  assert.equal(catalog.maxRulesPerFile, MAX_RULES_PER_FILE);
  assert.deepEqual(catalog.totals, index.totals);
  assert.equal(catalog.totals.free + catalog.totals.plus, catalog.totals.network + catalog.totals.cosmetic);

  for (const [category, entry] of Object.entries(index.categories)) {
    const chunkRules = entry.chunks.reduce((sum, chunk) => sum + chunk.rules, 0);
    assert.equal(chunkRules, entry.rules, `${category} chunk totals do not match rules-index`);
    assert.equal(catalog.categories[category].total, entry.rules + entry.cosmetic);
    assert.equal(catalog.categories[category].network, entry.rules);
    assert.equal(catalog.categories[category].cosmetic, entry.cosmetic);
    assert.equal(catalog.categories[category].free, entry.free);

    const data = cosmetic[category];
    assert.ok(data, `missing cosmetic category ${category}`);
    assert.ok(data.generic.length <= MAX_GENERIC_COSMETIC, `${category} generic cosmetic cap exceeded`);
    const specificCount = Object.values(data.specific).reduce((sum, selectors) => sum + selectors.length, 0);
    assert.ok(specificCount <= MAX_SPECIFIC_COSMETIC, `${category} specific cosmetic cap exceeded`);
    assert.equal(data.generic.length + specificCount, entry.cosmetic, `${category} cosmetic totals do not match`);
  }
  assert.deepEqual(Object.keys(catalog.categories).sort(), ["ads", "annoyances", "malicious", "plus", "social", "trackers"]);
});

test("all five UI languages have identical keys and cover every key used by the views", () => {
  const languages = ["es", "en", "pt", "fr", "de"];
  const dictionaries = {};
  for (const language of languages) {
    const source = readFileSync(web("locales", `${language}.js`), "utf8");
    const context = vm.createContext({ globalThis: {} });
    context.globalThis = context;
    vm.runInContext(source, context);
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

  const sourceFiles = ["app.js", "views-home.js", "views-language.js", "views-tutorial.js", "views-settings.js", "views-plus.js"];
  const usedKeys = new Set();
  for (const file of sourceFiles) {
    const source = readFileSync(web(file), "utf8");
    for (const match of source.matchAll(/\bt\(\s*["']([A-Za-z0-9_.]+)["']/g)) usedKeys.add(match[1]);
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
});

test("WebUI HTML loads assets locally in the right order", () => {
  const html = readFileSync(web("index.html"), "utf8");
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
    "app.js",
  ];
  assert.deepEqual(scripts, expected);
  for (const script of scripts) assert.ok(existsSync(web(script)), `missing WebUI script ${script}`);
  assert.ok(html.includes('id="app"'));
  assert.ok(html.includes('id="toast-root"'));
  assert.ok(/viewport-fit=cover/.test(html));
  assert.ok(!/<script[^>]+src="https?:/i.test(html), "WebUI must not load remote scripts");
  assert.ok(!/<link[^>]+href="https?:/i.test(html), "WebUI must not load remote styles");
});

test("Xcode project, plists, entitlements, scheme and icons are complete", () => {
  const pbxprojPath = join(ROOT, "MuroCero.xcodeproj", "project.pbxproj");
  const schemePath = join(ROOT, "MuroCero.xcodeproj", "xcshareddata", "xcschemes", "MuroCero.xcscheme");
  assert.ok(existsSync(pbxprojPath));
  assert.ok(existsSync(schemePath));

  const text = readFileSync(pbxprojPath, "utf8");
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
    "MuroCeroExtension.appex in Embed Foundation Extensions",
    "WebUI in Resources",
    "manifest.json in Resources",
    "rules in Resources",
  ]) {
    assert.ok(text.includes(marker), `project.pbxproj missing ${marker}`);
  }
  assert.equal((text.match(/SharedConfig\.swift in Sources/g) || []).length, 4, "SharedConfig should be in both targets");
  assert.equal((text.match(/productType = "com\.apple\.product-type\.application"/g) || []).length, 1);
  assert.equal((text.match(/productType = "com\.apple\.product-type\.app-extension"/g) || []).length, 1);

  const extInfo = readFileSync(join(ROOT, "MuroCeroExtension", "Info.plist"), "utf8");
  assert.ok(extInfo.includes("com.apple.Safari.web-extension"));
  assert.ok(extInfo.includes("$(PRODUCT_MODULE_NAME).SafariWebExtensionHandler"));
  const appInfo = readFileSync(join(ROOT, "MuroCero", "Info.plist"), "utf8");
  assert.ok(appInfo.includes("<string>APPL</string>"));

  for (const file of [
    "MuroCero/App/MuroCero-iOS.entitlements",
    "MuroCero/App/MuroCero-macOS.entitlements",
    "MuroCeroExtension/MuroCeroExtension-iOS.entitlements",
    "MuroCeroExtension/MuroCeroExtension-macOS.entitlements",
  ]) {
    const entitlements = readFileSync(join(ROOT, file), "utf8");
    assert.ok(entitlements.includes("group.com.murocero.shared"), `${file} missing App Group`);
  }
  for (const file of ["MuroCero/App/MuroCero-macOS.entitlements", "MuroCeroExtension/MuroCeroExtension-macOS.entitlements"]) {
    const entitlements = readFileSync(join(ROOT, file), "utf8");
    assert.ok(entitlements.includes("com.apple.security.app-sandbox"), `${file} missing App Sandbox`);
  }

  const scheme = readFileSync(schemePath, "utf8");
  const blueprintIds = [...scheme.matchAll(/BlueprintIdentifier = "([0-9A-F]{24})"/g)].map((match) => match[1]);
  assert.ok(blueprintIds.length >= 2, "scheme should reference the app and extension targets");
  for (const id of blueprintIds) assert.ok(definitions.includes(id), `scheme references undefined target ${id}`);
  assert.ok(scheme.includes('BuildableName = "MuroCero.app"'));
  assert.ok(scheme.includes('BuildableName = "MuroCeroExtension.appex"'));

  const appIconDir = join(ROOT, "MuroCero", "App", "Assets.xcassets", "AppIcon.appiconset");
  const appIconJson = readJson(join(appIconDir, "Contents.json"));
  for (const image of appIconJson.images) {
    assert.ok(existsSync(join(appIconDir, image.filename)), `missing AppIcon file ${image.filename}`);
  }
  assert.ok(appIconJson.images.some((image) => image.platform === "ios" && image.size === "1024x1024"));
  assert.ok(appIconJson.images.some((image) => image.idiom === "mac" && image.filename === "icon_512x512@2x.png"));
  assert.ok(existsSync(join(ROOT, "MuroCero", "App", "Assets.xcassets", "AccentColor.colorset", "Contents.json")));
});

test("native bridge and extension share the same ids and keys", () => {
  const shared = readFileSync(join(ROOT, "MuroCero", "App", "SharedConfig.swift"), "utf8");
  assert.ok(shared.includes('appGroupID = "group.com.murocero.shared"'));
  assert.ok(shared.includes('extensionBundleID = "com.murocero.app.extension"'));
  assert.ok(shared.includes('plusProductID = "com.murocero.app.plus"'));
  assert.ok(shared.includes('settingsKey = "murocero.settings"'));
  assert.ok(shared.includes('statsKey = "murocero.stats"'));
  assert.ok(shared.includes('plusKey = "murocero.plus"'));

  const background = readFileSync(ext("background.js"), "utf8");
  assert.ok(background.includes('importScripts("generated/rules-index.js", "generated/cosmetic-data.js")'));
  const handler = readFileSync(join(ROOT, "MuroCeroExtension", "SafariWebExtensionHandler.swift"), "utf8");
  for (const message of ["getConfig", "saveSettings", "syncStats"]) {
    assert.ok(handler.includes(`"${message}"`), `handler missing ${message}`);
  }
  const app = readFileSync(web("app.js"), "utf8");
  // v2.0.0 closed Plus purchases: the UI no longer calls purchasePlus or
  // restorePurchases, only the three actions that remain in use.
  for (const action of ["getState", "saveSettings", "openSafariSettings"]) {
    assert.ok(app.includes(`"${action}"`), `app.js missing native action ${action}`);
  }
});
