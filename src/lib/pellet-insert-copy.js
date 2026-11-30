// Title and answer for the pellet stove insert page.
// Counts come from the committed catalog. This module does not fetch EPA.
import { formatCount } from "./format.js";

export const PELLET_INSERT_H1 = "Pellet stove inserts";
export const PELLET_INSERT_TITLE_LIMIT = 65;

const SUBTYPE_WORDS = [
  ["Catalytic Stove", "catalytic"],
  ["Non-Catalytic Stove", "non-catalytic"],
  ["Hybrid", "hybrid"],
];

function joinAnd(parts) {
  if (parts.length <= 1) return parts[0] || "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
}

export function pelletInsertTitle(currentLines) {
  const lines = currentLines || [];
  const words = SUBTYPE_WORDS.filter(([subtype]) => lines.some((stove) => stove.subtype === subtype)).map(([, word]) => word);
  const list = joinAnd(words);
  const n = formatCount(lines.length);
  const candidates = [
    list ? `${PELLET_INSERT_H1}: ${n} EPA-certified, ${list}` : `${PELLET_INSERT_H1}: ${n} EPA-certified`,
    list ? `${PELLET_INSERT_H1}: ${n} certified, ${list}` : `${PELLET_INSERT_H1}: ${n} certified`,
    `${PELLET_INSERT_H1}: ${n} EPA-certified`,
    PELLET_INSERT_H1,
  ];
  return candidates.find((title) => title.length <= PELLET_INSERT_TITLE_LIMIT) || PELLET_INSERT_H1;
}

export function pelletInsertSentences(groups, snapshotDate) {
  const current = Array.isArray(groups?.current) ? groups.current.length : 0;
  const previous = Array.isArray(groups?.previous) ? groups.previous.length : 0;
  return [
    `Pellet stove inserts: EPA lists ${formatCount(current)} currently certified pellet-stove model lines and ${formatCount(previous)} previously certified pellet-stove model lines whose names indicate an insert.`,
    "EPA's export has no insert field. The label on each row is name indicates insert, based on the model name.",
    `Source: EPA Certified Wood Heater Database, snapshot ${snapshotDate}.`,
  ];
}
