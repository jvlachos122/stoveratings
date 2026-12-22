import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { currentInsertRows } from "../src/lib/insert-finder.js";
import { hybridBandCounts, hybridCutoffSentence, hybridSentences } from "../src/lib/hybrid-wood.js";
import { nonCatalyticBandCounts, nonCatalyticSentences } from "../src/lib/non-catalytic-wood.js";
import { pelletFireboxListed, pelletListSentences, pelletModelLines } from "../src/lib/pellet-list.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";
import { bandCounts, cutoffSentence, hasListedFirebox, sizeBand } from "../src/lib/size-bands.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stoves = JSON.parse(readFileSync(join(root, "data/stoves.json"), "utf8"));
const brands = JSON.parse(readFileSync(join(root, "data/brands.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "data/meta.json"), "utf8"));
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

test("insert and pellet bands follow the shared firebox cut-offs", () => {
  const brandBySlug = new Map(brands.map((brand) => [brand.slug, brand]));
  const rows = currentInsertRows(stoves, brandBySlug);
  const items = rows.map((row) => row.test);
  const counts = bandCounts(items);
  assert.equal(counts.total, items.length);
  assert.equal(counts.small + counts.mid + counts.large + counts.not_listed, counts.total);
  for (const item of items) {
    const band = sizeBand(item);
    assert.equal(["small", "mid", "large", "not_listed"].includes(band), true);
    if (item.fireboxStatus !== "listed") assert.equal(band, "not_listed");
  }
  assert.equal(cutoffSentence(), hybridCutoffSentence());
  assert.deepEqual(hybridBandCounts(stoves), bandCounts(stoves.filter((stove) => stove.current && stove.category === "room" && stove.type === "Wood Stove" && stove.subtype === "Hybrid")));
  const hybridText = hybridSentences(stoves, meta.snapshotDate).join(" ");
  assert.equal(banned.test(hybridText), false);

  const pellets = pelletModelLines(stoves);
  const listed = pellets.filter((stove) => hasListedFirebox([stove])).length;
  assert.equal(pelletFireboxListed(stoves), listed > 0);
  const sentences = pelletListSentences(stoves, meta.snapshotDate);
  assert.ok(sentences.length >= 1 && sentences.length <= 2);
  assert.match(sentences.join(" "), new RegExp(meta.snapshotDate));
  assert.match(sentences.at(-1), /^Source: EPA Certified Wood Heater Database, snapshot /);
  if (!listed) {
    assert.match(sentences[0], /no small, mid, or large band/);
    assert.match(sentences[0], /no firebox filter/);
    assert.doesNotMatch(sentences[0], /\d+(\.\d+)? cubic feet/);
  } else {
    const counts = bandCounts(pellets);
    assert.match(sentences[0], new RegExp(String(counts.small)));
    assert.match(sentences[0], new RegExp(String(counts.mid)));
    assert.match(sentences[0], new RegExp(String(counts.large)));
  }
  assert.equal(banned.test(sentences.join(" ")), false);
  const pelletPage = read("src/pages/pellet-stoves.astro");
  assert.match(pelletPage, /title="Pellet stoves"/);
  assert.match(pelletPage, /<h1>Pellet stoves<\/h1>/);
  assert.match(pelletPage, /idPrefix="pellet"/);
  assert.match(pelletPage, /showSize=\{listedFirebox\}/);
  assert.doesNotMatch(pelletPage, /searchParams|URLSearchParams/);
  assert.doesNotMatch(pelletPage, /showEmission/);
  const hybridPage = read("src/pages/hybrid-wood-stoves.astro");
  assert.doesNotMatch(hybridPage, /showEmission/);
  const insertPage = read("src/pages/wood-stove-inserts.astro");
  assert.match(insertPage, /InsertFinder/);
  assert.doesNotMatch(insertPage, /non-catalytic-finder/);

  const nonCatalytic = stoves.filter((stove) => stove.current && stove.category === "room" && stove.type === "Wood Stove" && stove.subtype === "Non-Catalytic Stove");
  assert.deepEqual(nonCatalyticBandCounts(stoves), bandCounts(nonCatalytic));
  const nonCatalyticText = nonCatalyticSentences(stoves, meta.snapshotDate);
  assert.ok(nonCatalyticText.length >= 1 && nonCatalyticText.length <= 3);
  assert.match(nonCatalyticText.join(" "), new RegExp(meta.snapshotDate));
  assert.equal(banned.test(nonCatalyticText.join(" ")), false);
  const nonCatalyticPage = read("src/pages/non-catalytic-wood-stoves.astro");
  assert.match(nonCatalyticPage, /title="Non-catalytic wood stoves"/);
  assert.match(nonCatalyticPage, /idPrefix="non-catalytic"/);
  assert.match(nonCatalyticPage, /showEmission=\{flags.emission\}/);
  assert.doesNotMatch(nonCatalyticPage, /searchParams|URLSearchParams/);
});

test("list filters add no URLs and leave sitemap membership unchanged", () => {
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const hidden = new Set(noindex);
  const urls = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  const prior = urls.filter((path) => path !== "/burn-rules/");
  assert.equal(urls.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  for (const path of ["/hybrid-wood-stoves/", "/wood-stove-inserts/", "/pellet-stoves/", "/non-catalytic-wood-stoves/", "/lookup/"]) {
    assert.equal(urls.includes(path), true, path);
    assert.equal(urls.some((item) => item.startsWith(path) && item !== path), false, path);
  }
  const robots = read("public/robots.txt");
  assert.match(robots, /Allow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:/);
});
