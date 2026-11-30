// Title and certified-count line for the stove lookup page.
// Counts come from the committed catalog. This module does not fetch EPA.
import { formatCount } from "./format.js";

export const LOOKUP_TITLE = "EPA certified wood stove lookup: is my stove EPA certified?";
export const LOOKUP_H1 = "Is my stove EPA certified?";
export const LOOKUP_TITLE_LIMIT = 65;

export function certifiedRoomCounts(stoves) {
  let wood = 0;
  let pellet = 0;
  for (const stove of stoves || []) {
    if (!stove?.current) continue;
    if (stove.type === "Wood Stove") wood += 1;
    else if (stove.type === "Pellet Stove") pellet += 1;
  }
  return { wood, pellet };
}

export function lookupCountSentence(stoves) {
  const counts = certifiedRoomCounts(stoves);
  const wood = formatCount(counts.wood);
  const pellet = formatCount(counts.pellet);
  const woodNoun = counts.wood === 1 ? "model line" : "model lines";
  const pelletNoun = counts.pellet === 1 ? "model line" : "model lines";
  return `EPA lists ${wood} currently certified wood-stove ${woodNoun} and ${pellet} currently certified pellet-stove ${pelletNoun}.`;
}
