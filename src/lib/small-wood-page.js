// Title and tiny-house section for the small wood stove page.
// Counts come from the committed catalog. This module does not fetch EPA.
import { formatBtu, formatCount, shortModel } from "./format.js";
import {
  SIZING_CAVEAT,
  fireboxLimitPhrase,
  fireboxVolumePhrase,
  heatHighs,
  modelLineCount,
  smallestRows,
  splitSmallWoodRows,
} from "./small-wood-stoves.js";

export const SMALL_WOOD_H1 = "Small wood stoves";
export const SMALL_WOOD_TITLE_LIMIT = 65;
export const TINY_HOUSE_H2 = "Wood stoves for tiny houses and small spaces";

function joinAnd(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

export function smallWoodTitle(stoves) {
  const lines = modelLineCount(splitSmallWoodRows(stoves).current);
  const n = formatCount(lines);
  const candidates = [
    `Small wood stoves: ${n} EPA-certified, firebox 1 cu ft or less`,
    `Small wood stoves: ${n} EPA-certified, 1 cu ft or less`,
    `Small wood stoves: ${n} EPA-certified`,
    SMALL_WOOD_H1,
  ];
  return candidates.find((title) => title.length <= SMALL_WOOD_TITLE_LIMIT) || SMALL_WOOD_H1;
}

export function smallWoodLead(stoves, snapshotDate) {
  const { current } = splitSmallWoodRows(stoves);
  const lines = modelLineCount(current);
  const lineWord = lines === 1 ? "model line" : "model lines";
  const rowWord = current.length === 1 ? "row" : "rows";
  return `Small wood stoves: EPA lists ${formatCount(lines)} currently certified ${lineWord} and ${formatCount(current.length)} currently certified room-heater ${rowWord} with a listed wood-stove firebox of ${fireboxLimitPhrase()} or less, in the snapshot dated ${snapshotDate}.`;
}

export function tinyHouseParagraph(stoves) {
  const { current } = splitSmallWoodRows(stoves);
  const lines = modelLineCount(current);
  const lineWord = lines === 1 ? "model line" : "model lines";
  const smallest = smallestRows(current);
  const box = smallest.length
    ? `The smallest listed firebox on those rows is ${fireboxVolumePhrase(smallest[0].firebox)}, on ${joinAnd(smallest.map((row) => shortModel(row.stove.model, 80)))}.`
    : "No currently certified row in this snapshot lists a wood-stove firebox in that range.";
  const { listed } = heatHighs(current);
  let heat;
  if (!listed.length) {
    heat = "EPA does not list a heat-output high on the currently certified rows in this list.";
  } else {
    const low = Math.min(...listed);
    const high = Math.max(...listed);
    heat = low === high
      ? `The high end of the listed heat output on those rows is ${formatBtu(low)} BTU/hr.`
      : `The high end of the listed heat output on those rows runs from ${formatBtu(low)} to ${formatBtu(high)} BTU/hr.`;
  }
  return `EPA lists ${formatCount(lines)} currently certified ${lineWord} with a firebox of ${fireboxLimitPhrase()} or less. ${box} ${heat} A blank heat-output cell is not listed by EPA and is not zero. ${SIZING_CAVEAT}`;
}
