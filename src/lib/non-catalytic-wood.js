// Size bands, list filters, and the answer box for non-catalytic wood-stove model lines.
// Heat, firebox, and emission filters follow the shared list finder: a heat range
// matches on overlap, a firebox or emission rate matches inside the ends, and a
// blank filtered field stays under Not listed instead of being treated as zero.
// Figures come from the committed catalog. This module does not fetch EPA.
import { fireboxText, formatCount, formatNumber } from "./format.js";
import { SORT_MODES, fieldCoverage, flatInsertRow } from "./insert-finder.js";
import {
  HYBRID_SORT,
  compareInsertRows,
  hybridRecord,
  hybridRowView,
  hybridStatusText,
  placeHybridRow,
} from "./hybrid-wood.js";
import { woodSubtype } from "./lists.js";
import { MID_MAX, SMALL_MAX, bandCountSentence, bandCounts, bandTableRows, cutoffSentence, listedFirebox } from "./size-bands.js";

export const NON_CATALYTIC_SORT = HYBRID_SORT;
export { SORT_MODES, compareInsertRows, hybridRowView as nonCatalyticRowView, hybridStatusText as nonCatalyticStatusText };

function finite(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

export function nonCatalyticModelLines(stoves) {
  return woodSubtype(stoves, "Non-Catalytic Stove").current;
}

export function nonCatalyticBandCounts(stoves) {
  return bandCounts(nonCatalyticModelLines(stoves));
}

export function nonCatalyticBandTableRows(stoves) {
  return bandTableRows(nonCatalyticModelLines(stoves));
}

export function nonCatalyticBandCaption() {
  return `Currently certified non-catalytic wood-stove model lines by listed firebox volume. ${cutoffSentence()}`;
}

export function nonCatalyticBandSentence(stoves, snapshotDate) {
  return bandCountSentence("currently certified non-catalytic wood-stove model line", nonCatalyticModelLines(stoves), snapshotDate);
}

function listedValues(lines, key) {
  const values = [];
  for (const stove of lines) {
    const value = finite(stove?.[key]);
    if (value != null) values.push(value);
  }
  return values;
}

function coverageClause(listed, total, noun) {
  if (listed === total) return "";
  if (listed === 0) return ` EPA lists no ${noun} on those model lines.`;
  return ` EPA lists ${noun} on ${formatCount(listed)} of ${formatCount(total)} model lines.`;
}

export function nonCatalyticFigureSentence(stoves) {
  const lines = nonCatalyticModelLines(stoves);
  if (!lines.length) return "";
  const emissions = listedValues(lines, "emission");
  const efficiencies = listedValues(lines, "efficiency");
  const parts = [];
  if (emissions.length) {
    const lowest = Math.min(...emissions);
    parts.push(`the lowest listed emission rate is ${formatNumber(lowest, 3)} grams per hour`);
  }
  if (efficiencies.length) {
    const highest = Math.max(...efficiencies);
    parts.push(`the highest listed HHV efficiency is ${formatNumber(highest, 2)} percent`);
  }
  let sentence;
  if (!parts.length) {
    sentence = "EPA lists no emission rate or HHV efficiency on those model lines.";
  } else if (parts.length === 1) {
    sentence = `Among those model lines, ${parts[0]}.`;
  } else {
    sentence = `Among those model lines, ${parts[0]}, and ${parts[1]}.`;
  }
  sentence += coverageClause(emissions.length, lines.length, "an emission rate");
  sentence += coverageClause(efficiencies.length, lines.length, "an HHV efficiency");
  return sentence.replace(/\s+/g, " ").trim();
}

export function nonCatalyticSourceSentence(snapshotDate) {
  return `Source: EPA Certified Wood Heater Database, snapshot ${snapshotDate}.`;
}

export function nonCatalyticSentences(stoves, snapshotDate) {
  const lines = nonCatalyticModelLines(stoves);
  const sentences = [nonCatalyticBandSentence(stoves, snapshotDate)];
  if (lines.length) sentences.push(nonCatalyticFigureSentence(stoves));
  sentences.push(nonCatalyticSourceSentence(snapshotDate));
  return sentences;
}

export function nonCatalyticPreviousLead(stoves) {
  const previous = woodSubtype(stoves, "Non-Catalytic Stove").previous;
  if (!previous.length) return "No previously certified non-catalytic wood-stove model line is in this snapshot.";
  const noun = previous.length === 1 ? "model line is" : "model lines are";
  const base = `${formatCount(previous.length)} previously certified non-catalytic wood-stove ${noun} in the table below.`;
  const missing = previous.filter((stove) => listedFirebox(stove) == null);
  if (!missing.length) return `${base} Each one has a listed firebox volume.`;
  const labels = new Set(missing.map((stove) => fireboxText(stove)));
  const count = formatCount(missing.length);
  const verb = missing.length === 1 ? "has" : "have";
  const stay = missing.length === 1 ? "stays" : "stay";
  if (labels.size === 1 && labels.has("Not listed")) {
    return `${base} ${count} ${verb} no firebox volume listed and ${stay} in that table as Not listed.`;
  }
  return `${base} ${count} ${verb} no listed firebox volume and ${stay} in that table.`;
}

export function nonCatalyticCurrentRows(stoves) {
  const rows = nonCatalyticModelLines(stoves).map((stove, index) => hybridRecord(stove, index));
  rows.sort((left, right) => compareInsertRows(flatInsertRow(left), flatInsertRow(right), NON_CATALYTIC_SORT));
  return rows;
}

export function nonCatalyticFlags(rows) {
  const coverage = fieldCoverage(rows);
  return {
    heat: coverage.heat > 0,
    firebox: coverage.firebox > 0,
    emission: coverage.emission > 0,
    coverage,
  };
}

/** Blank heat, firebox, or emission stays under Not listed when that field is filtered. */
export function placeNonCatalyticRow(flat, filters) {
  const emissionActive = filters?.emissionMin != null || filters?.emissionMax != null;
  const emissionMissing = flat.emission == null;
  const placed = placeHybridRow(flat, filters);
  if (placed === "hide") return "hide";
  if (emissionActive && !emissionMissing) {
    if (filters.emissionMin != null && flat.emission < filters.emissionMin) return "hide";
    if (filters.emissionMax != null && flat.emission > filters.emissionMax) return "hide";
  }
  if (placed === "unreported" || (emissionActive && emissionMissing)) return "unreported";
  return "match";
}

export function nonCatalyticCaption(mode) {
  const found = SORT_MODES.find((item) => item.value === mode) || SORT_MODES[0];
  return `Currently certified non-catalytic wood-stove model lines, ${found.caption}`;
}

export function nonCatalyticFilterHelp(flags) {
  const parts = ["The table starts with every currently certified non-catalytic wood-stove model line. Filters narrow it in your browser."];
  if (flags?.heat) parts.push("Heat output matches when the listed range overlaps the minimum and maximum.");
  if (flags?.firebox) parts.push("Firebox volume matches when the listed cubic feet are inside the minimum and maximum, including the ends.");
  if (flags?.emission) parts.push("Emission rate matches when the listed grams per hour are inside the minimum and maximum, including the ends.");
  parts.push("A blank cell does not match a number and is not zero. Model lines with that field blank stay under Not listed.");
  return parts.join(" ");
}

export function nonCatalyticFinderHeading(flags) {
  const names = [];
  if (flags?.heat) names.push("heat output");
  if (flags?.firebox) names.push("firebox");
  if (flags?.emission) names.push("emission rate");
  if (!names.length) return "Sort the non-catalytic wood stove list";
  if (names.length === 1) return `Filter by ${names[0]}`;
  if (names.length === 2) return `Filter by ${names[0]} and ${names[1]}`;
  return `Filter by ${names[0]}, ${names[1]}, and ${names[2]}`;
}

export function nonCatalyticNoscript() {
  return "The filter and the column sort run in your browser. The table lists every currently certified non-catalytic wood-stove model line without that script.";
}

export function nonCatalyticNotes() {
  return [
    "Non-catalytic is the EPA subtype on the row. This page does not reclassify stoves.",
    `Small, mid, and large are this page's labels for the listed firebox volume, using ${formatNumber(SMALL_MAX, 3)} cubic feet and ${formatNumber(MID_MAX, 3)} cubic feet.`,
    "A blank firebox volume is Not listed. It is not zero. The model line stays in the table.",
    "Medians use currently certified non-catalytic wood-stove rows. A blank efficiency or emission is left out of that median.",
    "The filter and the column sort run in the browser. Without that script, the table lists every currently certified model line.",
    "Each model line shows the primary EPA row: the currently certified row with the lowest listed emission rate.",
  ];
}
