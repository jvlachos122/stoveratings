import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import noindex from "../data/noindex-paths.json" with { type: "json" };
import { brandHubDescription, brandHubH1, brandHubTitle } from "../src/lib/brand-hub-facts.js";
import {
  brandFamilyCaption,
  brandsUnderParent,
  filedUnderHubs,
  filedUnderParts,
  filedUnderPlain,
} from "../src/lib/brand-family.js";
import { formatCount } from "../src/lib/format.js";
import { buildSitemapLastmodsFromDates } from "../src/lib/sitemap-lastmod.js";
import { csvRecords } from "../src/lib/snapshot-diff.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const banned = /\b(best|top-rated|recommend\w*|rankings?|scores?|prices?|msrp)\b/i;
const SEPARATOR = " || ";

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function readJson(path) {
  return JSON.parse(read(path));
}

const stoves = readJson("data/stoves.json");
const brands = readJson("data/brands.json");
const redirects = readJson("data/brand-redirects.json");
const snapshotDate = readJson("data/meta.json").snapshotDate;
const bySlug = new Map(brands.map((brand) => [brand.slug, brand]));

function pageUrl(brand) {
  const url = brand?.url || "";
  return url.startsWith("/brands/") && url.endsWith("/") ? url : "";
}

function loadRules() {
  return csvRecords(read("data/brand-crosswalk.csv")).map((row) => {
    const raw = (row.manufacturer_strings || "").trim();
    const manufacturers = raw
      ? raw.split(SEPARATOR).map((part) => {
          const name = part.trim();
          return name === "__BLANK__" ? "" : name;
        })
      : [];
    const pattern = (row.model_regex || "").trim();
    return {
      slug: row.brand_slug.trim(),
      role: row.role.trim(),
      manufacturers,
      regex: pattern ? new RegExp(pattern, "i") : null,
      manufacturerContains: (row.manufacturer_contains || "").trim(),
    };
  });
}

function slugsFor(manufacturer, model, rules) {
  const slugs = [];
  for (const rule of rules) {
    if (rule.role === "primary" && rule.manufacturers.includes(manufacturer)) slugs.push(rule.slug);
    let matched = false;
    if (rule.regex && rule.regex.test(model || "")) matched = true;
    if (rule.manufacturerContains && manufacturer.toLowerCase().includes(rule.manufacturerContains.toLowerCase())) matched = true;
    if (matched && !slugs.includes(rule.slug)) slugs.push(rule.slug);
  }
  return slugs;
}

function crosswalkChildren(parent, rules) {
  const owned = new Set(parent.manufacturers || []);
  const counts = new Map();
  for (const stove of stoves) {
    if (!owned.has(stove.manufacturer)) continue;
    const seen = new Set();
    for (const slug of slugsFor(stove.manufacturer, stove.model, rules)) {
      if (!slug || slug === parent.slug || seen.has(slug)) continue;
      seen.add(slug);
      const row = counts.get(slug) || { slug, lines: 0, current: 0 };
      row.lines += 1;
      if (stove.current) row.current += 1;
      counts.set(slug, row);
    }
  }
  return [...counts.values()].sort((left, right) => left.slug.localeCompare(right.slug));
}

function crosswalkFiled(brand, rules) {
  const counts = new Map();
  for (const stove of stoves) {
    const slugs = slugsFor(stove.manufacturer, stove.model, rules);
    if (!slugs.includes(brand.slug)) continue;
    const owner = brands.find((item) => item.role === "primary" && item.manufacturers.includes(stove.manufacturer));
    if (!owner || owner.slug === brand.slug) continue;
    const row = counts.get(owner.slug) || { slug: owner.slug, lines: 0, current: 0 };
    row.lines += 1;
    if (stove.current) row.current += 1;
    counts.set(owner.slug, row);
  }
  return [...counts.values()].sort((left, right) => left.slug.localeCompare(right.slug));
}

function keyRows(rows) {
  return rows
    .map((row) => ({ slug: row.slug, lines: row.lines, current: row.current }))
    .sort((left, right) => left.slug.localeCompare(right.slug));
}

test("parent-brand rows come from the crosswalk and the snapshot, and links exist only for brand pages", () => {
  const rules = loadRules();
  const pages = new Set(brands.map((brand) => brand.url));
  let parents = 0;
  for (const brand of brands) {
    const rows = brandsUnderParent(brand, stoves, brands);
    const expected = crosswalkChildren(brand, rules);
    assert.deepEqual(keyRows(rows), expected, brand.slug);
    if (rows.length) parents += 1;
    for (const row of rows) {
      const known = bySlug.get(row.slug);
      assert.equal(row.url, pageUrl(known), row.slug);
      assert.equal(row.name, known?.name || row.slug, row.slug);
      if (row.url) assert.equal(pages.has(row.url), true, row.url);
      else assert.equal(pages.has(`/brands/${row.slug}/`), false, row.slug);
      assert.ok(row.current <= row.lines, row.slug);
    }
    const caption = rows.length ? brandFamilyCaption(brand, snapshotDate) : "";
    if (caption) {
      assert.match(caption, new RegExp(`^Brands under ${brand.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} `));
      assert.match(caption, new RegExp(snapshotDate));
      assert.doesNotMatch(caption, banned, brand.slug);
      assert.equal(caption.includes("$"), false, brand.slug);
    }
  }
  assert.ok(parents > 1);
});

test("a filed-under note is the crosswalk overlap, with a link only when that hub page exists", () => {
  const rules = loadRules();
  let noted = 0;
  for (const brand of brands) {
    const hubs = filedUnderHubs(brand, stoves, brands);
    assert.deepEqual(keyRows(hubs), crosswalkFiled(brand, rules), brand.slug);
    const parts = filedUnderParts(brand, hubs, snapshotDate);
    const plain = filedUnderPlain(parts);
    if (!hubs.length) {
      assert.equal(parts.length, 0, brand.slug);
      assert.equal(plain, "", brand.slug);
      continue;
    }
    noted += 1;
    assert.match(plain, new RegExp(`^EPA lists `));
    assert.match(plain, new RegExp(snapshotDate));
    assert.doesNotMatch(plain, banned, brand.slug);
    assert.equal(plain.includes("$"), false, brand.slug);
    for (const hub of hubs) {
      assert.equal(hub.url, pageUrl(bySlug.get(hub.slug)), hub.slug);
      assert.ok(plain.includes(hub.name), `${brand.slug} ${hub.name}`);
      assert.ok(plain.includes(formatCount(hub.lines)), `${brand.slug} ${hub.slug}`);
      const linked = parts.some((part) => part.text === hub.name && part.href === hub.url);
      if (hub.url) assert.equal(linked, true, hub.slug);
      else assert.equal(parts.some((part) => part.text === hub.name && part.href), false, hub.slug);
    }
  }
  assert.ok(noted > 1);
});

test("fixture counts stay computed, and a missing brand page is not linked", () => {
  const parent = {
    name: "Parent Metals",
    slug: "parent-metals",
    manufacturers: ["Parent Metals"],
    url: "/brands/parent-metals/",
  };
  const child = { name: "Child Brand", slug: "child-brand", url: "/brands/child-brand/" };
  const orphanSlug = "no-page";
  const lines = [
    { manufacturer: "Parent Metals", model: "Child One", current: true, brandSlugs: ["parent-metals", "child-brand"], primarySlug: "parent-metals" },
    { manufacturer: "Parent Metals", model: "Child Two", current: false, brandSlugs: ["parent-metals", "child-brand", orphanSlug], primarySlug: "parent-metals" },
    { manufacturer: "Somewhere Else", model: "Child Three", current: true, brandSlugs: ["somewhere-else", "child-brand"], primarySlug: "somewhere-else" },
  ];
  const rows = brandsUnderParent(parent, lines, [parent, child]);
  assert.deepEqual(rows.map((row) => ({ slug: row.slug, current: row.current, lines: row.lines, url: row.url })), [
    { slug: "child-brand", current: 1, lines: 2, url: "/brands/child-brand/" },
    { slug: orphanSlug, current: 0, lines: 1, url: "" },
  ]);
  const childHubs = filedUnderHubs(child, lines, [parent, child]);
  assert.deepEqual(childHubs.map((hub) => hub.slug), ["parent-metals", "somewhere-else"]);
  const somewhere = childHubs.find((hub) => hub.slug === "somewhere-else");
  assert.equal(somewhere.url, "");
  assert.equal(somewhere.current, 1);
  const plain = filedUnderPlain(filedUnderParts(child, childHubs, snapshotDate));
  assert.match(plain, /more than one EPA manufacturer/);
  assert.match(plain, /2 model lines under Parent Metals \(1 currently certified\)/);
  assert.match(plain, /1 model line under Somewhere Else \(1 currently certified\)/);
  assert.doesNotMatch(plain, banned);
  assert.equal(filedUnderHubs(parent, lines, [parent, child]).length, 0);
  assert.equal(brandsUnderParent({ ...child, manufacturers: [] }, lines, [parent, child]).length, 0);
});

test("Hearth and Home and Vermont Castings keep the current title, heading, and description", () => {
  const page = read("src/pages/brands/[brand].astro");
  const facts = read("src/lib/brand-hub-facts.js");
  const family = read("src/lib/brand-family.js");
  assert.match(page, /const title = redirect \? pageTitle\(`\$\{redirect\.fromName\} moved`\) : brandHubTitle\(brand, lines\);/);
  assert.match(page, /const heading = brand \? brandHubH1\(brand, lines\) : "";/);
  assert.match(page, /const description = redirect \? metaDescription\(sentences\) : brandHubDescription\(brand, lines, date\);/);
  assert.match(page, /<h1>\{heading\}<\/h1>/);
  assert.match(page, /<Base title=\{title\} description=\{description\} breadcrumbs=\{crumbs\} jsonLd=\{\[datasetLd\(catalog\.meta\)\]\}>/);
  assert.equal(page.includes("noindex={true}\n      canonicalPath={redirect.targetUrl}"), true);
  assert.equal(facts.includes("brand-family"), false);
  assert.equal(facts.includes("Brands under"), false);
  assert.equal(family.includes("Vermont Castings"), false);
  assert.equal(family.includes("Hearth and Home"), false);
  assert.equal(family.includes("Quadra"), false);
  assert.equal(family.includes("PelPro"), false);
  assert.equal(family.includes("Harman"), false);
  assert.doesNotMatch(family, /from ["'][^"']*(lists\.js|schema\.js)/);
  for (const slug of ["hearth-and-home-technologies", "vermont-castings"]) {
    const brand = bySlug.get(slug);
    const lines = stoves.filter((stove) => stove.brandSlugs.includes(slug));
    const title = brandHubTitle(brand, lines);
    const heading = brandHubH1(brand, lines);
    const description = brandHubDescription(brand, lines, snapshotDate);
    assert.equal(title.includes(brand.name) || title.includes("..."), true, title);
    for (const text of [title, heading, description]) {
      assert.doesNotMatch(text, /Brands under/, slug);
      assert.doesNotMatch(text, banned, slug);
    }
  }
});

test("family copy does not add brand URLs or change sitemap membership", () => {
  const dates = new Map();
  dates.get = (key) => (Map.prototype.has.call(dates, key) ? Map.prototype.get.call(dates, key) : "2026-01-01T00:00:00Z");
  const lastmods = buildSitemapLastmodsFromDates(dates);
  const hidden = new Set(noindex);
  const brandPaths = [...lastmods.keys()].filter((path) => path.startsWith("/brands/")).sort();
  const expected = ["/brands/", ...brands.map((brand) => brand.url), ...redirects.map((redirect) => redirect.url)].sort();
  assert.deepEqual(brandPaths, expected);
  const indexable = [...lastmods.keys()].filter((path) => !hidden.has(path) && !path.includes("404"));
  assert.equal(indexable.includes("/brands/hearth-and-home-technologies/"), true);
  assert.equal(indexable.includes("/brands/vermont-castings/"), true);
  assert.equal(hidden.has("/brands/hearth-and-home-technologies/"), false);
  assert.equal(hidden.has("/brands/vermont-castings/"), false);
  assert.equal(indexable.filter((path) => path.startsWith("/brands/")).length, brands.length + 1);
  const page = read("src/pages/brands/[brand].astro");
  assert.match(page, /catalog\.brands\.map\(\(brand\) => \(\{/);
  assert.doesNotMatch(page, /hearth-and-home-technologies/);
  assert.doesNotMatch(page, /vermont-castings/);
});
