// Sort, filter, and cord-to-BTU figures for the firewood heat-value page.
// Every number comes from the committed extension table, which cites USDA
// Forest Service Leaflet No. 559. This module does not invent a species,
// a hardwood or softwood class, or a heat value.
import { formatNumber } from "./format.js";

export const FIREWOOD_TITLE = "Firewood BTU table and cord calculator";
export const FIREWOOD_TITLE_LIMIT = 65;
export const FIREWOOD_DESCRIPTION = "Sort and filter the cited firewood BTU table, then convert cords to million BTU with an optional stove efficiency estimate.";
export const FIREWOOD_TABLE_CAPTION = "Fuel values of wood from the University of Arkansas extension table. The committed table has no hardwood or softwood column.";
export const FIREWOOD_EXAMPLE_CORDS = 1;

export function firewoodRows(rows) {
  return [...(rows || [])].sort((a, b) => b.btuHigh - a.btuHigh || b.btuLow - a.btuLow || a.species.localeCompare(b.species, "en"));
}

export function firewoodRatings(rows) {
  return [...new Set((rows || []).map((row) => row.overallRating).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en"));
}

export function firewoodHeatText(row) {
  if (!row) return "Not listed";
  if (row.btuLow === row.btuHigh) return formatNumber(row.btuHigh, 1);
  return `${formatNumber(row.btuLow, 1)} to ${formatNumber(row.btuHigh, 1)}`;
}

export function firewoodExample(rows) {
  const list = firewoodRows(rows);
  return list.find((row) => row.species === "Black Locust") || list[0] || null;
}

function finite(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

export function cordBtu(row, cords, efficiencyPercent) {
  const amount = finite(cords);
  if (!row || amount == null || amount < 0) return null;
  const low = finite(row.btuLow);
  const high = finite(row.btuHigh);
  if (low == null || high == null) return null;
  const totalLow = low * amount;
  const totalHigh = high * amount;
  const efficiency = finite(efficiencyPercent);
  const usable = efficiency != null && efficiency > 0 && efficiency <= 100
    ? { low: totalLow * (efficiency / 100), high: totalHigh * (efficiency / 100) }
    : null;
  return { cords: amount, totalLow, totalHigh, usable, efficiency: usable ? efficiency : null };
}

export function millionBtuText(low, high) {
  if (low == null || high == null) return "Not listed";
  if (low === high) return `${formatNumber(low, 2)} million BTU`;
  return `${formatNumber(low, 2)} to ${formatNumber(high, 2)} million BTU`;
}

export function firewoodExampleSentence(rows) {
  const example = firewoodExample(rows);
  if (!example) return "The committed firewood table has no species row.";
  const result = cordBtu(example, FIREWOOD_EXAMPLE_CORDS, null);
  return `One cord of ${example.species} is ${millionBtuText(result.totalLow, result.totalHigh)} from the published ${firewoodHeatText(example)} million BTU per cord figure. That total is the table value times one cord, not a stove measurement.`;
}
