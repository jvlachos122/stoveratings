// Title, certified-count line, and one worked example for the stove lookup.
// Figures come from the committed catalog. This module does not fetch EPA.
import { fireboxText, formatCount, formatNumber, heatText } from "./format.js";
import { modelNumberLabels } from "./model-number-aliases.js";
import { nspsValueLabel } from "./nsps-2020.js";

export const LOOKUP_TITLE = "EPA certified wood stove lookup: status, g/hr, efficiency, NSPS";
export const LOOKUP_H1 = "Is my stove EPA certified?";
export const LOOKUP_TITLE_LIMIT = 65;
export const LOOKUP_DESCRIPTION = "Look up a model number for EPA certification pass or fail, grams per hour, HHV efficiency, firebox, heat output, and 2020 NSPS compliance.";
export const LOOKUP_EXAMPLE_CAPTION = "Worked example from one EPA model line. The model number is printed in that model cell. The status, grams per hour, HHV efficiency, firebox, heat output, and 2020 NSPS are the figures on the line.";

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

function exampleToken(model) {
  const labels = modelNumberLabels(model);
  const words = labels.filter((label) => !/\s/.test(label));
  const pool = words.length ? words : labels;
  const mixed = pool.filter((label) => /[a-z]/i.test(label) && /\d/.test(label));
  const choices = mixed.length ? mixed : pool;
  return [...choices].sort((a, b) => a.length - b.length || a.localeCompare(b))[0] || "";
}

function byExample(left, right) {
  if (left.stove.current !== right.stove.current) return left.stove.current ? -1 : 1;
  const maker = String(left.stove.manufacturer || "").localeCompare(String(right.stove.manufacturer || ""), "en");
  if (maker) return maker;
  const model = String(left.stove.model || "").localeCompare(String(right.stove.model || ""), "en");
  if (model) return model;
  return String(left.stove.id || "").localeCompare(String(right.stove.id || ""));
}

/** One room-heater line with a printed model number, a g/hr emission, and an HHV efficiency. */
export function lookupExample(stoves) {
  const pool = [];
  for (const stove of stoves || []) {
    if (!stove || stove.category !== "room") continue;
    if (stove.emissionUnit !== "g/hr" || typeof stove.emission !== "number" || !Number.isFinite(stove.emission)) continue;
    if (typeof stove.efficiency !== "number" || !Number.isFinite(stove.efficiency)) continue;
    const token = exampleToken(stove.model);
    if (!token) continue;
    pool.push({ stove, token });
  }
  pool.sort(byExample);
  const picked = pool[0];
  if (!picked) return null;
  return {
    id: picked.stove.id,
    token: picked.token,
    model: picked.stove.model,
    manufacturer: picked.stove.manufacturer || "",
    url: picked.stove.url || "",
    current: picked.stove.current === true,
    emission: picked.stove.emission,
    efficiency: picked.stove.efficiency,
    firebox: fireboxText(picked.stove),
    heat: heatText(picked.stove),
    nsps: nspsValueLabel(picked.stove.nsps2020),
  };
}

export function lookupExampleSentences(stoves, snapshotDate) {
  const example = lookupExample(stoves);
  const source = `Source: EPA Certified Wood Heater Database, snapshot ${snapshotDate}.`;
  if (!example) {
    return [
      "This lookup returns certification status, grams per hour, and HHV efficiency for a model number printed in an EPA model cell.",
      `The snapshot dated ${snapshotDate} has no room-heater model line with a model number, a g/hr emission, and an HHV efficiency together.`,
      source,
    ];
  }
  const status = example.current ? "currently certified" : "previously certified";
  const name = [example.manufacturer, example.model].filter(Boolean).join(" ");
  return [
    `The model number ${example.token} is printed in the EPA model cell for ${name}, which the snapshot dated ${snapshotDate} lists as ${status}.`,
    `That model line lists ${formatNumber(example.emission, 3)} grams per hour, ${formatNumber(example.efficiency, 2)} percent HHV efficiency, and 2020 NSPS ${example.nsps}.`,
    source,
  ];
}
