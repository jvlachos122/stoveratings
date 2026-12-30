// Similar certified model lines for a stove page.
// Peers share the EPA category and type, list a heat-output figure, and are
// ordered by the smallest absolute difference in heat-output midpoint.
// Figures come from the committed catalog. This module does not fetch EPA.
import { emissionText, efficiencyText, heatText } from "./format.js";

export const SIMILAR_CERTIFIED_LIMIT = 5;
export const RMH2_URL = "/stoves/liberator-rocket-heaters/rmh-2/";
export const RMH2_TITLE = "RMH-2 vs similar certified models";
export const RMH2_DESCRIPTION = "Compare RMH-2 with similar currently certified pellet stoves by listed heat output. EPA emission, efficiency, and certification figures are on this page.";

export function heatMidpoint(stove) {
  if (typeof stove?.btuLow === "number" && typeof stove?.btuHigh === "number") {
    return (stove.btuLow + stove.btuHigh) / 2;
  }
  if (typeof stove?.btuMax === "number") return stove.btuMax;
  if (typeof stove?.btuLow === "number") return stove.btuLow;
  if (typeof stove?.btuHigh === "number") return stove.btuHigh;
  return null;
}

export function similarCertifiedModels(stove, stoves, limit = SIMILAR_CERTIFIED_LIMIT) {
  const origin = heatMidpoint(stove);
  if (!stove || origin == null) return [];
  return (stoves || [])
    .filter((item) => (
      item
      && item.id !== stove.id
      && item.current === true
      && item.category === stove.category
      && item.type === stove.type
      && heatMidpoint(item) != null
      && item.url
    ))
    .map((item) => ({ item, diff: Math.abs(heatMidpoint(item) - origin) }))
    .sort((left, right) => left.diff - right.diff || String(left.item.model).localeCompare(String(right.item.model), "en") || String(left.item.id).localeCompare(String(right.item.id)))
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function similarCertifiedCaption(stove, snapshotDate) {
  const type = stove?.type ? String(stove.type).toLowerCase() : "model line";
  return `This model line and currently certified ${type} lines with the nearest listed heat-output midpoint. Snapshot ${snapshotDate}.`;
}

export function similarCertifiedRow(stove) {
  return {
    url: stove.url,
    model: stove.model,
    manufacturer: stove.manufacturer || "Not listed",
    status: stove.current ? "Currently certified" : "Previously certified",
    heat: heatText(stove),
    emission: stove.emission == null ? "Not listed" : emissionText(stove.emission, stove.emissionUnit),
    efficiency: stove.efficiency == null ? "Not listed" : efficiencyText(stove.efficiency),
  };
}

export function isRmh2(stove) {
  return stove?.url === RMH2_URL;
}
