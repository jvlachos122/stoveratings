import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { brandHubAnswer, brandHubComparisons, brandHubH1, brandHubTitle } from "../src/lib/brand-hub-facts.js";
import { brandHubRowView, brandHubRows, brandShowsManufacturer, brandTypeLabel } from "../src/lib/brand-hub-table.js";
import { EFFICIENCY_H1, EFFICIENCY_TITLE_LIMIT, efficiencyFinderSentences, efficiencyListTitle } from "../src/lib/efficiency-finder.js";
import { EMISSION_H1, EMISSION_TITLE_LIMIT, emissionFinderSentences, emissionListTitle, emissionRows } from "../src/lib/emission-finder.js";
import { INSERT_H1, INSERT_TITLE_LIMIT, insertFinderSentences, insertListTitle } from "../src/lib/insert-finder.js";
import { LOOKUP_H1, LOOKUP_TITLE, LOOKUP_TITLE_LIMIT, lookupCountSentence } from "../src/lib/lookup-copy.js";
import { PELLET_INSERT_H1, PELLET_INSERT_TITLE_LIMIT, pelletInsertSentences, pelletInsertTitle } from "../src/lib/pellet-insert-copy.js";
import { SMALL_WOOD_H1, SMALL_WOOD_TITLE_LIMIT, TINY_HOUSE_H2, smallWoodLead, smallWoodTitle, tinyHouseParagraph } from "../src/lib/small-wood-page.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const banned = /\b(best|recommend\w*|price)\b/i;

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function readJson(path) {
  return JSON.parse(read(path));
}

const stoves = readJson("data/stoves.json");
const brands = readJson("data/brands.json");
const snapshotDate = readJson("data/meta.json").snapshotDate;

function linesFor(slug) {
  return stoves.filter((stove) => stove.brandSlugs.includes(slug));
}

function quoted(source, name) {
  const match = source.match(new RegExp(`const ${name} = "([^"]+)"`));
  assert.ok(match, name);
  return match[1];
}

test("retargeted titles stay within 65 characters, stay unique, and carry the target phrase", () => {
  const pages = [
    {
      path: "/most-efficient-wood-stoves/",
      title: efficiencyListTitle(stoves),
      h1: EFFICIENCY_H1,
      phrase: /high efficiency wood stoves/i,
      limit: EFFICIENCY_TITLE_LIMIT,
    },
    {
      path: "/small-wood-stoves/",
      title: smallWoodTitle(stoves),
      h1: SMALL_WOOD_H1,
      phrase: /small wood stoves/i,
      limit: SMALL_WOOD_TITLE_LIMIT,
    },
    {
      path: "/wood-stove-inserts/",
      title: insertListTitle(stoves),
      h1: INSERT_H1,
      phrase: /wood stove inserts/i,
      limit: INSERT_TITLE_LIMIT,
    },
    {
      path: "/pellet-stove-inserts/",
      title: pelletInsertTitle(stoves.filter((stove) => stove.insertFlag && stove.type === "Pellet Stove" && stove.current)),
      h1: PELLET_INSERT_H1,
      phrase: /pellet stove inserts/i,
      limit: PELLET_INSERT_TITLE_LIMIT,
    },
    {
      path: "/cleanest-burning-wood-stoves/",
      title: emissionListTitle(emissionRows(stoves)),
      h1: EMISSION_H1,
      phrase: /cleanest-burning wood stoves/i,
      limit: EMISSION_TITLE_LIMIT,
    },
    {
      path: "/lookup/",
      title: LOOKUP_TITLE,
      h1: LOOKUP_H1,
      phrase: /epa certified wood stove/i,
      limit: LOOKUP_TITLE_LIMIT,
    },
  ];
  const catalytic = read("src/pages/catalytic-vs-non-catalytic.astro");
  pages.push({
    path: "/catalytic-vs-non-catalytic/",
    title: quoted(catalytic, "compareTitle"),
    h1: quoted(catalytic, "compareH1"),
    phrase: /catalytic vs non-catalytic/i,
    limit: 65,
  });
  const titles = new Set();
  for (const page of pages) {
    assert.ok(page.title.length <= page.limit, `${page.path} ${page.title.length}: ${page.title}`);
    assert.ok(page.title.length <= 65, page.path);
    assert.match(page.title, page.phrase, page.title);
    if (page.path !== "/lookup/") assert.match(page.h1, page.phrase, page.h1);
    else assert.equal(page.h1, "Is my stove EPA certified?");
    assert.equal(titles.has(page.title), false, page.title);
    titles.add(page.title);
  }
  assert.match(efficiencyFinderSentences(stoves, snapshotDate).join(" "), /most efficient wood stove/i);
  assert.match(efficiencyFinderSentences(stoves, snapshotDate).join(" "), /at or above 80 percent/);
  assert.match(emissionFinderSentences(stoves, snapshotDate).join(" "), /cleanest-burning wood stoves/i);
  assert.match(read("src/pages/cleanest-burning-wood-stoves.astro"), /href="\/most-efficient-wood-stoves\/"/);
  assert.match(smallWoodLead(stoves, snapshotDate), /small wood stoves/i);
  assert.equal(TINY_HOUSE_H2, "Wood stoves for tiny houses and small spaces");
  assert.match(read("src/pages/small-wood-stoves.astro"), /TINY_HOUSE_H2/);
  assert.match(insertFinderSentences(stoves, snapshotDate)[0], /^Wood stove inserts:/);
  assert.match(pelletInsertSentences({ current: [], previous: [] }, snapshotDate)[0], /^Pellet stove inserts:/);
  assert.match(lookupCountSentence(stoves), /currently certified wood-stove/);
  assert.match(lookupCountSentence(stoves), /currently certified pellet-stove/);
  const home = read("src/pages/index.astro");
  assert.match(home, /title="StoveRatings: EPA test numbers for certified wood and pellet stoves"/);
});

test("list pages point at the comparison with the exact anchor and keep the non-catalytic list title", () => {
  for (const path of [
    "src/pages/non-catalytic-wood-stoves.astro",
    "src/pages/catalytic-wood-stoves.astro",
    "src/pages/hybrid-wood-stoves.astro",
  ]) {
    const page = read(path);
    assert.match(page, /<a class="button" href="\/catalytic-vs-non-catalytic\/">Catalytic vs non-catalytic: compared<\/a>/);
  }
  const list = read("src/pages/non-catalytic-wood-stoves.astro");
  assert.match(list, /title="Non-catalytic wood stoves"/);
  assert.match(list, /<h1>Non-catalytic wood stoves<\/h1>/);
  assert.doesNotMatch(list, /<h1>[^<]*vs catalytic/i);
  assert.doesNotMatch(list, /title="[^"]*vs catalytic/i);
});

test("brand tables keep one row per model line and show the manufacturer when a model is listed twice", () => {
  const titles = new Set();
  for (const brand of brands) {
    const lines = linesFor(brand.slug);
    const title = brandHubTitle(brand, lines);
    assert.ok(title.length <= 65, `${brand.slug} ${title.length}: ${title}`);
    assert.equal(titles.has(title), false, title);
    titles.add(title);
    const rows = brandHubRows(lines);
    assert.equal(rows.length, lines.length, brand.slug);
    const ids = rows.map((row) => row.stove.id);
    assert.equal(new Set(ids).size, ids.length, brand.slug);
    const showManufacturer = brandShowsManufacturer(lines);
    for (const row of rows) {
      const view = brandHubRowView(row, true);
      assert.equal(view.modelUrl, row.stove.url, brand.slug);
      assert.equal(view.certifiedDate, "Not listed", brand.slug);
      assert.equal(view.typeLabel, brandTypeLabel(row.stove));
      if (showManufacturer) assert.ok(view.manufacturer, brand.slug);
    }
    const current = rows.filter((row) => row.stove.current).length;
    const previous = rows.length - current;
    assert.equal(current, lines.filter((stove) => stove.current).length);
    assert.equal(previous, lines.filter((stove) => !stove.current).length);
  }
  assert.equal(brandShowsManufacturer(linesFor("vermont-castings")), true);
  assert.equal(brandShowsManufacturer(linesFor("blaze-king")), false);
  const hht = brands.find((brand) => brand.slug === "hearth-and-home-technologies");
  assert.match(brandHubH1(hht, linesFor(hht.slug)), /wood and pellet stoves/);
  const duplicated = [
    {
      id: "alpha-same",
      model: "Same Name",
      manufacturer: "Alpha Metals",
      url: "/stoves/alpha/same/",
      current: true,
      type: "Wood Stove",
      subtype: "Catalytic Stove",
      emission: 1,
      emissionUnit: "g/hr",
      efficiency: 70,
    },
    {
      id: "beta-same",
      model: "Same Name",
      manufacturer: "Beta Metals",
      url: "/stoves/beta/same/",
      current: true,
      type: "Wood Stove",
      subtype: "Non-Catalytic Stove",
      emission: 2,
      emissionUnit: "g/hr",
      efficiency: 60,
    },
  ];
  assert.equal(brandShowsManufacturer(duplicated), true);
  const kept = brandHubRows(duplicated);
  assert.equal(kept.length, 2);
  assert.deepEqual(kept.map((row) => row.stove.id).sort(), ["alpha-same", "beta-same"]);
});

test("new query copy does not use best, recommend, or price", () => {
  const chunks = [
    efficiencyFinderSentences(stoves, snapshotDate).join(" "),
    efficiencyListTitle(stoves),
    EFFICIENCY_H1,
    emissionFinderSentences(stoves, snapshotDate).join(" "),
    emissionListTitle(emissionRows(stoves)),
    EMISSION_H1,
    insertFinderSentences(stoves, snapshotDate).join(" "),
    insertListTitle(stoves),
    pelletInsertSentences({ current: stoves.filter((stove) => stove.current && stove.insertFlag && stove.type === "Pellet Stove"), previous: [] }, snapshotDate).join(" "),
    pelletInsertTitle(stoves.filter((stove) => stove.current && stove.insertFlag && stove.type === "Pellet Stove")),
    smallWoodLead(stoves, snapshotDate),
    smallWoodTitle(stoves),
    tinyHouseParagraph(stoves),
    TINY_HOUSE_H2,
    lookupCountSentence(stoves),
    LOOKUP_TITLE,
    LOOKUP_H1,
  ];
  for (const slug of ["blaze-king", "vermont-castings", "hearth-and-home-technologies"]) {
    const brand = brands.find((item) => item.slug === slug);
    const lines = linesFor(slug);
    chunks.push(brandHubTitle(brand, lines), brandHubH1(brand, lines), brandHubAnswer(brand, lines, snapshotDate).join(" "), brandHubComparisons(lines, stoves).join(" "));
  }
  const pages = [
    "src/pages/most-efficient-wood-stoves.astro",
    "src/pages/small-wood-stoves.astro",
    "src/pages/wood-stove-inserts.astro",
    "src/pages/pellet-stove-inserts.astro",
    "src/pages/cleanest-burning-wood-stoves.astro",
    "src/pages/catalytic-vs-non-catalytic.astro",
    "src/pages/non-catalytic-wood-stoves.astro",
    "src/pages/catalytic-wood-stoves.astro",
    "src/pages/hybrid-wood-stoves.astro",
    "src/pages/lookup.astro",
    "src/pages/brands/[brand].astro",
    "src/lib/small-wood-page.js",
    "src/lib/pellet-insert-copy.js",
    "src/lib/lookup-copy.js",
  ];
  for (const path of pages) chunks.push(read(path));
  for (const chunk of chunks) assert.equal(banned.test(chunk), false, chunk.match(banned)?.[0]);
  assert.doesNotMatch(tinyHouseParagraph(stoves), /clearance|install|cubic mini|affiliate/i);
});

test("sitemap URL set is unchanged", () => {
  const hidden = new Set(noindex);
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const urls = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  const prior = urls.filter((path) => path !== "/burn-rules/");
  assert.equal(urls.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  for (const path of [
    "/most-efficient-wood-stoves/",
    "/small-wood-stoves/",
    "/wood-stove-inserts/",
    "/pellet-stove-inserts/",
    "/cleanest-burning-wood-stoves/",
    "/catalytic-vs-non-catalytic/",
    "/lookup/",
    "/brands/blaze-king/",
    "/brands/vermont-castings/",
    "/brands/hearth-and-home-technologies/",
  ]) {
    assert.equal(urls.includes(path), true, path);
  }
  assert.equal(urls.includes("/tiny-house-wood-stoves/"), false);
  assert.equal(urls.includes("/epa-certified-wood-stove/"), false);
});
