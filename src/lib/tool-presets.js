// Quick-fill presets for the lookup and compare tools.
// Every chip is a model number or model line printed in the committed snapshot.
// Preferred queries are kept only when that snapshot still contains a match.
// This module does not fetch EPA.
import { fireboxText, heatText } from "./format.js";
import { nspsValueLabel } from "./nsps-2020.js";

function compactModelKey(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function modelLabels(model) {
  const text = String(model || "").trim();
  if (!text) return [];
  const labels = [];
  for (const piece of text.split(/\s*(?:,|;|:|\(|\)|\band\b)\s*/i)) {
    const value = piece.trim().replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
    if (!value || value === text || !/\d/.test(value) || /^\d{1,2}$/.test(value)) continue;
    if (!text.includes(value)) continue;
    labels.push(value);
  }
  return labels;
}

export const LOOKUP_PRESET_LIMIT = 6;
export const COMPARE_PRESET_LIMIT = 3;
export const COMPARE_INDEX_TITLE = "Compare EPA model lines: status, g/hr, NSPS";
export const COMPARE_INDEX_TITLE_LIMIT = 65;
export const COMPARE_INDEX_DESCRIPTION = "Compare two EPA model lines for certification status, grams per hour, HHV efficiency, and 2020 NSPS compliance.";

// Search strings from model-number queries. A string is used only when a
// committed EPA model cell still contains those letters and digits.
export const PREFERRED_LOOKUP_QUERIES = [
  "52i",
  "HP42-Alpine",
  "GCI60",
  "3 CB",
  "52i-TC",
  "HP41",
];

export const PREFERRED_COMPARE_QUERIES = [
  ["52i", "52i-TC"],
  ["HP41", "HP42-Alpine"],
  ["GCI60", "52i-TC"],
];

function roomLines(stoves) {
  return (stoves || []).filter((stove) => stove && stove.category === "room" && stove.url && stove.model);
}

function cellTokens(stove) {
  const text = String(stove?.model || "");
  const tokens = new Set(modelLabels(text).map((label) => compactModelKey(label)));
  for (const piece of text.split(/[\s,;:()/]+/)) {
    const key = compactModelKey(piece);
    if (key.length >= 2) tokens.add(key);
  }
  const whole = compactModelKey(text);
  if (whole.length >= 2) tokens.add(whole);
  return tokens;
}

function matchesQuery(stove, query) {
  const text = String(query || "").trim();
  if (!text) return false;
  if (String(stove.model || "").toLowerCase() === text.toLowerCase()) return true;
  const key = compactModelKey(text);
  if (key.length < 2) return false;
  return cellTokens(stove).has(key);
}

function byPreset(left, right) {
  if (left.current !== right.current) return left.current ? -1 : 1;
  const maker = String(left.manufacturer || "").localeCompare(String(right.manufacturer || ""), "en");
  if (maker) return maker;
  const model = String(left.model || "").localeCompare(String(right.model || ""), "en");
  if (model) return model;
  return String(left.id || "").localeCompare(String(right.id || ""));
}

function pickMatch(stoves, query) {
  const hits = roomLines(stoves).filter((stove) => matchesQuery(stove, query)).sort(byPreset);
  return hits[0] || null;
}

function fallbackToken(stove) {
  const labels = modelLabels(stove.model).filter((label) => !/\s/.test(label));
  const mixed = labels.filter((label) => /[a-z]/i.test(label) && /\d/.test(label));
  const pool = mixed.length ? mixed : labels;
  return [...pool].sort((a, b) => a.length - b.length || a.localeCompare(b, "en"))[0] || "";
}

function presetFromStove(stove, query) {
  return {
    query,
    label: query,
    id: stove.id,
    model: stove.model,
    manufacturer: stove.manufacturer || "",
    url: stove.url,
    current: stove.current === true,
    emission: stove.emission,
    emissionUnit: stove.emissionUnit || "",
    efficiency: stove.efficiency,
    firebox: fireboxText(stove),
    heat: heatText(stove),
    nsps: nspsValueLabel(stove.nsps2020),
  };
}

export function lookupPresets(stoves) {
  const picked = [];
  const seen = new Set();
  for (const query of PREFERRED_LOOKUP_QUERIES) {
    const stove = pickMatch(stoves, query);
    if (!stove || seen.has(query.toLowerCase())) continue;
    seen.add(query.toLowerCase());
    picked.push(presetFromStove(stove, query));
    if (picked.length === LOOKUP_PRESET_LIMIT) return picked;
  }
  const fallback = roomLines(stoves)
    .filter((stove) => stove.current && fallbackToken(stove))
    .sort(byPreset);
  for (const stove of fallback) {
    const query = fallbackToken(stove);
    if (!query || seen.has(query.toLowerCase())) continue;
    if (!matchesQuery(stove, query)) continue;
    seen.add(query.toLowerCase());
    picked.push(presetFromStove(stove, query));
    if (picked.length === LOOKUP_PRESET_LIMIT) break;
  }
  return picked;
}

function pairFromQueries(stoves, leftQuery, rightQuery) {
  const left = pickMatch(stoves, leftQuery);
  const right = pickMatch(stoves, rightQuery);
  if (!left || !right || left.id === right.id) return null;
  return {
    leftQuery,
    rightQuery,
    label: `${leftQuery} and ${rightQuery}`,
    left: presetFromStove(left, leftQuery),
    right: presetFromStove(right, rightQuery),
  };
}

export function comparePresets(stoves) {
  const picked = [];
  const seen = new Set();
  for (const [leftQuery, rightQuery] of PREFERRED_COMPARE_QUERIES) {
    const pair = pairFromQueries(stoves, leftQuery, rightQuery);
    if (!pair) continue;
    const key = [pair.left.id, pair.right.id].sort().join("\0");
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(pair);
    if (picked.length === COMPARE_PRESET_LIMIT) return picked;
  }
  const lines = lookupPresets(stoves);
  for (let i = 0; i + 1 < lines.length && picked.length < COMPARE_PRESET_LIMIT; i += 2) {
    const pair = pairFromQueries(stoves, lines[i].query, lines[i + 1].query);
    if (!pair) continue;
    const key = [pair.left.id, pair.right.id].sort().join("\0");
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(pair);
  }
  return picked;
}

export function compareExamplePair(stoves) {
  return comparePresets(stoves)[0] || null;
}
