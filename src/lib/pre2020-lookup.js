// Previously certified room-heater lookup for the certified-before-2020 page.
// The EPA export has no certification date. This page treats previously
// certified as the snapshot field for a line that was not in the in-production
// result. Figures come from the committed catalog. This module does not fetch EPA.
import { formatCount, formatNumber } from "./format.js";
import { nspsValueLabel } from "./nsps-2020.js";

export const PRE2020_TITLE = "Certified before 2020 lookup: status, g/hr, NSPS";
export const PRE2020_TITLE_LIMIT = 65;
export const PRE2020_DESCRIPTION = "Look up a previously certified EPA model line for certification status, grams per hour, HHV efficiency, and 2020 NSPS compliance.";
export const PRE2020_TABLE_CAPTION = "Previously certified room-heater model lines in this snapshot. The export has no certification date. Previously certified means the line was not in the in-production result.";

function finite(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

export function previousRoomLines(stoves) {
  return (stoves || [])
    .filter((stove) => stove && stove.category === "room" && stove.current !== true && stove.url && stove.model)
    .sort((left, right) => String(left.model).localeCompare(String(right.model), "en") || String(left.id).localeCompare(String(right.id)));
}

export function pre2020Example(stoves) {
  const lines = previousRoomLines(stoves).filter((stove) => finite(stove.emission) != null);
  return lines[0] || previousRoomLines(stoves)[0] || null;
}

export function pre2020RowView(stove) {
  const emission = finite(stove?.emission);
  const efficiency = finite(stove?.efficiency);
  return {
    id: stove.id,
    model: stove.model,
    manufacturer: stove.manufacturer || "Not listed",
    url: stove.url,
    status: "Previously certified",
    emission: emission == null ? "Not listed" : `${formatNumber(emission, 3)} ${stove.emissionUnit || ""}`.trim(),
    efficiency: efficiency == null ? "Not listed" : `${formatNumber(efficiency, 2)}%`,
    nsps: nspsValueLabel(stove.nsps2020),
    search: `${stove.model || ""} ${stove.manufacturer || ""}`.toLowerCase(),
  };
}

export function pre2020ExampleSentence(stoves, snapshotDate) {
  const example = pre2020Example(stoves);
  if (!example) {
    return `The snapshot dated ${snapshotDate} has no previously certified room-heater model line.`;
  }
  const view = pre2020RowView(example);
  const name = [example.manufacturer, example.model].filter(Boolean).join(" ");
  return `One previously certified room-heater model line in the snapshot dated ${snapshotDate} is ${name}: ${view.emission}, HHV efficiency ${view.efficiency}, 2020 NSPS ${view.nsps}.`;
}

export function pre2020CountSentence(stoves) {
  const count = previousRoomLines(stoves).length;
  const noun = count === 1 ? "model line" : "model lines";
  return `This lookup searches ${formatCount(count)} previously certified room-heater ${noun} in the committed snapshot.`;
}
