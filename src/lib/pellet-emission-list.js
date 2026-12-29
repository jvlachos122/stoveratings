// Filters and the answer box for the pellet emission list.
// Heat, emission, and efficiency filters follow the shared list finder.
// A blank filtered field stays under Not listed and is not treated as zero.
// Figures come from the committed catalog. This module does not fetch EPA.
import { formatCount, formatNumber } from "./format.js";
import { SORT_MODES, fieldCoverage, flatInsertRow } from "./insert-finder.js";
import { HYBRID_SORT, compareInsertRows, hybridRecord } from "./hybrid-wood.js";
import { placeNonCatalyticRow } from "./non-catalytic-wood.js";
import { excludedEmission, rankByEmission } from "./lists.js";
import { hasListedFirebox } from "./size-bands.js";

export const PELLET_EMISSION_SORT = HYBRID_SORT;
export const PELLET_EMISSION_TITLE = "Pellet emission filters: heat, g/hr, efficiency";
export const PELLET_EMISSION_TITLE_LIMIT = 65;
export const PELLET_EMISSION_DESCRIPTION = "Filter currently certified pellet stoves by heat output, grams per hour, and HHV efficiency. The table lists EPA figures from the committed snapshot.";
export const PELLET_EMISSION_H1 = "Pellet stoves with the lowest EPA emission rates";

export function pelletEmissionLines(stoves) {
  return rankByEmission(stoves, "Pellet Stove");
}

export function pelletEmissionRows(stoves) {
  const rows = pelletEmissionLines(stoves).map((stove, index) => hybridRecord(stove, index));
  rows.sort((left, right) => compareInsertRows(flatInsertRow(left), flatInsertRow(right), PELLET_EMISSION_SORT));
  return rows;
}

export function pelletEmissionFlags(rows) {
  const coverage = fieldCoverage(rows);
  return {
    heat: coverage.heat > 0,
    firebox: coverage.firebox > 0,
    emission: coverage.emission > 0,
    efficiency: coverage.efficiency > 0,
    coverage,
  };
}

export function pelletEmissionFireboxListed(stoves) {
  return hasListedFirebox(pelletEmissionLines(stoves));
}

function listedValues(lines, key) {
  const values = [];
  for (const stove of lines) {
    const value = stove?.[key];
    if (typeof value === "number" && Number.isFinite(value)) values.push(value);
  }
  return values;
}

export function pelletEmissionSentences(stoves, snapshotDate) {
  const lines = pelletEmissionLines(stoves);
  const excluded = excludedEmission(stoves, "Pellet Stove");
  const dated = `in the snapshot dated ${snapshotDate}`;
  const source = `Source: EPA Certified Wood Heater Database, snapshot ${snapshotDate}.`;
  if (!lines.length) {
    return [`EPA lists no currently certified pellet-stove model line with an emission rate ${dated}.`, source];
  }
  const emissions = listedValues(lines, "emission");
  const efficiencies = listedValues(lines, "efficiency");
  const noun = lines.length === 1 ? "model line" : "model lines";
  const first = `EPA lists ${formatCount(lines.length)} currently certified pellet-stove ${noun} with an emission rate ${dated}.`;
  const bits = [];
  if (emissions.length) bits.push(`the lowest listed emission rate is ${formatNumber(Math.min(...emissions), 3)} grams per hour`);
  if (efficiencies.length) bits.push(`the highest listed HHV efficiency is ${formatNumber(Math.max(...efficiencies), 2)} percent`);
  let second = bits.length ? `Among those model lines, ${bits.join(", and ")}.` : "Those model lines do not list an emission rate or HHV efficiency together.";
  if (excluded) {
    second += ` ${formatCount(excluded)} currently certified pellet-stove ${excluded === 1 ? "model line is" : "model lines are"} left out because the emission rate is not listed by EPA.`;
  }
  return [first, second, source];
}

export function pelletEmissionCaption(mode) {
  const found = SORT_MODES.find((item) => item.value === mode) || SORT_MODES[0];
  return `Currently certified pellet-stove model lines with an emission rate listed, ${found.caption}`;
}

export function pelletEmissionFilterHelp(flags) {
  const parts = ["The table starts with every currently certified pellet-stove model line that lists an emission rate. Filters narrow it in your browser."];
  if (flags?.heat) parts.push("Heat output matches when the listed range overlaps the minimum and maximum.");
  if (flags?.emission) parts.push("Emission rate matches when the listed grams per hour are inside the minimum and maximum, including the ends.");
  if (flags?.efficiency) parts.push("HHV efficiency matches when the listed percent is inside the minimum and maximum, including the ends.");
  if (!flags?.firebox) parts.push("EPA does not list a firebox volume in cubic feet for these lines, so there is no firebox filter and no small, mid, or large band.");
  parts.push("A blank cell does not match a number and is not zero. Model lines with that field blank stay under Not listed.");
  return parts.join(" ");
}

export function pelletEmissionHeading(flags) {
  const names = [];
  if (flags?.heat) names.push("heat output");
  if (flags?.emission) names.push("emission rate");
  if (flags?.efficiency) names.push("HHV efficiency");
  if (!names.length) return "Sort the pellet emission list";
  if (names.length === 1) return `Filter by ${names[0]}`;
  if (names.length === 2) return `Filter by ${names[0]} and ${names[1]}`;
  return `Filter by ${names[0]}, ${names[1]}, and ${names[2]}`;
}

export function pelletEmissionNoscript() {
  return "The filter and the column sort run in your browser. The table lists every currently certified pellet-stove model line with an emission rate without that script.";
}

export function placePelletEmissionRow(flat, filters) {
  const efficiencyActive = filters?.efficiencyMin != null || filters?.efficiencyMax != null;
  const efficiencyMissing = flat.efficiency == null;
  const placed = placeNonCatalyticRow(flat, filters);
  if (placed === "hide") return "hide";
  if (efficiencyActive && !efficiencyMissing) {
    if (filters.efficiencyMin != null && flat.efficiency < filters.efficiencyMin) return "hide";
    if (filters.efficiencyMax != null && flat.efficiency > filters.efficiencyMax) return "hide";
  }
  if (placed === "unreported" || (efficiencyActive && efficiencyMissing)) return "unreported";
  return "match";
}

export function pelletEmissionSortModes(listedFirebox) {
  if (listedFirebox) return SORT_MODES;
  return SORT_MODES.filter((mode) => !mode.value.startsWith("firebox"));
}
