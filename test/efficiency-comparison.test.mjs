import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { homeSentences } from "../src/lib/answers.js";
import {
  COMPARISON_NOTE,
  EFFICIENCY_COMPARISON_CAPTION,
  NOT_LISTED,
  comparisonAnswer,
  comparisonCategories,
  comparisonSentence,
  comparisonSource,
  efficiencyCell,
  efficiencyComparison,
  emissionCell,
  modelsCell,
} from "../src/lib/efficiency-comparison.js";
import { metaDescription } from "../src/lib/format.js";
import { pelletStoves, woodSubtype } from "../src/lib/lists.js";
import {
  buildModelNumberIndex,
  hydrateModelNumberIndex,
  modelNumberLabels,
  resolveModelNumberQuery,
} from "../src/lib/model-number-aliases.js";
import { buildSitemapLastmods, buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";
import { median as listedMedian } from "../src/lib/subtype-explain.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stoves = JSON.parse(readFileSync(join(root, "data/stoves.json"), "utf8"));
const brands = JSON.parse(readFileSync(join(root, "data/brands.json"), "utf8"));
const stats = JSON.parse(readFileSync(join(root, "data/stats.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "data/meta.json"), "utf8"));
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const BASE = "2026-01-01T00:00:00Z";
const PAGE_COMMIT = "2026-12-02T15:00:00Z";
const banned = /\b(best|recommend\w*|prices?|msrp)\b/i;

class FallbackDates extends Map {
  constructor(fallback, entries) {
    super(entries);
    this.fallback = fallback;
  }

  get(key) {
    return super.has(key) ? super.get(key) : this.fallback;
  }
}

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function changedPaths(before, after) {
  const changed = [];
  for (const [path, date] of after) {
    if (before.get(path) !== date) changed.push(path);
  }
  for (const path of before.keys()) {
    if (!after.has(path)) changed.push(path);
  }
  return changed.sort();
}

function pageFile(href) {
  const rel = href.replace(/^\//, "").replace(/\/$/, "");
  return join(root, "src/pages", `${rel}.astro`);
}

function listedNumbers(lines, key, predicate) {
  const values = [];
  for (const stove of lines) {
    if (predicate && !predicate(stove)) continue;
    const value = stove[key];
    if (value == null || Number.isNaN(Number(value))) continue;
    values.push(Number(value));
  }
  return values;
}

function expectedFrom(lines) {
  const efficiencies = listedNumbers(lines, "efficiency");
  const emissions = listedNumbers(lines, "emission", (stove) => stove.emissionUnit === "g/hr");
  return {
    models: lines.length,
    medianEfficiency: listedMedian(efficiencies),
    highestEfficiency: efficiencies.length ? Math.max(...efficiencies) : null,
    lowestEmission: emissions.length ? Math.min(...emissions) : null,
    efficiencyN: efficiencies.length,
    emissionN: emissions.length,
  };
}

const groups = [
  { id: "catalytic", lines: woodSubtype(stoves, "Catalytic Stove").current },
  { id: "non-catalytic", lines: woodSubtype(stoves, "Non-Catalytic Stove").current },
  { id: "hybrid", lines: woodSubtype(stoves, "Hybrid").current },
  { id: "pellet", lines: pelletStoves(stoves).current },
];

test("the comparison rows are the currently certified model lines on the linked lists", () => {
  const rows = efficiencyComparison(stoves);
  const present = groups.filter((group) => group.lines.length > 0);
  assert.deepEqual(rows.map((row) => row.id), present.map((group) => group.id));
  assert.ok(rows.length > 0);
  const categories = new Map(comparisonCategories().map((category) => [category.id, category]));
  for (const group of present) {
    const row = rows.find((item) => item.id === group.id);
    const category = categories.get(group.id);
    const expected = expectedFrom(group.lines);
    assert.equal(row.label, category.label);
    assert.equal(row.phrase, category.phrase);
    assert.equal(row.href, category.href);
    assert.equal(row.models, expected.models);
    assert.equal(row.models > 0, true);
    assert.equal(row.medianEfficiency, expected.medianEfficiency);
    assert.equal(row.highestEfficiency, expected.highestEfficiency);
    assert.equal(row.lowestEmission, expected.lowestEmission);
    assert.equal(row.efficiencyN, expected.efficiencyN);
    assert.equal(row.emissionN, expected.emissionN);
    assert.equal(modelsCell(row.models), row.models.toLocaleString("en-US"));
    assert.equal(efficiencyCell(row.medianEfficiency) === NOT_LISTED, row.medianEfficiency == null);
    assert.equal(efficiencyCell(row.highestEfficiency) === NOT_LISTED, row.highestEfficiency == null);
    assert.equal(emissionCell(row.lowestEmission) === NOT_LISTED, row.lowestEmission == null);
    if (row.medianEfficiency != null) assert.match(efficiencyCell(row.medianEfficiency), /%$/);
    if (row.lowestEmission != null) assert.match(emissionCell(row.lowestEmission), / g\/hr$/);
  }
  for (const group of groups) {
    if (group.lines.length) continue;
    assert.equal(rows.some((row) => row.id === group.id), false);
  }
});

test("each comparison link is an existing list page and no other URL", () => {
  const allowed = new Set(comparisonCategories().map((category) => category.href));
  const rows = efficiencyComparison(stoves);
  assert.equal(allowed.size, 4);
  for (const href of allowed) {
    assert.equal(existsSync(pageFile(href)), true, href);
    assert.equal(href.endsWith("/"), true);
  }
  for (const row of rows) {
    assert.equal(allowed.has(row.href), true, row.href);
    assert.equal(existsSync(pageFile(row.href)), true, row.href);
  }
  const home = read("src/pages/index.astro");
  const component = read("src/components/EfficiencyComparison.astro");
  assert.match(component, /href=\{row\.href\}/);
  assert.doesNotMatch(home, /href="\/wood-stove-efficiency/);
  assert.doesNotMatch(component, /href="\/wood-stove-efficiency/);
});

test("a blank figure is not listed, a listed zero is kept, and an empty group is omitted", () => {
  const rows = efficiencyComparison([
    {
      current: true,
      category: "room",
      type: "Wood Stove",
      subtype: "Catalytic Stove",
      efficiency: null,
      emission: null,
      emissionUnit: "g/hr",
    },
    {
      current: true,
      category: "room",
      type: "Wood Stove",
      subtype: "Catalytic Stove",
      efficiency: 0,
      emission: 0,
      emissionUnit: "g/hr",
    },
    {
      current: true,
      category: "room",
      type: "Wood Stove",
      subtype: "Catalytic Stove",
      efficiency: 80,
      emission: 1.5,
      emissionUnit: "lb/mmBTU",
    },
    {
      current: false,
      category: "room",
      type: "Wood Stove",
      subtype: "Hybrid",
      efficiency: 90,
      emission: 0.1,
      emissionUnit: "g/hr",
    },
    {
      current: true,
      category: "room",
      type: "Pellet Stove",
      subtype: "Hybrid",
      efficiency: 70,
      emission: 0.4,
      emissionUnit: "g/hr",
    },
    {
      current: true,
      category: "room",
      type: "Pellet Stove",
      subtype: "Non-Catalytic Stove",
      efficiency: 80,
      emission: 0.2,
      emissionUnit: "g/hr",
    },
  ]);
  assert.deepEqual(rows.map((row) => row.id), ["catalytic", "pellet"]);
  assert.equal(rows[0].models, 3);
  assert.equal(rows[0].medianEfficiency, 40);
  assert.equal(rows[0].highestEfficiency, 80);
  assert.equal(rows[0].lowestEmission, 0);
  assert.equal(rows[0].efficiencyN, 2);
  assert.equal(rows[0].emissionN, 1);
  assert.equal(efficiencyCell(null), NOT_LISTED);
  assert.equal(emissionCell(null), NOT_LISTED);
  assert.equal(NOT_LISTED, "not listed");
  assert.equal(rows[1].models, 2);
  assert.equal(rows[1].medianEfficiency, 75);
  assert.equal(rows[1].highestEfficiency, 80);
  assert.equal(rows[1].lowestEmission, 0.2);
  assert.equal(comparisonSentence([]).includes(NOT_LISTED), false);
  assert.match(comparisonSentence([]), /no currently certified/);
});

test("the home title, H1, and meta description stay on the existing sentences", () => {
  const home = read("src/pages/index.astro");
  const sentences = homeSentences(stats);
  assert.match(home, /title="StoveRatings: EPA test numbers for certified wood and pellet stoves"/);
  assert.match(home, /<h1>EPA test numbers for certified wood and pellet stoves<\/h1>/);
  assert.match(home, /const sentences = homeSentences\(catalog\.stats\)/);
  assert.match(home, /const description = metaDescription\(sentences\)/);
  assert.doesNotMatch(home, /metaDescription\(answer\)/);
  assert.equal(EFFICIENCY_COMPARISON_CAPTION, "Wood stove efficiency ratings comparison");
  assert.match(home, /caption=\{EFFICIENCY_COMPARISON_CAPTION\}/);
  assert.doesNotMatch(home, /<h1>[^<]*efficiency ratings comparison/i);
  assert.doesNotMatch(home, /title="[^"]*efficiency ratings comparison/i);
  const description = metaDescription(sentences);
  assert.equal(description, metaDescription(homeSentences(stats)));
  assert.equal(description.includes(EFFICIENCY_COMPARISON_CAPTION), false);
  const rows = efficiencyComparison(stoves);
  const answer = comparisonAnswer(sentences, rows);
  assert.equal(answer.at(-1), sentences.at(-1));
  assert.equal(answer.at(-1).startsWith("Source:"), true);
  assert.equal(answer.includes(comparisonSentence(rows)), true);
  assert.equal(metaDescription(sentences), description);
  const source = comparisonSource(meta.snapshotDate);
  assert.match(source, /EPA Certified Wood Heater Database/);
  assert.match(source, /committed snapshot/);
  assert.match(source, new RegExp(meta.snapshotDate));
  const sentence = comparisonSentence(rows);
  for (const row of rows) {
    if (row.medianEfficiency == null) assert.match(sentence, new RegExp(`${NOT_LISTED} for ${row.phrase}`));
    else {
      const number = String(Number(Number(row.medianEfficiency).toFixed(2)));
      assert.match(sentence, new RegExp(`${number} percent for ${row.phrase}`));
    }
  }
});

test("comparison copy has no price or ranking pitch, and the caption carries the query", () => {
  const lib = read("src/lib/efficiency-comparison.js");
  const component = read("src/components/EfficiencyComparison.astro");
  const home = read("src/pages/index.astro");
  const copy = [
    lib,
    component,
    COMPARISON_NOTE,
    EFFICIENCY_COMPARISON_CAPTION,
    comparisonSentence(efficiencyComparison(stoves)),
    comparisonSource(meta.snapshotDate),
  ].join("\n");
  assert.equal(banned.test(copy), false);
  assert.match(copy, /Wood stove efficiency ratings comparison/);
  assert.match(component, /<caption>\{caption\}<\/caption>/);
  assert.match(component, /id="efficiency-comparison"/);
  assert.doesNotMatch(copy, /cfpub\.epa\.gov/);
  assert.doesNotMatch(copy, /Product|Review|AggregateRating/);
  assert.doesNotMatch(lib, /affiliate|sponsored/i);
  assert.match(home, /<EfficiencyComparison/);
  assert.match(home, /comparisonSource\(catalog\.meta\.snapshotDate\)/);
  assert.doesNotMatch(home, /noindex|rel="canonical"/);
});

test("sitemap membership is unchanged and the comparison moves only the home URL", () => {
  const hidden = new Set(noindex);
  const urls = [...buildSitemapLastmods().keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  const prior = urls.filter((path) => path !== "/burn-rules/");
  assert.equal(urls.length, prior.length + 1);
  assert.equal(
    createHash("sha256").update(prior.join("\n")).digest("hex"),
    SITEMAP_URL_HASH_BEFORE_BURN_RULES,
  );
  for (const href of comparisonCategories().map((category) => category.href)) {
    assert.equal(urls.includes(href), true, href);
  }
  const baseline = buildSitemapLastmodsFromDates(new FallbackDates(BASE));
  const edited = buildSitemapLastmodsFromDates(new FallbackDates(BASE, [
    ["src/lib/efficiency-comparison.js", PAGE_COMMIT],
    ["src/components/EfficiencyComparison.astro", PAGE_COMMIT],
    ["src/pages/index.astro", PAGE_COMMIT],
  ]));
  assert.deepEqual(changedPaths(baseline, edited), ["/"]);
});

test("45100 is a model alias only when a model cell already prints it", () => {
  const index = hydrateModelNumberIndex(buildModelNumberIndex(stoves, brands));
  const result = resolveModelNumberQuery(index, "45100");
  const token = /(?<![0-9])45100(?![0-9])/;
  const expected = stoves.filter((stove) => token.test(String(stove.model || "")));
  assert.deepEqual(
    result.matches.map((match) => match.id).sort(),
    expected.map((stove) => stove.id).sort(),
  );
  for (const stove of stoves) {
    const spartherm = /spartherm/i.test(stove.manufacturer || "") || /spartherm/i.test(stove.model || "");
    const inCell = token.test(String(stove.model || ""));
    if (!inCell) assert.equal(modelNumberLabels(stove.model).includes("45100"), false, stove.id);
    if (spartherm && !inCell) {
      assert.equal(result.matches.some((match) => match.id === stove.id), false, stove.id);
    }
  }
  const lib = read("src/lib/model-number-aliases.js");
  assert.doesNotMatch(lib, /45100/);
  const lookup = read("src/pages/lookup.astro");
  assert.doesNotMatch(lookup, /45100/);
});
