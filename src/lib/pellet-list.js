// Pellet-stove list filters. Firebox volume is included only when EPA lists cubic feet.
// Figures come from the committed catalog. This module does not fetch EPA.
import { formatCount } from "./format.js";
import { SORT_MODES } from "./insert-finder.js";
import { pelletStoves } from "./lists.js";
import { hasListedFirebox, bandCountSentence } from "./size-bands.js";

export function pelletModelLines(stoves) {
  return pelletStoves(stoves).current;
}

export function pelletFireboxListed(stoves) {
  return hasListedFirebox(pelletModelLines(stoves));
}

export function pelletCaption(mode) {
  const found = SORT_MODES.find((item) => item.value === mode) || SORT_MODES[0];
  return `Currently certified pellet-stove model lines, ${found.caption}`;
}

export function pelletSortModes(listedFirebox) {
  if (listedFirebox) return SORT_MODES;
  return SORT_MODES.filter((mode) => !mode.value.startsWith("firebox"));
}

export function pelletFilterHelp(flags) {
  const parts = ["The table starts with every currently certified pellet-stove model line. Filters narrow it in your browser."];
  if (flags?.heat) parts.push("Heat output matches when the listed range overlaps the minimum and maximum.");
  if (flags?.firebox) parts.push("Firebox volume matches when the listed cubic feet are inside the minimum and maximum, including the ends.");
  if (!flags?.firebox) {
    parts.push("EPA does not list a firebox volume in cubic feet for these lines, so there is no firebox filter and no small, mid, or large band.");
  }
  parts.push(flags?.firebox
    ? "A blank cell does not match a number and is not zero. Model lines with that field blank stay under Not listed."
    : "A blank heat output does not match a number and is not zero.");
  return parts.join(" ");
}

export function pelletNoscript() {
  return "The filter and the column sort run in your browser. The table lists every currently certified pellet-stove model line without that script.";
}

export function pelletListSentences(stoves, snapshotDate) {
  const lines = pelletModelLines(stoves);
  const dated = `in the snapshot dated ${snapshotDate}`;
  const source = `Source: EPA Certified Wood Heater Database, snapshot ${snapshotDate}.`;
  if (!lines.length) {
    return [`EPA lists no currently certified pellet-stove model line ${dated}.`, source];
  }
  if (!pelletFireboxListed(stoves)) {
    const noun = lines.length === 1 ? "model line" : "model lines";
    return [
      `EPA lists ${formatCount(lines.length)} currently certified pellet-stove ${noun} ${dated}; EPA does not list a firebox volume in cubic feet for those lines, so this page has no small, mid, or large band and no firebox filter.`,
      source,
    ];
  }
  return [bandCountSentence("currently certified pellet-stove model line", lines, snapshotDate), source];
}
