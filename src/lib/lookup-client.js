import { hydrateModelNumberIndex, modelNumberStatus, resolveModelNumberQuery } from "./model-number-aliases.js";

// Filler tokens match ALIAS_FILLER in src/lib/retail-aliases.js.
const ALIAS_FILLER = new Set(["wood", "stove", "stoves", "pellet", "pellets", "heater", "heaters", "epa", "certified"]);

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function aliasHit(entry, query) {
  if (!entry.alias) return false;
  if (entry.q === query) return true;
  const tokens = query.split(/[^a-z0-9.]+/).filter(Boolean).filter((token) => !ALIAS_FILLER.has(token));
  if (tokens.length < 2) return false;
  return entry.q.includes(query);
}

function appendResult(list, url, title, detail) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = url;
  link.textContent = title;
  item.append(link);
  const note = document.createElement("div");
  note.className = "small muted";
  note.textContent = detail;
  item.append(note);
  list.append(item);
}

function listedNumber(value, digits, suffix) {
  if (value == null || !Number.isFinite(Number(value))) return "not listed by EPA";
  return `${Number(Number(value).toFixed(digits))}${suffix || ""}`;
}

function fireboxFigure(stove) {
  if (!stove) return "not listed by EPA";
  if (stove.fireboxStatus === "not_applicable") return "Not applicable";
  if (stove.firebox == null || stove.fireboxStatus !== "listed") return "not listed by EPA";
  return `${listedNumber(stove.firebox, 3, "")} cu ft`;
}

function heatFigure(stove) {
  if (!stove) return "not listed by EPA";
  if (stove.btuLo != null && stove.btuHi != null && stove.btuLo !== stove.btuHi) {
    return `${Math.round(stove.btuLo).toLocaleString("en-US")}–${Math.round(stove.btuHi).toLocaleString("en-US")} BTU/hr`;
  }
  if (stove.btuLo != null) return `${Math.round(stove.btuLo).toLocaleString("en-US")} BTU/hr`;
  if (stove.btuMax != null) return `${Math.round(stove.btuMax).toLocaleString("en-US")} BTU/hr maximum`;
  return "not listed by EPA";
}

function nspsFigure(stove) {
  if (!stove || !stove.nsps) return "not listed by EPA";
  return stove.nsps;
}

function addDetailRow(table, label, value) {
  const tr = document.createElement("tr");
  const th = document.createElement("th");
  th.scope = "row";
  th.textContent = label;
  const td = document.createElement("td");
  td.textContent = value;
  tr.append(th, td);
  table.append(tr);
}

function modelDetail(match, stove) {
  const bits = [
    `${match.current ? "Currently certified" : "Previously certified"} model line: ${match.model}.`,
  ];
  if (match.matched.length) bits.push(`Model number in the EPA cell: ${match.matched.join(", ")}.`);
  bits.push(`EPA manufacturer: ${match.mfr || "not listed"}.`);
  if (stove) {
    bits.push(`Emission: ${stove.em == null ? "not listed by EPA" : `${listedNumber(stove.em, 3, "")} ${stove.emUnit || ""}`.trim()}.`);
    bits.push(`HHV efficiency: ${listedNumber(stove.eff, 2, "%")}.`);
    bits.push(`Firebox: ${fireboxFigure(stove)}.`);
    bits.push(`Heat output: ${heatFigure(stove)}.`);
    bits.push(`2020 NSPS: ${nspsFigure(stove)}.`);
  }
  return bits.join(" ");
}

export function mountLookup(document) {
  const input = document.querySelector("#lookup-q");
  const list = document.querySelector("#lookup-results");
  const status = document.querySelector("#lookup-status");
  const detail = document.querySelector("#lookup-detail");
  if (!input || !list || !status) return;
  let names = [];
  let modelIndex = null;
  let snapshot = "";
  const byId = new Map();
  let pending = "";

  function showDetail(matches) {
    if (!detail) return;
    clear(detail);
    if (matches.length !== 1) return;
    const stove = byId.get(matches[0].id);
    if (!stove) return;
    const table = document.createElement("table");
    const caption = document.createElement("caption");
    caption.textContent = snapshot
      ? `EPA figures for the matched model line, snapshot ${snapshot}`
      : "EPA figures for the matched model line";
    table.append(caption);
    const body = document.createElement("tbody");
    table.append(body);
    addDetailRow(body, "Certification status", stove.current ? "Currently certified" : "Previously certified");
    addDetailRow(body, "Emission", stove.em == null ? "not listed by EPA" : `${listedNumber(stove.em, 3, "")} ${stove.emUnit || ""}`.trim());
    addDetailRow(body, "HHV efficiency", listedNumber(stove.eff, 2, "%"));
    addDetailRow(body, "Firebox", fireboxFigure(stove));
    addDetailRow(body, "Heat output", heatFigure(stove));
    addDetailRow(body, "2020 NSPS", nspsFigure(stove));
    addDetailRow(body, "Model line", stove.model);
    detail.append(table);
  }

  function render() {
    const typed = input.value.trim();
    const query = typed.toLowerCase();
    clear(list);
    if (detail) clear(detail);
    if (query.length < 2) {
      status.textContent = "Type at least two letters.";
      return;
    }
    if (modelIndex) {
      const result = resolveModelNumberQuery(modelIndex, typed);
      const versus = result.sides.length > 1;
      if (result.matches.length || versus) {
        status.textContent = modelNumberStatus(result, snapshot);
        for (const match of result.matches) {
          appendResult(list, match.url, match.model, modelDetail(match, byId.get(match.id)));
        }
        showDetail(result.matches);
        return;
      }
    }
    const matches = [];
    const seen = new Set();
    function take(entry) {
      if (seen.has(entry.id)) return;
      seen.add(entry.id);
      matches.push(entry);
    }
    for (const entry of names) {
      if (aliasHit(entry, query)) take(entry);
      if (matches.length === 25) break;
    }
    if (matches.length < 25) {
      for (const entry of names) {
        if (entry.alias) continue;
        if (entry.q.includes(query)) take(entry);
        if (matches.length === 25) break;
      }
    }
    if (!matches.length) {
      status.textContent = modelNumberStatus({ sides: [{ query: typed, matches: [] }] }, snapshot);
      return;
    }
    status.textContent = matches.length === 25
      ? "Showing the first 25 matching names."
      : `${matches.length} matching names.`;
    for (const entry of matches) {
      appendResult(
        list,
        entry.url,
        entry.n,
        `${entry.current ? "Currently certified" : "Previously certified"} model line: ${entry.model}. EPA manufacturer: ${entry.mfr || "not listed"}.`,
      );
    }
    if (matches.length === 1) showDetail([{ id: matches[0].id }]);
  }

  for (const button of document.querySelectorAll("[data-lookup-preset]")) {
    button.addEventListener("click", () => {
      input.value = button.getAttribute("data-lookup-preset") || "";
      if (modelIndex || names.length) render();
      else pending = input.value;
    });
  }

  Promise.all([
    fetch("/data/names.json").then((response) => response.json()),
    fetch("/data/current.json").then((response) => response.json()),
    fetch("/data/historical.json").then((response) => response.json()),
  ])
    .then(([payload, current, historical]) => {
      names = payload.names || [];
      snapshot = payload.snapshot || current.snapshot || "";
      modelIndex = payload.modelNumbers ? hydrateModelNumberIndex(payload.modelNumbers) : null;
      for (const stove of [...(current.stoves || []), ...(historical.stoves || [])]) byId.set(stove.id, stove);
      input.addEventListener("input", render);
      const aliases = names.filter((entry) => entry.alias).length;
      const retail = names.length - aliases;
      const tokens = modelIndex ? modelIndex.tokenCount.toLocaleString("en-US") : "0";
      if (pending) {
        input.value = pending;
        pending = "";
        render();
        return;
      }
      status.textContent = `${retail.toLocaleString("en-US")} retail names from the model-line field are ready to search, plus ${aliases.toLocaleString("en-US")} alias entries for the linked names below, plus ${tokens} model-number tokens.`;
    })
    .catch(() => {
      status.textContent = "The name index did not load.";
    });
}
