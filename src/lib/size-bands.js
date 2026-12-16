// Small, mid, and large bands from the EPA Firebox Volume field.
// The cut-offs are this site's reading of the listed cubic feet.
// A blank or not-applicable cell is not a volume and is not zero.
// This module does not fetch EPA.
import { formatCount, formatNumber } from "./format.js";

/** Listed cubic feet at or under this value are small, including a listed zero. */
export const SMALL_MAX = 2;
/** Listed cubic feet above the small cut-off and at or under this value are mid. */
export const MID_MAX = 3;

export const SIZE_LABELS = {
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
export function listedFirebox(item) {
  if (!item || item.fireboxStatus !== "listed") return null;
  return finite(item.firebox);
}

export function sizeBand(item) {
  const volume = listedFirebox(item);
  if (volume == null) return "not_listed";
  if (volume <= SMALL_MAX) return "small";
  if (volume <= MID_MAX) return "mid";
  return "large";
}

export function sizeLabel(item) {
  return SIZE_LABELS[sizeBand(item)];
}

export function bandRules() {
  const small = volumeWords(SMALL_MAX);
  const mid = volumeWords(MID_MAX);
  return {
    small: `listed firebox of ${small} or less`,
    mid: `more than ${small} and at most ${mid}`,
    large: `more than ${mid}`,
    not_listed: "no firebox volume listed",
  };
}

export function cutoffSentence() {
  const rules = bandRules();
  return `Small is a ${rules.small}, mid is ${rules.mid}, and large is ${rules.large}, from this page's reading of the EPA Firebox Volume field.`;
}

export function bandCounts(items) {
  const counts = { small: 0, mid: 0, large: 0, not_listed: 0, total: 0 };
  for (const item of items || []) {
    counts.total += 1;
    counts[sizeBand(item)] += 1;
  }
  return counts;
}

export function hasListedFirebox(items) {
  return (items || []).some((item) => listedFirebox(item) != null);
}

export function bandTableRows(items) {
  const counts = bandCounts(items);
  const rules = bandRules();
  return [
    { id: "small", label: SIZE_LABELS.small, rule: rules.small, count: counts.small },
    { id: "mid", label: SIZE_LABELS.mid, rule: rules.mid, count: counts.mid },
    { id: "large", label: SIZE_LABELS.large, rule: rules.large, count: counts.large },
    { id: "not_listed", label: SIZE_LABELS.not_listed, rule: rules.not_listed, count: counts.not_listed },
  ];
}

function blankClause(count) {
  if (count === 0) return "none with the firebox volume left blank";
  return `${formatCount(count)} with no firebox volume listed`;
}

export function bandCountSentence(noun, items, snapshotDate) {
  const counts = bandCounts(items);
  const dated = `in the snapshot dated ${snapshotDate}`;
  const plural = counts.total === 1 ? noun : `${noun}s`;
  if (!counts.total) return `EPA lists no ${noun} ${dated}.`;
  return `EPA lists ${formatCount(counts.total)} ${plural} ${dated}: ${formatCount(counts.small)} small, ${formatCount(counts.mid)} mid, ${formatCount(counts.large)} large, and ${blankClause(counts.not_listed)}.`;
}
