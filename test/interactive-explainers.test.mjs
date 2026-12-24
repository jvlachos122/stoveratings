import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import {
  FIREWOOD_DESCRIPTION,
  FIREWOOD_EXAMPLE_CORDS,
  FIREWOOD_TITLE,
  FIREWOOD_TITLE_LIMIT,
  cordBtu,
  firewoodExample,
  firewoodRows,
} from "../src/lib/firewood-chart.js";
import {
  PRE2020_DESCRIPTION,
  PRE2020_TITLE,
  PRE2020_TITLE_LIMIT,
  pre2020Example,
  pre2020RowView,
  previousRoomLines,
} from "../src/lib/pre2020-lookup.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stoves = JSON.parse(readFileSync(join(root, "data/stoves.json"), "utf8"));
const firewood = JSON.parse(readFileSync(join(root, "data/firewood.json"), "utf8"));
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

test("pre-2020 lookup titles, rows, and the worked example come from the snapshot", () => {
  assert.ok(PRE2020_TITLE.length <= PRE2020_TITLE_LIMIT, PRE2020_TITLE);
  assert.match(PRE2020_TITLE, /certified before 2020/i);
  assert.match(PRE2020_TITLE, /lookup/i);
  assert.match(PRE2020_TITLE, /g\/hr/);
  assert.match(PRE2020_TITLE, /nsps/i);
  assert.ok(PRE2020_DESCRIPTION.length >= 40 && PRE2020_DESCRIPTION.length <= 180, PRE2020_DESCRIPTION);
  assert.match(PRE2020_DESCRIPTION, /previously certified/i);
  assert.match(PRE2020_DESCRIPTION, /grams per hour/);
  assert.match(PRE2020_DESCRIPTION, /2020 NSPS/);
  assert.doesNotMatch(PRE2020_DESCRIPTION, /\d+\.\d+ grams per hour/);
  assert.equal(banned.test(`${PRE2020_TITLE} ${PRE2020_DESCRIPTION}`), false);

  const lines = previousRoomLines(stoves);
  assert.ok(lines.length > 0);
  assert.equal(lines.every((stove) => stove.current !== true && stove.category === "room"), true);
  const example = pre2020Example(stoves);
  assert.ok(example);
  assert.equal(example.current, false);
  const view = pre2020RowView(example);
  assert.equal(view.status, "Previously certified");
  assert.equal(view.url, example.url);
  if (example.emission == null) assert.equal(view.emission, "Not listed");
  else assert.match(view.emission, new RegExp(String(example.emission)));
  const raw = `${read("data/raw/rh_all.csv")}\n${read("data/raw/wh_all.csv")}`;
  assert.equal(raw.includes(example.model), true, example.model);

  const page = read("src/pages/certified-before-2020.astro");
  assert.match(page, /id="pre2020-q"/);
  assert.match(page, /id="pre2020-table"/);
  assert.match(page, /id="pre2020-example"/);
  assert.match(page, /<noscript>/);
  assert.match(page, /previousRoomLines/);
  assert.equal(page.includes(`"${example.model}"`), false);
  assert.doesNotMatch(page, /cfpub\.epa\.gov/);
});

test("firewood table and cord calculator use only committed species rows", () => {
  assert.ok(FIREWOOD_TITLE.length <= FIREWOOD_TITLE_LIMIT, FIREWOOD_TITLE);
  assert.match(FIREWOOD_TITLE, /firewood/i);
  assert.match(FIREWOOD_TITLE, /btu/i);
  assert.match(FIREWOOD_TITLE, /cord/i);
  assert.ok(FIREWOOD_DESCRIPTION.length >= 40 && FIREWOOD_DESCRIPTION.length <= 180, FIREWOOD_DESCRIPTION);
  assert.match(FIREWOOD_DESCRIPTION, /sort and filter/i);
  assert.match(FIREWOOD_DESCRIPTION, /cords to million BTU/i);
  assert.match(FIREWOOD_DESCRIPTION, /efficiency/i);
  assert.doesNotMatch(FIREWOOD_DESCRIPTION, /\d+(\.\d+)? million BTU/);
  assert.equal(banned.test(`${FIREWOOD_TITLE} ${FIREWOOD_DESCRIPTION}`), false);

  const rows = firewoodRows(firewood);
  assert.equal(rows.length, firewood.length);
  assert.ok(rows.length > 0);
  for (const row of rows) {
    const source = firewood.find((item) => item.species === row.species);
    assert.ok(source, row.species);
    assert.equal(row.btuLow, source.btuLow);
    assert.equal(row.btuHigh, source.btuHigh);
    assert.equal(read("data/firewood.csv").includes(row.species), true, row.species);
  }
  const example = firewoodExample(firewood);
  assert.ok(example);
  const result = cordBtu(example, FIREWOOD_EXAMPLE_CORDS, null);
  assert.equal(result.totalLow, example.btuLow * FIREWOOD_EXAMPLE_CORDS);
  assert.equal(result.totalHigh, example.btuHigh * FIREWOOD_EXAMPLE_CORDS);
  const half = cordBtu(example, 0.5, 80);
  assert.equal(half.totalLow, example.btuLow * 0.5);
  assert.equal(half.usable.low, example.btuLow * 0.5 * 0.8);
  assert.equal(cordBtu(example, 1, 0).usable, null);

  const page = read("src/pages/firewood-btu-chart.astro");
  assert.match(page, /id="cord-form"/);
  assert.match(page, /id="firewood-table"/);
  assert.match(page, /id="firewood-search"/);
  assert.match(page, /id="firewood-example"/);
  assert.match(page, /<noscript>/);
  assert.match(page, /no hardwood or softwood column/);
  assert.match(page, /path="\/firewood-btu-chart\/"/);
  assert.doesNotMatch(page, /cfpub\.epa\.gov/);
});

test("interactive explainer pages add no URLs and leave sitemap membership unchanged", () => {
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const hidden = new Set(noindex);
  const urls = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  const prior = urls.filter((path) => path !== "/burn-rules/");
  assert.equal(urls.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  for (const path of ["/certified-before-2020/", "/firewood-btu-chart/"]) {
    assert.equal(urls.includes(path), true, path);
    assert.equal(urls.some((item) => item.startsWith(path) && item !== path), false, path);
  }
  const robots = read("public/robots.txt");
  assert.match(robots, /Allow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:/);
});
