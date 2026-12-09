import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { comparisonCategories, efficiencyComparison } from "../src/lib/efficiency-comparison.js";
import {
  EXAMPLE_DEPTH,
  EXAMPLE_WIDTH,
  LOG_H1,
  LOG_TITLE,
  LOG_TITLE_LIMIT,
  currentWoodLines,
  fitLength,
  listedVolumes,
  logExampleLead,
  logWorkedExample,
} from "../src/lib/firebox-log-length.js";
import { formatNumber } from "../src/lib/format.js";
import {
  LOOKUP_H1,
  LOOKUP_TITLE,
  LOOKUP_TITLE_LIMIT,
  lookupExample,
  lookupExampleSentences,
} from "../src/lib/lookup-copy.js";
import { modelNumberLabels } from "../src/lib/model-number-aliases.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stoves = JSON.parse(readFileSync(join(root, "data/stoves.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "data/meta.json"), "utf8"));
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;
const ROOM_FIELDS = [
  "New",
  "Model",
  "Manufacturer",
  "Firebox Volume (Cubic Feet)",
  "Emission Rate (grams/hr)",
  "Heat Output (BTUs)",
  "Overall Efficiency-HHV (%)",
  "Type",
  "Subtype",
  "Certified Fuel Type",
  "Test Method",
  "CO (g/min)",
  "NSPS Compliance 2020",
];

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function parseCsv(text) {
  const rows = [];
  let field = "";
  let row = [];
  let inQuotes = false;
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else inQuotes = false;
      } else field += char;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (char === "\n") {
      row.push(field);
      rows.push(row);
      field = "";
      row = [];
      continue;
    }
    if (char !== "\r") field += char;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((cells) => cells.some((cell) => cell !== ""));
  return body.map((cells) => {
    const record = {};
    header.forEach((name, index) => {
      record[name] = cells[index] ?? "";
    });
    return record;
  });
}

function parseNumber(cell) {
  const text = (cell || "").trim();
  if (!text || ["not applicable", "n/a", "na"].includes(text.toLowerCase())) return null;
  if (!/^-?\d+(\.\d+)?$/.test(text)) throw new Error(`cannot parse number ${text}`);
  return Number(text);
}

function signature(row) {
  return ROOM_FIELDS.map((field) => (row[field] || "").trim()).join("\u0001");
}

function choosePrimary(tests) {
  const pool = tests.some((item) => item.current) ? tests.filter((item) => item.current) : tests;
  return [...pool].sort((a, b) => {
    if ((a.emission == null) !== (b.emission == null)) return a.emission == null ? 1 : -1;
    if (a.emission !== b.emission) return a.emission - b.emission;
    if ((a.efficiency == null) !== (b.efficiency == null)) return a.efficiency == null ? 1 : -1;
    return 0;
  })[0];
}

function snapshotRoomModels() {
  const all = parseCsv(read("data/raw/rh_all.csv"));
  const currentRows = parseCsv(read("data/raw/rh_inprod.csv"));
  const currentCounts = new Map();
  for (const row of currentRows) {
    const key = signature(row);
    currentCounts.set(key, (currentCounts.get(key) || 0) + 1);
  }
  const seen = new Map();
  const grouped = new Map();
  for (const row of all) {
    const key = signature(row);
    const used = seen.get(key) || 0;
    const current = used < (currentCounts.get(key) || 0);
    if (current) seen.set(key, used + 1);
    const manufacturer = (row.Manufacturer || "").trim();
    const model = (row.Model || "").trim();
    const id = `${manufacturer}\u0000${model}`;
    if (!grouped.has(id)) grouped.set(id, []);
    const fireboxText = (row["Firebox Volume (Cubic Feet)"] || "").trim();
    let firebox = null;
    let fireboxStatus = "not_listed";
    if (fireboxText.toLowerCase() === "not applicable") fireboxStatus = "not_applicable";
    else if (fireboxText) {
      firebox = parseNumber(fireboxText);
      fireboxStatus = "listed";
    }
    grouped.get(id).push({
      current,
      manufacturer,
      model,
      type: (row.Type || "").trim(),
      emission: parseNumber(row["Emission Rate (grams/hr)"]),
      efficiency: parseNumber(row["Overall Efficiency-HHV (%)"]),
      firebox,
      fireboxStatus,
    });
  }
  const models = new Map();
  for (const [id, tests] of grouped) {
    const primary = choosePrimary(tests);
    const woodVolumes = tests
      .filter((test) => test.current && test.type === "Wood Stove" && test.fireboxStatus === "listed" && typeof test.firebox === "number")
      .map((test) => test.firebox);
    models.set(id, {
      manufacturer: tests[0].manufacturer,
      model: tests[0].model,
      current: tests.some((test) => test.current),
      emission: primary.emission,
      efficiency: primary.efficiency,
      woodVolumes: [...new Set(woodVolumes)].sort((a, b) => a - b),
    });
  }
  return models;
}

function pageFile(href) {
  const rel = href.replace(/^\//, "").replace(/\/$/, "");
  return join(root, "src/pages", `${rel}.astro`);
}

test("the lookup example is one snapshot row, and the title names the return", () => {
  assert.ok(LOOKUP_TITLE.length <= LOOKUP_TITLE_LIMIT, LOOKUP_TITLE);
  assert.match(LOOKUP_TITLE, /epa certified wood stove/i);
  assert.match(LOOKUP_TITLE, /status/i);
  assert.match(LOOKUP_TITLE, /g\/hr/);
  assert.match(LOOKUP_TITLE, /efficiency/i);
  assert.equal(LOOKUP_H1, "Is my stove EPA certified?");
  assert.equal(banned.test(LOOKUP_TITLE), false);

  const example = lookupExample(stoves);
  assert.ok(example);
  const stove = stoves.find((item) => item.id === example.id);
  assert.ok(stove);
  assert.equal(example.current, stove.current === true);
  assert.equal(example.emission, stove.emission);
  assert.equal(example.efficiency, stove.efficiency);
  assert.equal(example.url, stove.url);
  assert.equal(modelNumberLabels(stove.model).includes(example.token), true);
  assert.equal(String(stove.model).includes(example.token), true);
  const snapshot = snapshotRoomModels();
  const row = snapshot.get(`${stove.manufacturer}\u0000${stove.model}`);
  assert.ok(row, stove.model);
  assert.equal(row.emission, example.emission);
  assert.equal(row.efficiency, example.efficiency);
  assert.equal(row.current, example.current);

  const sentences = lookupExampleSentences(stoves, meta.snapshotDate);
  assert.equal(sentences.length, 3);
  assert.match(sentences[0], new RegExp(example.token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(sentences[0], new RegExp(meta.snapshotDate));
  assert.match(sentences[0], example.current ? /currently certified/ : /previously certified/);
  assert.match(sentences[1], new RegExp(formatNumber(example.emission, 3)));
  assert.match(sentences[1], new RegExp(formatNumber(example.efficiency, 2)));
  assert.match(sentences[1], /grams per hour/);
  assert.match(sentences[2], new RegExp(`^Source: EPA Certified Wood Heater Database, snapshot ${meta.snapshotDate}\\.$`));
  for (const sentence of sentences) assert.equal(banned.test(sentence), false, sentence);

  const page = read("src/pages/lookup.astro");
  assert.match(page, /id="lookup-q"/);
  assert.match(page, /lookupExampleSentences/);
  assert.equal(page.includes(`"${example.token}"`), false);
  assert.doesNotMatch(page, /searchParams|URLSearchParams/);
  const toolAt = page.indexOf('id="lookup-q"');
  const answerAt = page.indexOf("<Answer");
  const tableAt = page.indexOf('id="lookup-example"');
  assert.ok(toolAt >= 0 && toolAt < answerAt && answerAt < tableAt);
});

test("the log-length example uses a snapshot volume and an illustrative side", () => {
  assert.ok(LOG_TITLE.length <= LOG_TITLE_LIMIT, `${LOG_TITLE.length}: ${LOG_TITLE}`);
  assert.match(LOG_TITLE, /firebox/i);
  assert.match(LOG_TITLE, /log length/i);
  assert.match(LOG_TITLE, /max log/i);
  assert.equal(LOG_TITLE.includes("12 inches"), false);
  assert.equal(LOG_H1, "Firebox size and log length");
  assert.equal(banned.test(`${LOG_TITLE} ${LOG_H1}`), false);

  const example = logWorkedExample(stoves);
  assert.ok(example);
  const line = currentWoodLines(stoves).find((item) => item.stove.id === example.id);
  assert.ok(line);
  assert.deepEqual(example.volumes, listedVolumes(line));
  assert.equal(example.depthInches, EXAMPLE_DEPTH);
  assert.equal(example.widthInches, EXAMPLE_WIDTH);
  assert.equal(example.depthLog, fitLength(EXAMPLE_DEPTH).fit);
  assert.equal(example.widthLog, fitLength(EXAMPLE_WIDTH).fit);
  assert.equal(example.volumes.includes(example.depthInches), false);
  const snapshot = snapshotRoomModels();
  const row = snapshot.get(`${example.manufacturer}\u0000${example.model}`);
  assert.ok(row, example.model);
  assert.deepEqual(row.woodVolumes, example.volumes);

  const lead = logExampleLead(stoves, meta.snapshotDate);
  assert.match(lead, /illustration/);
  assert.match(lead, /not an EPA measurement/);
  assert.match(lead, new RegExp(meta.snapshotDate));
  for (const volume of example.volumes) {
    assert.match(lead, new RegExp(formatNumber(volume, 3)));
  }
  assert.equal(banned.test(lead), false);
  const page = read("src/pages/tools/firebox-log-length.astro");
  assert.match(page, /id="log-form"/);
  assert.match(page, /id="log-example"/);
  assert.match(page, /logWorkedExample/);
  assert.equal(page.includes(`"${example.model}"`), false);
  const formAt = page.indexOf('id="log-form"');
  const exampleAt = page.indexOf('id="log-example"');
  const answerAt = page.indexOf("<Answer");
  assert.ok(answerAt >= 0 && answerAt < formAt && formAt < exampleAt);
});

test("snippet links stay on existing pages and the sitemap set is unchanged", () => {
  const urls = new Set(stoves.map((stove) => stove.url));
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const hidden = new Set(noindex);
  const sitemap = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  for (const path of sitemap) urls.add(path);
  const prior = sitemap.filter((path) => path !== "/burn-rules/");
  assert.equal(sitemap.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  assert.equal(sitemap.includes("/lookup/"), true);
  assert.equal(sitemap.includes("/tools/firebox-log-length/"), true);
  assert.equal(sitemap.some((path) => path.startsWith("/lookup/") && path !== "/lookup/"), false);

  const lookup = lookupExample(stoves);
  const worked = logWorkedExample(stoves);
  assert.equal(urls.has(lookup.url), true, lookup.url);
  assert.equal(urls.has(worked.url), true, worked.url);
  for (const row of efficiencyComparison(stoves)) {
    assert.equal(urls.has(row.href), true, row.href);
    assert.equal(existsSync(pageFile(row.href)), true, row.href);
  }
  assert.deepEqual(
    comparisonCategories().map((category) => category.href),
    ["/catalytic-wood-stoves/", "/non-catalytic-wood-stoves/", "/hybrid-wood-stoves/", "/pellet-stoves/"],
  );
  assert.match(read("src/components/EfficiencyComparison.astro"), /href=\{row\.href\}/);
  assert.match(read("src/pages/index.astro"), /title="StoveRatings: EPA test numbers for certified wood and pellet stoves"/);
  const robots = read("public/robots.txt");
  assert.match(robots, /Allow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:/);
});
