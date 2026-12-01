// Consumer brands the crosswalk places on model lines filed under one manufacturer hub.
// Counts come from the committed catalog. This module does not fetch EPA.
import { countNoun, formatCount } from "./format.js";

function asMap(brands) {
  if (brands instanceof Map) return brands;
  return new Map((brands || []).map((brand) => [brand.slug, brand]));
}

function manufacturerLabel(name) {
  return name ? name : "a blank manufacturer cell";
}

function brandPageUrl(brand) {
  const url = brand?.url || "";
  if (!url.startsWith("/brands/") || !url.endsWith("/")) return "";
  return url;
}

function byName(left, right) {
  const name = left.name.localeCompare(right.name, "en");
  if (name) return name;
  return left.slug.localeCompare(right.slug, "en");
}

function requireSnapshotDate(snapshotDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate || "")) {
    throw new Error("brand family copy needs an EPA snapshot date");
  }
}

function joinList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

function currentClause(count) {
  if (count === 0) return "none of those lines are currently certified";
  if (count === 1) return "1 of those lines is currently certified";
  return `${formatCount(count)} of those lines are currently certified`;
}

export function brandsUnderParent(parent, stoves, brands) {
  if (!parent?.slug || !Array.isArray(parent.manufacturers) || parent.manufacturers.length === 0) return [];
  const bySlug = asMap(brands);
  const owned = new Set(parent.manufacturers);
  const counts = new Map();
  for (const stove of stoves || []) {
    if (!owned.has(stove?.manufacturer)) continue;
    const seen = new Set();
    for (const slug of stove.brandSlugs || []) {
      if (!slug || slug === parent.slug || seen.has(slug)) continue;
      seen.add(slug);
      const row = counts.get(slug) || { slug, lines: 0, current: 0 };
      row.lines += 1;
      if (stove.current) row.current += 1;
      counts.set(slug, row);
    }
  }
  const rows = [];
  for (const row of counts.values()) {
    const brand = bySlug.get(row.slug);
    rows.push({
      slug: row.slug,
      name: brand?.name || row.slug,
      url: brandPageUrl(brand),
      lines: row.lines,
      current: row.current,
    });
  }
  rows.sort(byName);
  return rows;
}

export function brandFamilyCaption(parent, snapshotDate) {
  requireSnapshotDate(snapshotDate);
  const names = (parent?.manufacturers || []).map(manufacturerLabel);
  let filed = `filed under the EPA manufacturer strings ${joinList(names)}`;
  if (names.length === 1 && names[0] === "a blank manufacturer cell") filed = "filed under a blank EPA manufacturer cell";
  else if (names.length === 1) filed = `filed under the EPA manufacturer string ${names[0]}`;
  return `Brands under ${parent?.name || "this manufacturer"} in the EPA snapshot dated ${snapshotDate}. Each count is the number of currently certified model lines ${filed} that this site also lists on that brand page. The rows follow brand name.`;
}

export function filedUnderHubs(brand, stoves, brands) {
  if (!brand?.slug) return [];
  const bySlug = asMap(brands);
  const groups = new Map();
  for (const stove of stoves || []) {
    if (!(stove?.brandSlugs || []).includes(brand.slug)) continue;
    const ownerSlug = stove.primarySlug || "";
    if (!ownerSlug || ownerSlug === brand.slug) continue;
    const group = groups.get(ownerSlug) || {
      slug: ownerSlug,
      lines: 0,
      current: 0,
      manufacturer: stove.manufacturer || "",
    };
    group.lines += 1;
    if (stove.current) group.current += 1;
    groups.set(ownerSlug, group);
  }
  const hubs = [];
  for (const group of groups.values()) {
    const owner = bySlug.get(group.slug);
    hubs.push({
      slug: group.slug,
      name: owner?.name || manufacturerLabel(group.manufacturer),
      url: brandPageUrl(owner),
      lines: group.lines,
      current: group.current,
    });
  }
  hubs.sort(byName);
  return hubs;
}

export function filedUnderParts(brand, hubs, snapshotDate) {
  if (!hubs?.length) return [];
  requireSnapshotDate(snapshotDate);
  if (hubs.length === 1) {
    const hub = hubs[0];
    return [
      { text: `EPA lists ${countNoun(hub.lines, `${brand.name} model line`)} under ` },
      { text: hub.name, href: hub.url },
      { text: ` in the EPA snapshot dated ${snapshotDate}, and ${currentClause(hub.current)}.` },
    ];
  }
  const parts = [
    {
      text: `EPA lists ${brand.name} model lines under more than one EPA manufacturer in the EPA snapshot dated ${snapshotDate}: `,
    },
  ];
  hubs.forEach((hub, index) => {
    if (index > 0) parts.push({ text: index === hubs.length - 1 ? ", and " : ", " });
    parts.push({ text: `${countNoun(hub.lines, "model line")} under ` });
    parts.push({ text: hub.name, href: hub.url });
    parts.push({ text: ` (${formatCount(hub.current)} currently certified)` });
  });
  parts.push({ text: "." });
  return parts;
}

export function filedUnderPlain(parts) {
  return (parts || []).map((part) => part.text).join("");
}
