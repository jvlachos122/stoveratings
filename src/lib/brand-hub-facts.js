// Answer, title, and meta description for an existing brand hub.
// Counts and figures come from the committed catalog. This module does not fetch EPA.
import { brandAnswer } from "./brand-copy.js";
import { countNoun, formatCount, formatNumber, metaDescription, pageTitle } from "./format.js";

export const BRAND_TITLE_LIMIT = 65;

function joinList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

function typeSplit(lines) {
  const counts = { wood: 0, pellet: 0, hydronic: 0, furnace: 0, other: 0 };
  for (const stove of lines) {
    if (stove.type === "Wood Stove") counts.wood += 1;
    else if (stove.type === "Pellet Stove") counts.pellet += 1;
    else if (stove.type === "Hydronic Heater") counts.hydronic += 1;
    else if (stove.type === "Forced Air Furnace") counts.furnace += 1;
    else counts.other += 1;
  }
  return counts;
}

function lowestGhr(lines) {
  const pool = lines.filter((stove) => stove.emission != null && stove.emissionUnit === "g/hr");
  if (!pool.length) return null;
  const value = Math.min(...pool.map((stove) => stove.emission));
  const models = pool
    .filter((stove) => stove.emission === value)
    .sort((a, b) => a.model.localeCompare(b.model))
    .map((stove) => stove.model);
  return { value, models };
}

function highestEfficiency(lines) {
  const pool = lines.filter((stove) => stove.efficiency != null);
  if (!pool.length) return null;
  const value = Math.max(...pool.map((stove) => stove.efficiency));
  const models = pool
    .filter((stove) => stove.efficiency === value)
    .sort((a, b) => a.model.localeCompare(b.model))
    .map((stove) => stove.model);
  return { value, models };
}

export function brandHubFacts(lines) {
  const currentLines = lines.filter((stove) => stove.current);
  const previous = lines.length - currentLines.length;
  const scope = currentLines.length ? currentLines : lines;
  return {
    current: currentLines.length,
    previous,
    historicalOnly: currentLines.length === 0,
    lowest: lowestGhr(currentLines),
    highest: highestEfficiency(currentLines),
    split: typeSplit(scope),
    roomStoves: currentLines.length > 0 && currentLines.every((stove) => stove.type === "Wood Stove" || stove.type === "Pellet Stove"),
  };
}

export function splitPhrase(split) {
  const parts = [countNoun(split.wood, "wood stove"), countNoun(split.pellet, "pellet stove")];
  if (split.hydronic) parts.push(countNoun(split.hydronic, "hydronic heater"));
  if (split.furnace) parts.push(countNoun(split.furnace, "forced-air furnace"));
  if (split.other) parts.push(countNoun(split.other, "other heater"));
  return joinList(parts);
}

export function technologyCounts(lines) {
  const counts = {
    catalytic: 0,
    nonCatalytic: 0,
    hybrid: 0,
    pellet: 0,
    hydronic: 0,
    furnace: 0,
    woodUnspecified: 0,
    other: 0,
  };
  for (const stove of lines || []) {
    if (stove.type === "Pellet Stove") counts.pellet += 1;
    else if (stove.type === "Hydronic Heater") counts.hydronic += 1;
    else if (stove.type === "Forced Air Furnace") counts.furnace += 1;
    else if (stove.subtype === "Catalytic Stove") counts.catalytic += 1;
    else if (stove.subtype === "Non-Catalytic Stove") counts.nonCatalytic += 1;
    else if (stove.subtype === "Hybrid") counts.hybrid += 1;
    else if (stove.type === "Wood Stove") counts.woodUnspecified += 1;
    else counts.other += 1;
  }
  return counts;
}

export function technologyPhrase(counts) {
  const parts = [];
  const add = (count, singular, plural = `${singular}s`) => {
    if (count) parts.push(countNoun(count, singular, plural));
  };
  add(counts.catalytic, "catalytic model line", "catalytic model lines");
  add(counts.nonCatalytic, "non-catalytic model line", "non-catalytic model lines");
  add(counts.hybrid, "hybrid model line", "hybrid model lines");
  add(counts.pellet, "pellet stove", "pellet stoves");
  add(counts.woodUnspecified, "wood stove with no subtype listed by EPA", "wood stoves with no subtype listed by EPA");
  add(counts.hydronic, "hydronic heater", "hydronic heaters");
  add(counts.furnace, "forced-air furnace", "forced-air furnaces");
  add(counts.other, "other heater", "other heaters");
  return joinList(parts);
}

function scopeLines(lines, facts) {
  const current = (lines || []).filter((stove) => stove.current);
  return facts.historicalOnly ? lines || [] : current;
}

function factsSentence(lines, facts) {
  const split = technologyPhrase(technologyCounts(scopeLines(lines, facts))) || "not classified";
  if (facts.historicalOnly) {
    return `No currently certified model line is listed, so a lowest g/hr and a highest HHV efficiency are not listed, and the previously certified model lines are ${split}.`;
  }
  const ghr = facts.lowest
    ? `the lowest g/hr is ${formatNumber(facts.lowest.value, 3)} on ${joinList(facts.lowest.models)}`
    : "a g/hr emission rate is not listed";
  const efficiency = facts.highest
    ? `the highest HHV efficiency is ${formatNumber(facts.highest.value, 2)} percent on ${joinList(facts.highest.models)}`
    : "HHV efficiency is not listed";
  return `Among currently certified model lines, ${ghr}, ${efficiency}, and the lines are ${split}.`;
}

function titleNoun(facts) {
  const extra = facts.split.hydronic + facts.split.furnace + facts.split.other;
  if (!extra && facts.split.wood > 0 && facts.split.pellet > 0) return "wood and pellet stoves";
  if (!extra && facts.split.wood > 0 && facts.split.pellet === 0) return "wood stoves";
  if (!extra && facts.split.pellet > 0 && facts.split.wood === 0) return "pellet stoves";
  if (facts.roomStoves) return "stoves";
  return facts.current === 1 ? "model line" : "model lines";
}

function titleHeads(name, noun) {
  const heads = [];
  if (!noun.startsWith("model")) heads.push(`${name} ${noun}`);
  if (noun === "wood and pellet stoves") heads.push(`${name} stoves`);
  heads.push(name);
  return heads;
}

function exactTitle(head, rests) {
  for (const rest of rests) {
    const full = `${head}: ${rest}`;
    if (full.length <= BRAND_TITLE_LIMIT) return full;
  }
  return "";
}

export function brandHubAnswer(brand, lines, snapshotDate) {
  const base = brandAnswer(brand, lines, snapshotDate);
  return [base[0], factsSentence(lines, brandHubFacts(lines)), base[1]];
}

export function brandHubH1(brand, lines) {
  const noun = titleNoun(brandHubFacts(lines));
  if (noun.startsWith("model")) return brand.name;
  return `${brand.name} ${noun}`;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  if (!count) return null;
  const mid = Math.floor(count / 2);
  if (count % 2) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function brandHubComparisons(lines, allStoves) {
  const current = (lines || []).filter((stove) => stove.current);
  const sentences = [];
  if (current.length) {
    const catalytic = current.filter((stove) => stove.subtype === "Catalytic Stove").length;
    sentences.push(
      `${formatCount(catalytic)} of ${formatCount(current.length)} currently certified model lines are catalytic.`,
    );
  }
  const brandWood = current.filter((stove) => stove.type === "Wood Stove" && stove.emission != null && stove.emissionUnit === "g/hr");
  const allWood = (allStoves || []).filter(
    (stove) => stove.current && stove.type === "Wood Stove" && stove.emission != null && stove.emissionUnit === "g/hr",
  );
  if (brandWood.length && allWood.length) {
    const brandMedian = median(brandWood.map((stove) => stove.emission));
    const allMedian = median(allWood.map((stove) => stove.emission));
    sentences.push(
      `The median emission rate of this hub's ${formatCount(brandWood.length)} currently certified wood-stove model lines with a listed g/hr figure is ${formatNumber(brandMedian, 3)} g/hr. The median for all ${formatCount(allWood.length)} currently certified wood-stove model lines with a listed g/hr figure is ${formatNumber(allMedian, 3)} g/hr.`,
    );
  }
  return sentences;
}

function shortenName(name, room) {
  if (name.length <= room) return name;
  if (room <= 3) return name.slice(0, Math.max(room, 0));
  return `${name.slice(0, room - 3).trimEnd()}...`;
}

function fitTitle(name, rests) {
  for (const rest of rests) {
    const full = `${name}: ${rest}`;
    if (full.length <= BRAND_TITLE_LIMIT) return full;
  }
  for (const rest of rests) {
    const room = BRAND_TITLE_LIMIT - rest.length - 2;
    if (room < 8) continue;
    const text = `${shortenName(name, room)}: ${rest}`;
    if (text.length <= BRAND_TITLE_LIMIT) return text;
  }
  return pageTitle(`${name}: ${rests[0]}`, BRAND_TITLE_LIMIT);
}

export function brandHubTitle(brand, lines) {
  const facts = brandHubFacts(lines);
  const name = brand.name;
  if (facts.historicalOnly) {
    return fitTitle(name, [
      `${formatCount(facts.previous)} previously certified, none current`,
      "none currently certified",
    ]);
  }
  const noun = titleNoun(facts);
  const count = formatCount(facts.current);
  const certifiedWord = noun.startsWith("model") ? noun : facts.current === 1 ? "model" : "models";
  const heads = titleHeads(name, noun);
  let rests;
  if (facts.lowest) {
    const rate = formatNumber(facts.lowest.value, 3);
    rests = [
      `${count} EPA-certified ${certifiedWord}, lowest ${rate} g/hr`,
      `${count} EPA-certified, lowest ${rate} g/hr`,
      `${count} certified, lowest ${rate} g/hr`,
    ];
  } else if (facts.highest) {
    const efficiency = formatNumber(facts.highest.value, 2);
    rests = [
      `${count} EPA-certified ${certifiedWord}, ${efficiency}% HHV`,
      `${count} certified, ${efficiency}% HHV`,
    ];
  } else {
    rests = [
      `${count} EPA-certified ${certifiedWord}, g/hr not listed`,
      `${count} certified, g/hr not listed`,
    ];
  }
  for (const head of heads) {
    const exact = exactTitle(head, rests);
    if (exact) return exact;
  }
  return fitTitle(heads[0], rests);
}

function metricSentence(facts) {
  if (facts.historicalOnly) return "Lowest g/hr and highest HHV efficiency are not listed.";
  const ghr = facts.lowest
    ? `Lowest ${formatNumber(facts.lowest.value, 3)} g/hr.`
    : "A g/hr emission rate is not listed.";
  const efficiency = facts.highest
    ? `Highest HHV efficiency ${formatNumber(facts.highest.value, 2)} percent.`
    : "HHV efficiency is not listed.";
  return `${ghr} ${efficiency}`;
}

export function brandHubDescription(brand, lines, snapshotDate) {
  const facts = brandHubFacts(lines);
  const lead = `${brand.name}: ${formatCount(facts.current)} currently certified and ${formatCount(facts.previous)} previously certified.`;
  const metric = metricSentence(facts);
  const split = `The split is ${splitPhrase(facts.split)}.`;
  const dated = `Snapshot ${snapshotDate}.`;
  const candidates = [
    `${lead} ${metric} ${split} ${dated}`,
    `${lead} ${metric} ${dated}`,
    `${lead} ${metric}`,
  ];
  for (const text of candidates) {
    if (text.length <= 180) return text;
  }
  return metaDescription([lead, metric]);
}
