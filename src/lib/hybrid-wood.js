// Size bands and list filters for hybrid wood-stove model lines.
// Heat and firebox filters follow the list-page finder: a heat range matches
// on overlap, a firebox matches inside the ends, and a blank filtered field
// stays under Not listed instead of being treated as zero.
// Figures come from the committed catalog. This module does not fetch EPA.
import { fireboxText, formatCount, formatNumber, heatText } from "./format.js";
import {
  SORT_MODES,
  compareInsertRows,
  fieldCoverage,
  flatInsertRow,
  matchesInsertFilters,
  rowAttributes,
} from "./insert-finder.js";
import { woodSubtype } from "./lists.js";

export { SORT_MODES, compareInsertRows };

/** Listed cubic feet at or under this value are small, including a listed zero. */
export const HYBRID_SMALL_MAX = 2;
/** Listed cubic feet above the small cut-off and at or under this value are mid. */
export const HYBRID_MID_MAX = 3;
export const HYBRID_SORT = "emission-asc";

export const HYBRID_SIZE_LABELS = {
  small: "Small",
  mid: "Mid",
  large: "Large",
  not_listed: "Not listed",
};

function finite(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function volumeWords(value) {
  const number = formatNumber(value, 3);
  const unit = Number(value) === 1 ? "cubic foot" : "cubic feet";
  return `${number} ${unit}`;
}

/** Listed cubic feet, or null when EPA left the cell blank or marked it not applicable. */
export function listedHybridFirebox(stove) {
  if (!stove || stove.fireboxStatus !== "listed") return null;
  return finite(stove.firebox);
}

export function hybridSizeBand(stove) {
  const volume = listedHybridFirebox(stove);
  if (volume == null) return "not_listed";
  if (volume <= HYBRID_SMALL_MAX) return "small";
  if (volume <= HYBRID_MID_MAX) return "mid";
  return "large";
}

export function hybridBandRules() {
  const small = volumeWords(HYBRID_SMALL_MAX);
  const mid = volumeWords(HYBRID_MID_MAX);
  return {
    small: `listed firebox of ${small} or less`,
    mid: `more than ${small} and at most ${mid}`,
    large: `more than ${mid}`,
    not_listed: "no firebox volume listed",
  };
}

export function hybridCutoffSentence() {
  const rules = hybridBandRules();
  return `Small is a ${rules.small}, mid is ${rules.mid}, and large is ${rules.large}, from this page's reading of the EPA Firebox Volume field.`;
}

export function hybridModelLines(stoves) {
  return woodSubtype(stoves, "Hybrid").current;
}

export function hybridBandCounts(stoves) {
  const counts = { small: 0, mid: 0, large: 0, not_listed: 0, total: 0 };
  for (const stove of hybridModelLines(stoves)) {
    counts.total += 1;
    counts[hybridSizeBand(stove)] += 1;
  }
  return counts;
}

function blankClause(count) {
  if (count === 0) return "none with the firebox volume left blank";
  return `${formatCount(count)} with no firebox volume listed`;
}

export function hybridBandSentence(stoves, snapshotDate) {
  const counts = hybridBandCounts(stoves);
  const dated = `in the snapshot dated ${snapshotDate}`;
  if (!counts.total) {
    return `EPA lists no currently certified hybrid wood-stove model line ${dated}.`;
  }
  const noun = counts.total === 1 ? "model line" : "model lines";
  return `EPA lists ${formatCount(counts.total)} currently certified hybrid wood-stove ${noun} ${dated}: ${formatCount(counts.small)} small, ${formatCount(counts.mid)} mid, ${formatCount(counts.large)} large, and ${blankClause(counts.not_listed)}.`;
}

export function hybridSourceSentence(snapshotDate) {
  return `Source: EPA Certified Wood Heater Database, snapshot ${snapshotDate}.`;
}

export function hybridSentences(stoves, snapshotDate) {
  return [
    hybridBandSentence(stoves, snapshotDate),
    hybridCutoffSentence(),
    hybridSourceSentence(snapshotDate),
  ];
}

export function hybridBandTableRows(stoves) {
  const counts = hybridBandCounts(stoves);
  const rules = hybridBandRules();
  return [
    { id: "small", label: HYBRID_SIZE_LABELS.small, rule: rules.small, count: counts.small },
    { id: "mid", label: HYBRID_SIZE_LABELS.mid, rule: rules.mid, count: counts.mid },
    { id: "large", label: HYBRID_SIZE_LABELS.large, rule: rules.large, count: counts.large },
    { id: "not_listed", label: HYBRID_SIZE_LABELS.not_listed, rule: rules.not_listed, count: counts.not_listed },
  ];
}

export function hybridBandCaption() {
  return `Currently certified hybrid wood-stove model lines by listed firebox volume. ${hybridCutoffSentence()}`;
}

export function hybridPreviousLead(stoves) {
  const previous = woodSubtype(stoves, "Hybrid").previous;
  if (!previous.length) return "No previously certified hybrid wood-stove model line is in this snapshot.";
  const noun = previous.length === 1 ? "model line is" : "model lines are";
  const base = `${formatCount(previous.length)} previously certified hybrid wood-stove ${noun} in the table below.`;
  const missing = previous.filter((stove) => listedHybridFirebox(stove) == null);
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

function heatEnds(stove) {
  const low = finite(stove?.btuLow);
  const high = finite(stove?.btuHigh);
  if (low != null || high != null) return { btuLow: low, btuHigh: high };
  const max = finite(stove?.btuMax);
  if (max == null) return { btuLow: null, btuHigh: null };
  return { btuLow: max, btuHigh: max };
}

export function hybridRecord(stove, index) {
  const heat = heatEnds(stove);
  const firebox = finite(stove?.firebox);
  const listed = stove?.fireboxStatus === "listed" && firebox != null;
  return {
    stove,
    index,
    test: {
      emission: finite(stove?.emission),
      emissionUnit: stove?.emissionUnit || "",
      efficiency: finite(stove?.efficiency),
      btuLow: heat.btuLow,
      btuHigh: heat.btuHigh,
      firebox: listed ? firebox : null,
      fireboxStatus: listed ? "listed" : (stove?.fireboxStatus || "not_listed"),
      subtype: stove?.subtype || "",
    },
  };
}

export function hybridCurrentRows(stoves) {
  const rows = hybridModelLines(stoves).map((stove, index) => hybridRecord(stove, index));
  rows.sort((left, right) => compareInsertRows(flatInsertRow(left), flatInsertRow(right), HYBRID_SORT));
  return rows;
}

export function hybridFlags(rows) {
  const coverage = fieldCoverage(rows);
  return {
    heat: coverage.heat > 0,
    firebox: coverage.firebox > 0,
    coverage,
  };
}

export function hybridRowView(row) {
  const flat = flatInsertRow(row);
  const stove = row.stove;
  const band = hybridSizeBand(stove);
  return {
    model: stove.model,
    modelUrl: stove.url,
    insertFlag: stove.insertFlag === true,
    manufacturer: stove.manufacturer || "Not listed",
    emission: flat.emission == null ? "Not listed" : formatNumber(flat.emission, 3),
    efficiency: flat.efficiency == null ? "Not listed" : `${formatNumber(flat.efficiency, 2)}%`,
    heat: heatText(stove),
    firebox: fireboxText(stove),
    size: HYBRID_SIZE_LABELS[band],
    fuel: stove.fuel || "Not listed",
    attrs: { ...rowAttributes(flat), "data-size": band },
  };
}

/** Same blank-field placement as the efficiency and emission list filters. */
export function placeHybridRow(flat, filters) {
  const heatActive = filters?.heatMin != null || filters?.heatMax != null;
  const boxActive = filters?.fireboxMin != null || filters?.fireboxMax != null;
  const heatMissing = flat.btuLow == null && flat.btuHigh == null;
  const boxMissing = flat.firebox == null;
  const relaxed = {
    subtype: filters?.subtype || "",
    heatMin: heatActive && heatMissing ? null : (filters?.heatMin ?? null),
    heatMax: heatActive && heatMissing ? null : (filters?.heatMax ?? null),
    fireboxMin: boxActive && boxMissing ? null : (filters?.fireboxMin ?? null),
    fireboxMax: boxActive && boxMissing ? null : (filters?.fireboxMax ?? null),
  };
  if (!matchesInsertFilters(flat, relaxed)) return "hide";
  if ((heatActive && heatMissing) || (boxActive && boxMissing)) return "unreported";
  return "match";
}

export function hybridCaption(mode) {
  const found = SORT_MODES.find((item) => item.value === mode) || SORT_MODES[0];
  return `Currently certified hybrid wood-stove model lines, ${found.caption}`;
}

export function hybridStatusText(shown, total, unreported = 0) {
  const noun = total === 1 ? "model line" : "model lines";
  const base = shown === total
    ? `${formatCount(total)} currently certified ${noun}.`
    : `Showing ${formatCount(shown)} of ${formatCount(total)} currently certified ${noun}.`;
  if (!unreported) return base;
  const extra = unreported === 1 ? "model line is" : "model lines are";
  return `${base} ${formatCount(unreported)} ${extra} under Not listed because a filtered field is blank.`;
}

export function hybridFilterHelp(flags) {
  const parts = ["The table starts with every currently certified hybrid wood-stove model line. Filters narrow it in your browser."];
  if (flags?.heat) parts.push("Heat output matches when the listed range overlaps the minimum and maximum.");
  if (flags?.firebox) parts.push("Firebox volume matches when the listed cubic feet are inside the minimum and maximum, including the ends.");
  parts.push("A blank cell does not match a number and is not zero. Model lines with that field blank stay under Not listed.");
  return parts.join(" ");
}

export function hybridFinderHeading(flags) {
  if (flags?.heat && flags?.firebox) return "Filter by heat output and firebox";
  if (flags?.heat) return "Filter by heat output";
  if (flags?.firebox) return "Filter by firebox";
  return "Sort the hybrid wood stove list";
}

export function hybridNotes() {
  const small = volumeWords(HYBRID_SMALL_MAX);
  const mid = volumeWords(HYBRID_MID_MAX);
  return [
    "Hybrid is the EPA subtype on the row. This page does not reclassify stoves.",
    `Small, mid, and large are this page's labels for the listed firebox volume, using ${small} and ${mid}.`,
    "A blank firebox volume is Not listed. It is not zero. The model line stays in the table.",
    "Medians use currently certified hybrid wood-stove rows. A blank efficiency or emission is left out of that median.",
    "The filter and the column sort run in the browser. Without that script, the table lists every currently certified model line.",
    "Each model line shows the primary EPA row: the currently certified row with the lowest listed emission rate.",
  ];
}
