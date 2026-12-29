import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_GENERIC_COSMETIC,
  MAX_RULES_PER_FILE,
  MAX_SPECIFIC_COSMETIC,
  chunkRules,
  numberRulesetChunks,
  parseCosmeticLine,
  parseFilterList,
  parseNetworkLine,
  validateRule,
} from "./build-rules.mjs";

test("blocks a plain domain anchor filter", () => {
  const { rules } = parseNetworkLine("||ads.example^");
  assert.equal(rules.length, 1);
  assert.equal(rules[0].priority, 1);
  assert.deepEqual(rules[0].action, { type: "block" });
  assert.equal(rules[0].condition.urlFilter, "||ads.example^");
  assert.equal(validateRule({ id: 1, ...rules[0] }), null);
});

test("translates party, type and domain options", () => {
  const { rules } = parseNetworkLine("||tracker.example^$third-party,script,domain=news.example|~shop.example");
  assert.equal(rules.length, 1);
  const { condition } = rules[0];
  assert.equal(condition.domainType, "thirdParty");
  assert.deepEqual(condition.resourceTypes, ["script"]);
  assert.deepEqual(condition.initiatorDomains, ["news.example"]);
  assert.deepEqual(condition.excludedInitiatorDomains, ["shop.example"]);
});

test("keeps negation options as explicit resource lists", () => {
  const { rules } = parseNetworkLine("||cdn.example^$~image,~stylesheet");
  assert.equal(rules.length, 1);
  assert.ok(!rules[0].condition.resourceTypes.includes("image"));
  assert.ok(!rules[0].condition.resourceTypes.includes("stylesheet"));
  assert.ok(rules[0].condition.resourceTypes.includes("script"));
});

test("exceptions win over blocks and $important raises priority", () => {
  const allow = parseNetworkLine("@@||example.com^$script").rules[0];
  assert.equal(allow.action.type, "allow");
  assert.equal(allow.priority, 2);

  const importantAllow = parseNetworkLine("@@||example.com^$script,important").rules[0];
  assert.equal(importantAllow.priority, 4);

  const importantBlock = parseNetworkLine("||ads.example^$important").rules[0];
  assert.equal(importantBlock.priority, 3);
});

test("$document exception becomes allowAllRequests for main frames", () => {
  const { rules } = parseNetworkLine("@@||news.example^$document");
  assert.equal(rules.length, 1);
  assert.deepEqual(rules[0].action, { type: "allowAllRequests" });
  assert.deepEqual(rules[0].condition.resourceTypes, ["main_frame"]);
});

test("supports regex filters and case-sensitive matching", () => {
  const regex = parseNetworkLine("/banner[0-9]+\\.js/$script").rules[0];
  assert.equal(regex.condition.regexFilter, "banner[0-9]+\\.js");
  assert.deepEqual(regex.condition.resourceTypes, ["script"]);

  const cased = parseNetworkLine("||ADS.example^$match-case").rules[0];
  assert.equal(cased.condition.isUrlFilterCaseSensitive, true);
});

test("skips options that Safari cannot express with block/allow rules", () => {
  for (const line of [
    "||ads.example^$csp=script-src 'none'",
    "||ads.example^$redirect=noopjs",
    "||ads.example^$removeparam=utm_source",
    "||ads.example^$popup",
    "||ads.example^$badfilter",
    "||ads.example^$elemhide",
    "||ads.example^$unknown-option",
    "||ads.example^$third-party,first-party",
  ]) {
    const result = parseNetworkLine(line);
    assert.ok(result.skipped, `expected skip for ${line}`);
    assert.equal(result.rules, undefined);
  }
});

test("parses generic and domain-specific cosmetic filters", () => {
  const generic = parseCosmeticLine("##.ad-banner", "ads");
  assert.equal(generic.kind, "generic");
  assert.equal(generic.selector, ".ad-banner");

  const specific = parseCosmeticLine("example.com,www.example.com##.sponsored", "ads");
  assert.equal(specific.kind, "specific");
  assert.deepEqual(specific.domains, ["example.com", "www.example.com"]);

  const exception = parseCosmeticLine("example.com#@#.sponsored", "ads");
  assert.equal(exception.kind, "specific-exception");

  const excluded = parseCosmeticLine("example.com##.sponsored", "ads");
  assert.equal(excluded.kind, "specific");

  assert.equal(parseCosmeticLine("##div:has-text(Ad)", "ads").skipped, "cosmetic-procedural");
  assert.equal(parseCosmeticLine("example.com##+js(abort-on-property-read)", "ads").skipped, "cosmetic-procedural");
  assert.equal(parseCosmeticLine("example.com#?#div > .ad", "ads").skipped, "cosmetic-extended");
});

test("parseFilterList deduplicates network rules and counts skipped lines", () => {
  const text = [
    "! comment",
    "[Adblock Plus 2.0]",
    "||ads.example^",
    "||ads.example^",
    "||tracker.example^$third-party",
    "##.ad-slot",
    "example.com##.promo",
    "example.com##div:has-text(Ad)",
    "||bad.example^$csp=none",
  ].join("\n");
  const parsed = parseFilterList(text, "ads");
  assert.equal(parsed.network.length, 2);
  assert.equal(parsed.skipped.duplicate, 1);
  assert.equal(parsed.skipped["cosmetic-procedural"], 1);
  assert.deepEqual(parsed.cosmetic.generic, [".ad-slot"]);
  assert.deepEqual(parsed.cosmetic.specific, { "example.com": [".promo"] });
  assert.equal(parsed.cosmetic.counts.total, 2);
});

test("cosmetic caps keep the first selectors in source order", () => {
  const lines = [];
  for (let i = 0; i < 10; i += 1) lines.push(`##.generic-${i}`);
  for (let i = 0; i < 10; i += 1) lines.push(`site${i}.example##.specific-${i}`);
  const parsed = parseFilterList(lines.join("\n"), "ads", { maxGeneric: 4, maxSpecific: 3 });
  assert.deepEqual(parsed.cosmetic.generic, [".generic-0", ".generic-1", ".generic-2", ".generic-3"]);
  assert.deepEqual(parsed.cosmetic.specific, {
    "site0.example": [".specific-0"],
    "site1.example": [".specific-1"],
    "site2.example": [".specific-2"],
  });
  assert.equal(parsed.cosmetic.counts.total, 7);
  assert.equal(parsed.cosmetic.counts.available.generic, 10);
  assert.equal(parsed.cosmetic.counts.available.specific, 10);
});

test("chunkRules splits lists below Safari's 50k rule limit", () => {
  assert.equal(MAX_RULES_PER_FILE, 25_000);
  assert.ok(MAX_RULES_PER_FILE < 50_000);
  const rules = Array.from({ length: 60_001 }, (_, index) => index);
  const chunks = chunkRules(rules);
  assert.deepEqual(chunks.map((chunk) => chunk.length), [25_000, 25_000, 10_001]);
  assert.equal(chunks.flat().length, rules.length);
  assert.deepEqual(chunkRules([], 10), []);
});

test("parseFilterList removes conflicts and duplicate conditions", () => {
  const text = [
    "||ads.example^",
    "||ads.example^$important",
    "@@||ads.example^",
    "||tracker.example^",
    "||tracker.example^",
  ].join("\n");
  const parsed = parseFilterList(text, "ads");
  assert.equal(parsed.network.length, 2);
  const ads = parsed.network.find((rule) => rule.condition.urlFilter === "||ads.example^");
  assert.equal(ads.action.type, "allow");
  const trackerRules = parsed.network.filter((rule) => rule.condition.urlFilter === "||tracker.example^");
  assert.equal(trackerRules.length, 1);
  assert.ok(parsed.skipped.conflict >= 1);
  assert.ok(parsed.skipped.duplicate >= 1);
});

test("numberRulesetChunks keeps ids unique across split files and the category prefix", () => {
  const source = Array.from({ length: 5 }, (_, index) => ({
    priority: 1,
    action: { type: "block" },
    condition: { urlFilter: `||ad${index}.example^` },
  }));
  const numbered = numberRulesetChunks("ads", source, 2);
  assert.deepEqual(numbered.map((chunk) => chunk.id), ["ads_1", "ads_2", "ads_3"]);
  assert.deepEqual(numbered.map((chunk) => chunk.path), ["rules/ads_1.json", "rules/ads_2.json", "rules/ads_3.json"]);
  assert.deepEqual(numbered.map((chunk) => chunk.rules.length), [2, 2, 1]);
  assert.deepEqual(numbered[2].rules.map((rule) => rule.id), [5]);
  assert.equal(numbered[0].rules[1].id, 2);
  const continued = numberRulesetChunks("trackers", source, 2, 6);
  assert.deepEqual(continued[0].rules.map((rule) => rule.id), [6, 7]);
  assert.deepEqual(continued.flatMap((chunk) => chunk.rules.map((rule) => rule.id)), [6, 7, 8, 9, 10]);
});

test("validateRule rejects conditions WebKit does not accept", () => {
  const base = { id: 1, priority: 1, action: { type: "block" }, condition: { urlFilter: "||a.example^" } };
  assert.equal(validateRule(base), null);
  assert.equal(validateRule({ ...base, id: 0 }), "id must be a positive integer");
  assert.equal(validateRule({ ...base, priority: 0 }), "priority must be a positive integer");
  assert.equal(validateRule({ ...base, action: { type: "redirect" } }), "unsupported action");
  assert.equal(validateRule({ ...base, condition: { urlFilter: "a", regexFilter: "a" } }), "urlFilter and regexFilter are mutually exclusive");
  assert.equal(validateRule({ ...base, condition: { urlFilter: "a", topDomains: ["x"] } }), "unsupported condition key topDomains");
  assert.equal(validateRule({ ...base, condition: { urlFilter: "a|b" } }), null);
  assert.equal(validateRule({ ...base, condition: { urlFilter: "||a.example^", resourceTypes: ["object"] } }), "invalid resource type");
  assert.equal(validateRule({ ...base, action: { type: "allowAllRequests" }, condition: { urlFilter: "||a.example^", resourceTypes: ["script"] } }), "allowAllRequests only supports main_frame/sub_frame");
  assert.equal(validateRule({ ...base, condition: { urlFilter: "||a.example^", initiatorDomains: ["a.example"], excludedInitiatorDomains: ["a.example"] } }), "initiator/excluded domains overlap");
  assert.equal(validateRule({ ...base, condition: { urlFilter: "a\u00f1b" } }), "urlFilter must be printable ASCII");
  assert.equal(validateRule({ ...base, condition: { regexFilter: "(?=lookahead)" } }), "unsupported regex construct");
});

test("default cosmetic caps cover the full useful lists", () => {
  assert.equal(MAX_GENERIC_COSMETIC, 20_000);
  assert.equal(MAX_SPECIFIC_COSMETIC, 40_000);
});

test("cosmetic builder rejects document-wide and raw CSS selectors", () => {
  assert.equal(parseCosmeticLine("##body", "ads").skipped, "cosmetic-procedural");
  assert.equal(parseCosmeticLine("##html .ad", "ads").skipped, "cosmetic-procedural");
  assert.equal(parseCosmeticLine("##div[class=\"ad\"", "ads").skipped, "cosmetic-procedural");
});
