import { formatCount, formatNumber } from "./format.js";

// Home-page comparison of currently certified model lines.
//
// Catalytic, non-catalytic, and hybrid are wood-stove model lines, the same
// filter as those list pages. Pellet is the EPA type Pellet Stove, including
// every pellet subtype. A category with no currently certified model line is
// omitted. Counts and figures use the model line, the row the linked list
// shows. A blank efficiency or g/hr emission is left out of the median,
// highest, and lowest. It is not zero. Nothing here is fetched from EPA.

export const NOT_LISTED = "not listed";

export const EFFICIENCY_COMPARISON_CAPTION = "Wood stove efficiency ratings comparison";

export const COMPARISON_NOTE = "The count is currently certified model lines, the same lines as the linked list. Median HHV efficiency, highest HHV efficiency, and lowest g/hr emission use the figure listed on each model line. A blank cell is not listed, not zero. Catalytic, non-catalytic, and hybrid rows are wood stoves. The pellet row is the EPA type Pellet Stove.";

const CATEGORIES = [
  {
    id: "catalytic",
    label: "Catalytic",
    phrase: "catalytic wood stoves",
    href: "/catalytic-wood-stoves/",
    match(stove) {
      return stove.category === "room" && stove.type === "Wood Stove" && stove.subtype === "Catalytic Stove";
    },
  },
  {
    id: "non-catalytic",
    label: "Non-catalytic",
    phrase: "non-catalytic wood stoves",
    href: "/non-catalytic-wood-stoves/",
    match(stove) {
      return stove.category === "room" && stove.type === "Wood Stove" && stove.subtype === "Non-Catalytic Stove";
    },
  },
  {
    id: "hybrid",
    label: "Hybrid",
    phrase: "hybrid wood stoves",
    href: "/hybrid-wood-stoves/",
    match(stove) {
      return stove.category === "room" && stove.type === "Wood Stove" && stove.subtype === "Hybrid";
    },
  },
  {
    id: "pellet",
    label: "Pellet",
    phrase: "pellet stoves",
    href: "/pellet-stoves/",
    match(stove) {
      return stove.type === "Pellet Stove";
    },
  },
];

export function comparisonCategories() {
  return CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    phrase: category.phrase,
    href: category.href,
  }));
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  if (count === 0) return null;
  const mid = Math.floor(count / 2);
  if (count % 2) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function listed(value) {
  if (value == null || Number.isNaN(Number(value))) return null;
  return Number(value);
}

function summarize(stoves, category) {
  const lines = [];
  const efficiencies = [];
  const emissions = [];
  for (const stove of stoves || []) {
    if (!stove?.current || !category.match(stove)) continue;
    lines.push(stove);
    const efficiency = listed(stove.efficiency);
    if (efficiency != null) efficiencies.push(efficiency);
    if (stove.emissionUnit === "g/hr") {
      const emission = listed(stove.emission);
      if (emission != null) emissions.push(emission);
    }
  }
  return {
    id: category.id,
    label: category.label,
    phrase: category.phrase,
    href: category.href,
    models: lines.length,
    medianEfficiency: median(efficiencies),
    highestEfficiency: efficiencies.length ? Math.max(...efficiencies) : null,
    lowestEmission: emissions.length ? Math.min(...emissions) : null,
    efficiencyN: efficiencies.length,
    emissionN: emissions.length,
  };
}

export function efficiencyComparison(stoves) {
  return CATEGORIES.map((category) => summarize(stoves, category)).filter((row) => row.models > 0);
}

export function efficiencyCell(value) {
  const number = formatNumber(value, 2);
  return number == null ? NOT_LISTED : `${number}%`;
}

export function emissionCell(value) {
  const number = formatNumber(value, 3);
  return number == null ? NOT_LISTED : `${number} g/hr`;
}

export function modelsCell(count) {
  return formatCount(count);
}

function joinList(parts) {
  if (parts.length <= 1) return parts[0] || "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

export function comparisonSentence(rows) {
  if (!rows?.length) {
    return "This snapshot lists no currently certified catalytic, non-catalytic, hybrid, or pellet model lines.";
  }
  const parts = rows.map((row) => {
    const value = row.medianEfficiency == null ? NOT_LISTED : `${formatNumber(row.medianEfficiency, 2)} percent`;
    return `${value} for ${row.phrase}`;
  });
  return `Median HHV efficiency among currently certified model lines is ${joinList(parts)}.`;
}

export function comparisonSource(snapshotDate) {
  return `Source: EPA Certified Wood Heater Database, committed snapshot ${snapshotDate}.`;
}

export function comparisonAnswer(baseSentences, rows) {
  const fact = comparisonSentence(rows);
  const base = Array.isArray(baseSentences) ? baseSentences : [];
  if (!base.length) return [fact];
  const last = base[base.length - 1];
  if (String(last).startsWith("Source:")) return [...base.slice(0, -1), fact, last];
  return [...base, fact];
}
