import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { LOOKUP_DESCRIPTION, LOOKUP_TITLE, LOOKUP_TITLE_LIMIT, lookupExample } from "../src/lib/lookup-copy.js";
import { compactModelKey, modelNumberLabels } from "../src/lib/model-number-aliases.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";
import {
  COMPARE_INDEX_DESCRIPTION,
  COMPARE_INDEX_TITLE,
  COMPARE_INDEX_TITLE_LIMIT,
  comparePresets,
  lookupPresets,
} from "../src/lib/tool-presets.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stoves = JSON.parse(readFileSync(join(root, "data/stoves.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "data/meta.json"), "utf8"));
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function cellHasQuery(stove, query) {
  if (String(stove.model || "").toLowerCase() === String(query).toLowerCase()) return true;
  const key = compactModelKey(query);
  if (compactModelKey(stove.model) === key) return true;
  if (modelNumberLabels(stove.model).some((label) => compactModelKey(label) === key)) return true;
  return String(stove.model || "")
    .split(/[\s,;:()/]+/)
    .some((piece) => compactModelKey(piece) === key);
}

test("lookup and compare titles and descriptions promise the tool output", () => {
  assert.ok(LOOKUP_TITLE.length <= LOOKUP_TITLE_LIMIT, LOOKUP_TITLE);
  assert.match(LOOKUP_TITLE, /epa certified wood stove/i);
  assert.match(LOOKUP_TITLE, /status/i);
  assert.match(LOOKUP_TITLE, /g\/hr/);
  assert.match(LOOKUP_TITLE, /efficiency/i);
  assert.match(LOOKUP_TITLE, /nsps/i);
  assert.ok(LOOKUP_DESCRIPTION.length >= 40 && LOOKUP_DESCRIPTION.length <= 180, LOOKUP_DESCRIPTION);
  assert.match(LOOKUP_DESCRIPTION, /certification/i);
  assert.match(LOOKUP_DESCRIPTION, /grams per hour/);
  assert.match(LOOKUP_DESCRIPTION, /2020 NSPS/);
  assert.doesNotMatch(LOOKUP_DESCRIPTION, /\d+\.\d+ grams per hour/);
  assert.equal(banned.test(`${LOOKUP_TITLE} ${LOOKUP_DESCRIPTION}`), false);

  assert.ok(COMPARE_INDEX_TITLE.length <= COMPARE_INDEX_TITLE_LIMIT, COMPARE_INDEX_TITLE);
  assert.match(COMPARE_INDEX_TITLE, /compare/i);
  assert.match(COMPARE_INDEX_TITLE, /status/i);
  assert.match(COMPARE_INDEX_TITLE, /g\/hr/);
  assert.match(COMPARE_INDEX_TITLE, /nsps/i);
  assert.ok(COMPARE_INDEX_DESCRIPTION.length >= 40 && COMPARE_INDEX_DESCRIPTION.length <= 180, COMPARE_INDEX_DESCRIPTION);
  assert.match(COMPARE_INDEX_DESCRIPTION, /certification/i);
  assert.match(COMPARE_INDEX_DESCRIPTION, /grams per hour/);
  assert.match(COMPARE_INDEX_DESCRIPTION, /2020 NSPS/);
  assert.doesNotMatch(COMPARE_INDEX_DESCRIPTION, /\d+\.\d+ grams per hour/);
  assert.equal(banned.test(`${COMPARE_INDEX_TITLE} ${COMPARE_INDEX_DESCRIPTION}`), false);
});

test("lookup and compare presets come from committed EPA rows", () => {
  const byId = new Map(stoves.map((stove) => [stove.id, stove]));
  const lookup = lookupPresets(stoves);
  assert.ok(lookup.length > 0);
  assert.equal(new Set(lookup.map((preset) => preset.query.toLowerCase())).size, lookup.length);
  for (const preset of lookup) {
    const stove = byId.get(preset.id);
    assert.ok(stove, preset.query);
    assert.equal(stove.category, "room");
    assert.equal(cellHasQuery(stove, preset.query), true, preset.query);
    assert.equal(preset.model, stove.model);
    assert.equal(preset.url, stove.url);
    assert.equal(preset.current, stove.current === true);
    assert.equal(preset.emission, stove.emission);
    assert.equal(preset.efficiency, stove.efficiency);
    assert.equal(read("data/raw/rh_all.csv").includes(stove.model) || read("data/raw/wh_all.csv").includes(stove.model), true, stove.model);
  }

  const pairs = comparePresets(stoves);
  assert.ok(pairs.length > 0);
  for (const pair of pairs) {
    const left = byId.get(pair.left.id);
    const right = byId.get(pair.right.id);
    assert.ok(left && right, pair.label);
    assert.notEqual(left.id, right.id);
    assert.equal(cellHasQuery(left, pair.leftQuery), true, pair.leftQuery);
    assert.equal(cellHasQuery(right, pair.rightQuery), true, pair.rightQuery);
  }

  const example = lookupExample(stoves);
  assert.ok(example);
  assert.equal(typeof example.firebox, "string");
  assert.equal(typeof example.heat, "string");
  assert.equal(typeof example.nsps, "string");
  assert.match(meta.snapshotDate, /^\d{4}-\d{2}-\d{2}$/);
});

test("preset pages keep a no-JS example and add no URLs", () => {
  const lookupPage = read("src/pages/lookup.astro");
  const comparePage = read("src/pages/compare/index.astro");
  assert.match(lookupPage, /id="lookup-q"/);
  assert.match(lookupPage, /data-lookup-preset/);
  assert.match(lookupPage, /id="lookup-example"/);
  assert.match(lookupPage, /<noscript>/);
  assert.match(comparePage, /id="compare-form"/);
  assert.match(comparePage, /data-compare-left/);
  assert.match(comparePage, /id="compare-example"/);
  assert.match(comparePage, /<noscript>/);
  const formAt = comparePage.indexOf('id="compare-form"');
  const presetAt = comparePage.indexOf('id="compare-presets"');
  const answerAt = comparePage.indexOf("<Answer");
  assert.ok(formAt >= 0 && presetAt > formAt && answerAt > presetAt);
  assert.doesNotMatch(lookupPage, /cfpub\.epa\.gov/);
  assert.doesNotMatch(comparePage, /cfpub\.epa\.gov/);
  assert.equal(banned.test(lookupPage), false, lookupPage.match(banned)?.[0]);
  assert.equal(banned.test(comparePage), false, comparePage.match(banned)?.[0]);

  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const hidden = new Set(noindex);
  const urls = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  const prior = urls.filter((path) => path !== "/burn-rules/");
  assert.equal(urls.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  for (const path of ["/lookup/", "/compare/", "/compare/tool/"]) {
    assert.equal(path === "/compare/tool/" ? true : urls.includes(path), true, path);
  }
  assert.equal(urls.includes("/compare/tool/"), false);
  assert.equal(urls.some((path) => path.startsWith("/lookup/") && path !== "/lookup/"), false);
  const robots = read("public/robots.txt");
  assert.match(robots, /Allow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:/);
});
