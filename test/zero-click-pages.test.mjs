import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import {
  PELLET_EMISSION_DESCRIPTION,
  PELLET_EMISSION_TITLE,
  PELLET_EMISSION_TITLE_LIMIT,
  pelletEmissionLines,
  pelletEmissionSentences,
} from "../src/lib/pellet-emission-list.js";
import { rankByEmission } from "../src/lib/lists.js";
import {
  RMH2_DESCRIPTION,
  RMH2_TITLE,
  RMH2_URL,
  heatMidpoint,
  similarCertifiedModels,
} from "../src/lib/similar-certified.js";
import { stovePageHead } from "../src/lib/stove-page-meta.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stoves = JSON.parse(readFileSync(join(root, "data/stoves.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "data/meta.json"), "utf8"));
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

test("pellet emission filters and the answer box come from the snapshot", () => {
  assert.ok(PELLET_EMISSION_TITLE.length <= PELLET_EMISSION_TITLE_LIMIT, PELLET_EMISSION_TITLE);
  assert.match(PELLET_EMISSION_TITLE, /pellet/i);
  assert.match(PELLET_EMISSION_TITLE, /g\/hr/);
  assert.match(PELLET_EMISSION_TITLE, /efficiency/i);
  assert.ok(PELLET_EMISSION_DESCRIPTION.length >= 40 && PELLET_EMISSION_DESCRIPTION.length <= 180);
  assert.match(PELLET_EMISSION_DESCRIPTION, /heat output/i);
  assert.match(PELLET_EMISSION_DESCRIPTION, /grams per hour/);
  assert.match(PELLET_EMISSION_DESCRIPTION, /HHV efficiency/);
  assert.doesNotMatch(PELLET_EMISSION_DESCRIPTION, /\d+\.\d+ grams per hour/);
  assert.equal(banned.test(`${PELLET_EMISSION_TITLE} ${PELLET_EMISSION_DESCRIPTION}`), false);

  const lines = pelletEmissionLines(stoves);
  assert.deepEqual(lines.map((stove) => stove.id), rankByEmission(stoves, "Pellet Stove").map((stove) => stove.id));
  assert.ok(lines.length > 0);
  const sentences = pelletEmissionSentences(stoves, meta.snapshotDate);
  assert.ok(sentences.length >= 1 && sentences.length <= 3);
  assert.match(sentences.join(" "), new RegExp(meta.snapshotDate));
  const lowest = Math.min(...lines.map((stove) => stove.emission));
  assert.match(sentences.join(" "), new RegExp(String(lowest)));
  assert.equal(banned.test(sentences.join(" ")), false);

  const page = read("src/pages/cleanest-burning-pellet-stoves.astro");
  assert.match(page, /HybridFinder/);
  assert.match(page, /idPrefix="pellet-emission"/);
  assert.match(page, /<Answer sentences=\{sentences\} \/>/);
  assert.doesNotMatch(page, /cfpub\.epa\.gov/);
});

test("RMH-2 similar models and title come from the snapshot comparison", () => {
  const rmh = stoves.find((stove) => stove.url === RMH2_URL);
  assert.ok(rmh);
  const similar = similarCertifiedModels(rmh, stoves);
  assert.ok(similar.length > 0);
  const origin = heatMidpoint(rmh);
  assert.ok(origin != null);
  let previous = -1;
  for (const item of similar) {
    assert.equal(item.current, true);
    assert.equal(item.category, rmh.category);
    assert.equal(item.type, rmh.type);
    assert.notEqual(item.id, rmh.id);
    const diff = Math.abs(heatMidpoint(item) - origin);
    assert.ok(diff >= previous);
    previous = diff;
    assert.equal(stoves.some((stove) => stove.id === item.id), true);
  }
  const head = stovePageHead(rmh, stoves, meta.snapshotDate);
  assert.equal(head.title, RMH2_TITLE);
  assert.equal(head.description, RMH2_DESCRIPTION);
  assert.ok(head.description.length >= 40 && head.description.length <= 180);
  assert.match(head.title, /similar certified models/i);
  assert.doesNotMatch(head.description, /\d+\.\d+ grams per hour/);
  assert.equal(banned.test(`${head.title} ${head.description}`), false);

  const page = read("src/pages/stoves/[manufacturer]/[model].astro");
  assert.match(page, /similarCertifiedModels/);
  assert.match(page, /id="similar-certified-table"/);
  assert.match(page, /Similar certified models/);
  assert.doesNotMatch(page, /cfpub\.epa\.gov/);
});

test("zero-click page updates add no URLs and leave sitemap membership unchanged", () => {
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const hidden = new Set(noindex);
  const urls = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  const prior = urls.filter((path) => path !== "/burn-rules/");
  assert.equal(urls.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  assert.equal(urls.includes("/cleanest-burning-pellet-stoves/"), true);
  assert.equal(urls.includes(RMH2_URL), true);
  const robots = read("public/robots.txt");
  assert.match(robots, /Allow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:/);
});
