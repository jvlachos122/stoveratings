import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { LOGOX_PLACEMENTS } from "../src/lib/affiliates.js";
import { fireboxText, formatCount } from "../src/lib/format.js";
import { mountHybridFinder } from "../src/lib/hybrid-wood-ui.js";
import {
  HYBRID_MID_MAX,
  HYBRID_SMALL_MAX,
  HYBRID_SORT,
  hybridBandCounts,
  hybridBandSentence,
  hybridCaption,
  hybridCutoffSentence,
  hybridCurrentRows,
  hybridModelLines,
  hybridNotes,
  hybridPreviousLead,
  hybridRowView,
  hybridSentences,
  hybridSizeBand,
  hybridStatusText,
  placeHybridRow,
} from "../src/lib/hybrid-wood.js";
import { flatInsertRow, rowAttributes } from "../src/lib/insert-finder.js";
import { woodSubtype } from "../src/lib/lists.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;
const SITEMAP_URL_HASH_BEFORE_BURN_RULES = "90100cc20d1d6045b2088974b9241c87d46f87421bfbb4d8639578dc531365f1";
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

function readJson(path) {
  return JSON.parse(read(path));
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

function parseFirebox(cell) {
  const text = (cell || "").trim();
  if (!text) return { firebox: null, fireboxStatus: "not_listed" };
  if (text.toLowerCase() === "not applicable") return { firebox: null, fireboxStatus: "not_applicable" };
  return { firebox: parseNumber(text), fireboxStatus: "listed" };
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

function snapshotHybridModels() {
  const all = parseCsv(read("data/raw/rh_all.csv"));
  const currentRows = parseCsv(read("data/raw/rh_inprod.csv"));
  const currentCounts = new Map();
  for (const row of currentRows) {
    const key = signature(row);
    currentCounts.set(key, (currentCounts.get(key) || 0) + 1);
  }
  const seen = new Map();
  const grouped = new Map();
  const order = [];
  for (const row of all) {
    const key = signature(row);
    const used = seen.get(key) || 0;
    const current = used < (currentCounts.get(key) || 0);
    if (current) seen.set(key, used + 1);
    const manufacturer = (row.Manufacturer || "").trim();
    const model = (row.Model || "").trim();
    const id = `${manufacturer}\u0000${model}`;
    if (!grouped.has(id)) {
      grouped.set(id, []);
      order.push(id);
    }
    const box = parseFirebox(row["Firebox Volume (Cubic Feet)"]);
    grouped.get(id).push({
      current,
      manufacturer,
      model,
      type: (row.Type || "").trim(),
      subtype: (row.Subtype || "").trim(),
      emission: parseNumber(row["Emission Rate (grams/hr)"]),
      efficiency: parseNumber(row["Overall Efficiency-HHV (%)"]),
      firebox: box.firebox,
      fireboxStatus: box.fireboxStatus,
    });
  }
  const models = [];
  for (const id of order) {
    const tests = grouped.get(id);
    const primary = choosePrimary(tests);
    if (primary.type !== "Wood Stove" || primary.subtype !== "Hybrid") continue;
    models.push({
      manufacturer: tests[0].manufacturer,
      model: tests[0].model,
      current: tests.some((item) => item.current),
      firebox: primary.firebox,
      fireboxStatus: primary.fireboxStatus,
      emission: primary.emission,
    });
  }
  return models;
}

function bandOfListedVolume(model) {
  const volume = model.fireboxStatus === "listed" && typeof model.firebox === "number" ? model.firebox : null;
  if (volume == null) return "not_listed";
  if (volume <= HYBRID_SMALL_MAX) return "small";
  if (volume <= HYBRID_MID_MAX) return "mid";
  return "large";
}

function pageFiles() {
  return [
    read("src/pages/hybrid-wood-stoves.astro"),
    read("src/components/HybridFinder.astro"),
    read("src/lib/hybrid-wood.js"),
    read("src/lib/hybrid-wood-ui.js"),
  ];
}

test("size bands follow the stated cubic-foot cut-offs and keep a blank volume", () => {
  assert.equal(hybridSizeBand({ fireboxStatus: "listed", firebox: 0 }), "small");
  assert.equal(hybridSizeBand({ fireboxStatus: "listed", firebox: HYBRID_SMALL_MAX }), "small");
  assert.equal(hybridSizeBand({ fireboxStatus: "listed", firebox: HYBRID_SMALL_MAX + 0.001 }), "mid");
  assert.equal(hybridSizeBand({ fireboxStatus: "listed", firebox: HYBRID_MID_MAX }), "mid");
  assert.equal(hybridSizeBand({ fireboxStatus: "listed", firebox: HYBRID_MID_MAX + 0.001 }), "large");
  assert.equal(hybridSizeBand({ fireboxStatus: "not_listed", firebox: null }), "not_listed");
  assert.equal(hybridSizeBand({ fireboxStatus: "not_applicable", firebox: null }), "not_listed");
  assert.equal(hybridSizeBand({ fireboxStatus: "listed", firebox: null }), "not_listed");
  const cutoff = hybridCutoffSentence();
  assert.equal(cutoff.split(".").filter((part) => part.trim()).length, 1);
  assert.match(cutoff, new RegExp(String(HYBRID_SMALL_MAX)));
  assert.match(cutoff, new RegExp(String(HYBRID_MID_MAX)));
  assert.match(cutoff, /EPA Firebox Volume/);
});

test("band counts and the answer box come from the committed snapshot", () => {
  const stoves = readJson("data/stoves.json");
  const meta = readJson("data/meta.json");
  const models = snapshotHybridModels();
  const current = models.filter((model) => model.current);
  const expected = { small: 0, mid: 0, large: 0, not_listed: 0, total: current.length };
  for (const model of current) expected[bandOfListedVolume(model)] += 1;
  assert.deepEqual(hybridBandCounts(stoves), expected);
  assert.ok(expected.total > 0);

  const lines = hybridModelLines(stoves);
  assert.equal(lines.length, current.length);
  const byKey = new Map(current.map((model) => [`${model.manufacturer}\u0000${model.model}`, model]));
  for (const stove of lines) {
    const model = byKey.get(`${stove.manufacturer}\u0000${stove.model}`);
    assert.ok(model, stove.model);
    assert.equal(stove.firebox ?? null, model.firebox);
    assert.equal(stove.fireboxStatus, model.fireboxStatus);
    assert.equal(hybridSizeBand(stove), bandOfListedVolume(model));
    const view = hybridRowView(hybridCurrentRows([stove])[0]);
    if (bandOfListedVolume(model) === "not_listed") {
      assert.equal(view.size, "Not listed");
      assert.equal(view.firebox, fireboxText(stove));
    }
  }

  const previousModels = models.filter((model) => !model.current);
  const previous = woodSubtype(stoves, "Hybrid").previous;
  assert.equal(previous.length, previousModels.length);
  for (const stove of previous) {
    const model = previousModels.find((item) => item.manufacturer === stove.manufacturer && item.model === stove.model);
    assert.ok(model, stove.model);
    if (bandOfListedVolume(model) === "not_listed" && model.fireboxStatus === "not_listed") {
      assert.equal(fireboxText(stove), "Not listed");
    }
  }
  const lead = hybridPreviousLead(stoves);
  const missing = previous.filter((stove) => stove.fireboxStatus === "not_listed").length;
  if (missing) {
    assert.match(lead, /Not listed/);
    assert.match(lead, new RegExp(formatCount(missing)));
  }

  const sentences = hybridSentences(stoves, meta.snapshotDate);
  assert.ok(sentences.length >= 1 && sentences.length <= 3);
  assert.equal(sentences[0], hybridBandSentence(stoves, meta.snapshotDate));
  assert.match(sentences[0], new RegExp(formatCount(expected.small)));
  assert.match(sentences[0], new RegExp(formatCount(expected.mid)));
  assert.match(sentences[0], new RegExp(formatCount(expected.large)));
  assert.match(sentences[0], /snapshot dated/);
  assert.match(sentences[0], new RegExp(meta.snapshotDate));
  assert.equal(sentences[1], hybridCutoffSentence());
  assert.match(sentences[2], new RegExp(`^Source: EPA Certified Wood Heater Database, snapshot ${meta.snapshotDate}\\.$`));
  for (const sentence of sentences) assert.equal(banned.test(sentence), false, sentence);
  assert.equal(sentences.join(" ").includes("cfpub.epa.gov"), false);
  assert.equal(sentences.join(" ").includes("$"), false);
});

test("a model line with no firebox stays in the filtered list as Not listed", () => {
  const blank = {
    id: "blank",
    category: "room",
    type: "Wood Stove",
    subtype: "Hybrid",
    current: true,
    model: "Blank Hybrid",
    manufacturer: "Example",
    url: "/stoves/example/blank-hybrid/",
    firebox: null,
    fireboxStatus: "not_listed",
    emission: 1,
    emissionUnit: "g/hr",
    efficiency: 70,
    btuLow: null,
    btuHigh: null,
    fuel: "Crib Wood",
  };
  const edge = {
    ...blank,
    id: "edge",
    model: "Edge Hybrid",
    url: "/stoves/example/edge-hybrid/",
    firebox: HYBRID_SMALL_MAX,
    fireboxStatus: "listed",
    btuLow: 1000,
    btuHigh: 5000,
  };
  const above = {
    ...blank,
    id: "above",
    model: "Above Hybrid",
    url: "/stoves/example/above-hybrid/",
    firebox: HYBRID_MID_MAX + 1,
    fireboxStatus: "listed",
    emission: 2,
    btuLow: 4000,
    btuHigh: 8000,
  };
  const rows = hybridCurrentRows([blank, edge, above]);
  assert.equal(rows.length, 3);
  assert.ok(rows.some((row) => row.stove.id === "blank"));
  const blankView = hybridRowView(rows.find((row) => row.stove.id === "blank"));
  assert.equal(blankView.size, "Not listed");
  assert.equal(blankView.firebox, "Not listed");
  assert.equal(blankView.heat, "Not listed");
  assert.equal(hybridRowView(rows.find((row) => row.stove.id === "edge")).size, "Small");
  assert.equal(hybridRowView(rows.find((row) => row.stove.id === "above")).size, "Large");
  const counts = hybridBandCounts([blank, edge, above]);
  assert.equal(counts.not_listed, 1);
  assert.equal(counts.small, 1);
  assert.equal(counts.large, 1);
  assert.equal(counts.total, 3);

  const blankFlat = flatInsertRow(rows.find((row) => row.stove.id === "blank"));
  const edgeFlat = flatInsertRow(rows.find((row) => row.stove.id === "edge"));
  assert.equal(placeHybridRow(blankFlat, { fireboxMin: 1 }), "unreported");
  assert.equal(placeHybridRow(blankFlat, { heatMin: 1 }), "unreported");
  assert.equal(placeHybridRow(blankFlat, {}), "match");
  assert.equal(placeHybridRow(edgeFlat, { fireboxMin: HYBRID_SMALL_MAX, fireboxMax: HYBRID_SMALL_MAX }), "match");
  assert.equal(placeHybridRow(edgeFlat, { fireboxMax: HYBRID_SMALL_MAX - 0.01 }), "hide");
  assert.equal(placeHybridRow(edgeFlat, { heatMin: 5000, heatMax: 6000 }), "match");
  assert.equal(placeHybridRow(edgeFlat, { heatMin: 5001 }), "hide");
  assert.equal(placeHybridRow({ ...edgeFlat, firebox: 0 }, { fireboxMin: 0, fireboxMax: 0 }), "match");
});

test("the filter keeps every row when the script is absent and does not drop a blank", () => {
  const stoves = readJson("data/stoves.json");
  const rows = hybridCurrentRows(stoves);
  assert.ok(rows.length > 0);
  const page = read("src/pages/hybrid-wood-stoves.astro");
  const component = read("src/components/HybridFinder.astro");
  assert.match(component, /<noscript>/);
  assert.match(component, /without that script/);
  assert.match(component, /rows\.map/);
  assert.match(component, /method="get"/);
  assert.match(component, /idPrefix = "hybrid"/);
  assert.match(component, /action = "\/hybrid-wood-stoves\/"/);
  assert.match(component, /finder-rows/);
  assert.match(component, /finder-unreported-rows/);
  assert.doesNotMatch(page, /searchParams|URLSearchParams/);
  assert.match(page, /<h1>Hybrid wood stoves<\/h1>/);
  assert.match(page, /title="Hybrid wood stoves"/);
  assert.match(component, /mountFinders/);

  const listeners = new Map();
  const elements = new Map();
  function make(id) {
    const node = {
      id,
      tag: "div",
      value: "",
      hidden: false,
      textContent: "",
      children: [],
      attrs: {},
      parent: null,
      setAttribute(name, value) {
        this.attrs[name] = String(value);
      },
      getAttribute(name) {
        return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null;
      },
      addEventListener(type, fn) {
        const list = listeners.get(this) || {};
        list[type] = fn;
        listeners.set(this, list);
      },
      dispatch(type, event = {}) {
        listeners.get(this)?.[type]?.(event);
      },
      appendChild(child) {
        if (child.parent) child.parent.children = child.parent.children.filter((item) => item !== child);
        child.parent = this;
        this.children.push(child);
        return child;
      },
      querySelectorAll(selector) {
        const found = [];
        const walk = (current) => {
          for (const child of current.children) {
            found.push(child);
            walk(child);
          }
        };
        walk(this);
        if (selector === "tr") return found.filter((item) => item.tag === "tr");
        if (selector === "th[data-sort-key]") return found.filter((item) => item.tag === "th" && item.getAttribute("data-sort-key"));
        if (selector === "[data-sort]") return found.filter((item) => item.getAttribute("data-sort"));
        return [];
      },
    };
    if (id) elements.set(id, node);
    return node;
  }
  const doc = { getElementById: (id) => elements.get(id) || null };
  const form = make("hybrid-finder");
  const body = make("hybrid-finder-rows");
  const table = make("hybrid-finder-table");
  const status = make("hybrid-finder-status");
  const empty = make("hybrid-finder-empty");
  const caption = make("hybrid-finder-caption");
  const sort = make("hybrid-sort");
  const unreportedBody = make("hybrid-finder-unreported-rows");
  const unreportedSection = make("hybrid-finder-unreported");
  unreportedSection.hidden = true;
  sort.value = HYBRID_SORT;
  const heatMin = make("hybrid-heat-min");
  const heatMax = make("hybrid-heat-max");
  const fireboxMin = make("hybrid-firebox-min");
  const fireboxMax = make("hybrid-firebox-max");
  table.appendChild(body);
  function header(key, fallback) {
    const cell = make("");
    cell.tag = "th";
    cell.attrs["data-sort-key"] = key;
    const button = make("");
    button.attrs["data-sort"] = key;
    button.attrs["data-default"] = fallback;
    cell.appendChild(button);
    table.appendChild(cell);
    return button;
  }
  const emissionButton = header("emission", "asc");
  header("firebox", "asc");
  for (const row of rows) {
    const tr = make("");
    tr.tag = "tr";
    tr.attrs = rowAttributes(flatInsertRow(row));
    body.appendChild(tr);
  }
  const blank = make("");
  blank.tag = "tr";
  blank.attrs = rowAttributes({
    id: "blank-row",
    model: "Blank",
    manufacturer: "M",
    emission: 1,
    efficiency: 70,
    btuLow: null,
    btuHigh: null,
    firebox: null,
    subtype: "Hybrid",
    index: rows.length,
  });
  body.appendChild(blank);
  const total = rows.length + 1;
  mountHybridFinder(doc);
  const visible = () => body.children.filter((node) => node.tag === "tr" && !node.hidden);
  const parked = () => unreportedBody.children.filter((node) => node.tag === "tr" && !node.hidden);
  const kept = () => body.querySelectorAll("tr").length + unreportedBody.querySelectorAll("tr").length;
  assert.equal(visible().length, total);
  assert.equal(parked().length, 0);
  assert.equal(unreportedSection.hidden, true);
  assert.equal(status.textContent, hybridStatusText(total, total, 0));
  assert.equal(kept(), total);

  fireboxMax.value = String(HYBRID_SMALL_MAX);
  fireboxMax.dispatch("input");
  assert.equal(parked().some((node) => node.getAttribute("data-id") === "blank-row"), true);
  assert.equal(unreportedSection.hidden, false);
  assert.equal(kept(), total);
  assert.match(status.textContent, /Not listed/);
  const shownVolumes = visible().map((node) => Number(node.getAttribute("data-firebox")));
  assert.ok(shownVolumes.every((value) => value <= HYBRID_SMALL_MAX));

  fireboxMax.value = "";
  heatMin.value = "99999999";
  heatMin.dispatch("change");
  assert.equal(visible().length, 0);
  assert.equal(parked().some((node) => node.getAttribute("data-id") === "blank-row"), true);
  assert.equal(kept(), total);
  assert.equal(empty.hidden, false);

  heatMin.value = "";
  sort.value = "firebox-asc";
  sort.dispatch("change");
  assert.match(caption.textContent, /smallest listed firebox first/);
  assert.equal(visible().length, total);
  assert.equal(parked().length, 0);
  sort.value = HYBRID_SORT;
  sort.dispatch("change");
  emissionButton.dispatch("click");
  assert.equal(sort.value, "emission-desc");
  const prevented = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  form.dispatch("submit", prevented);
  assert.equal(prevented.defaultPrevented, true);
  assert.equal(kept(), total);
  assert.equal(hybridCaption(HYBRID_SORT).includes("lowest emission rate first"), true);
});

test("hybrid page links stay on existing URLs and the sitemap set is unchanged", () => {
  const stoves = readJson("data/stoves.json");
  const brands = readJson("data/brands.json");
  const urls = new Set(stoves.map((stove) => stove.url));
  for (const brand of brands) urls.add(brand.url);
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const hidden = new Set(noindex);
  const sitemap = [...buildSitemapLastmodsFromDates(dates).keys()].filter((path) => !hidden.has(path) && !path.includes("404")).sort();
  for (const path of sitemap) urls.add(path);
  const prior = sitemap.filter((path) => path !== "/burn-rules/");
  assert.equal(sitemap.length, prior.length + 1);
  assert.equal(createHash("sha256").update(prior.join("\n")).digest("hex"), SITEMAP_URL_HASH_BEFORE_BURN_RULES);
  assert.equal(sitemap.includes("/hybrid-wood-stoves/"), true);
  assert.equal(sitemap.some((path) => path.startsWith("/hybrid-wood-stoves/") && path !== "/hybrid-wood-stoves/"), false);

  const sources = [
    read("src/pages/hybrid-wood-stoves.astro"),
    read("src/components/HybridFinder.astro"),
  ];
  const hrefs = sources.flatMap((source) => [...source.matchAll(/href="(\/[^"]*)"/g)].map((match) => match[1]));
  assert.ok(hrefs.includes("/hybrid-wood-stoves/") === false);
  assert.ok(hrefs.length > 0);
  for (const href of hrefs) {
    const path = href.split("#")[0].split("?")[0];
    assert.equal(urls.has(path), true, href);
    assert.equal(path.startsWith("/hybrid-wood-stoves/") && path !== "/hybrid-wood-stoves/", false, href);
  }
  for (const row of hybridCurrentRows(stoves)) {
    const view = hybridRowView(row);
    assert.equal(urls.has(view.modelUrl), true, view.modelUrl);
    assert.match(view.modelUrl, /^\/stoves\/[^/]+\/[^/]+\/$/);
  }

  const page = sources[0];
  assert.match(page, /<a class="button" href="\/catalytic-vs-non-catalytic\/">Catalytic vs non-catalytic: compared<\/a>/);
  assert.equal(page.split('path="/hybrid-wood-stoves/"').length - 1, 2);
  assert.equal(LOGOX_PLACEMENTS.some((item) => item.path === "/hybrid-wood-stoves/"), true);
  assert.match(page, /articleLd\(/);
  assert.match(page, /webAppLd\(/);
  assert.doesNotMatch(page, /Product|Review|AggregateRating|noindex|FAQPage/);
  const robots = read("public/robots.txt");
  assert.match(robots, /Allow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:/);
  for (const source of pageFiles()) {
    assert.equal(banned.test(source), false, source.match(banned)?.[0]);
    assert.equal(source.includes("cfpub.epa.gov"), false);
    assert.equal(source.includes("http://"), false);
    assert.equal(source.includes("https://"), false);
  }
  for (const note of hybridNotes()) assert.equal(banned.test(note), false, note);
  assert.equal(banned.test(hybridPreviousLead(stoves)), false);
});
