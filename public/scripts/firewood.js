const form = document.querySelector("#wood-form");
const left = document.querySelector("#wood-a");
const right = document.querySelector("#wood-b");
const output = document.querySelector("#wood-result");
const dataNode = document.querySelector("#firewood-data");
const data = dataNode ? JSON.parse(dataNode.textContent) : [];
const byName = new Map(data.map((row) => [row.species, row]));

function line(row) {
  const heat = row.btuLow === row.btuHigh
    ? `${row.btuLow} million BTU per cord`
    : `${row.btuLow} to ${row.btuHigh} million BTU per cord`;
  return `${row.species}: ${heat}. Extension rating: ${row.overallRating}. Sparks: ${row.sparks}. Smoke: ${row.smoke}.`;
}

if (left && right && left.value === right.value && right.options.length > 1) right.selectedIndex = 1;

function compare() {
  if (!left || !right || !output) return;
  const a = byName.get(left.value);
  const b = byName.get(right.value);
  if (!a || !b) return;
  output.textContent = `${line(a)} ${line(b)} Both figures are from the same extension table.`;
}

if (form) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    compare();
  });
  compare();
}

const table = document.querySelector("#firewood-table");
const search = document.querySelector("#firewood-search");
const rating = document.querySelector("#firewood-rating");
const sort = document.querySelector("#firewood-sort");
const filterStatus = document.querySelector("#firewood-filter-status");

function cellValue(row, key) {
  if (key === "species") return row.getAttribute("data-species") || "";
  if (key === "btu") return Number(row.getAttribute("data-btu-high"));
  if (key === "rating") return row.getAttribute("data-rating") || "";
  if (key === "splitting") return row.getAttribute("data-splitting") || "";
  return "";
}

function applyTable() {
  if (!table) return;
  const body = table.querySelector("tbody");
  if (!body) return;
  const query = (search?.value || "").trim().toLowerCase();
  const wanted = rating?.value || "";
  const mode = sort?.value || "btu-desc";
  const rows = [...body.querySelectorAll("tr")];
  let shown = 0;
  for (const row of rows) {
    const species = (row.getAttribute("data-species") || "").toLowerCase();
    const rowRating = row.getAttribute("data-rating") || "";
    const match = (!query || species.includes(query)) && (!wanted || rowRating === wanted);
    row.hidden = !match;
    if (match) shown += 1;
  }
  const visible = rows.filter((row) => !row.hidden);
  const hidden = rows.filter((row) => row.hidden);
  const [key, dir] = mode.split("-");
  visible.sort((a, b) => {
    const leftValue = cellValue(a, key);
    const rightValue = cellValue(b, key);
    let diff = 0;
    if (typeof leftValue === "number" && typeof rightValue === "number") diff = leftValue - rightValue;
    else diff = String(leftValue).localeCompare(String(rightValue), "en");
    return dir === "desc" ? -diff : diff;
  });
  for (const row of visible) body.append(row);
  for (const row of hidden) body.append(row);
  if (filterStatus) {
    filterStatus.textContent = `Showing ${shown.toLocaleString("en-US")} of ${rows.length.toLocaleString("en-US")} species.`;
  }
}

if (search) search.addEventListener("input", applyTable);
if (rating) rating.addEventListener("change", applyTable);
if (sort) sort.addEventListener("change", applyTable);
if (table) applyTable();

const cordForm = document.querySelector("#cord-form");
const cordSpecies = document.querySelector("#cord-species");
const cordAmount = document.querySelector("#cord-amount");
const cordEfficiency = document.querySelector("#cord-efficiency");
const cordResult = document.querySelector("#cord-result");

function millionText(low, high) {
  const leftText = Number(low.toFixed(2)).toString();
  const rightText = Number(high.toFixed(2)).toString();
  if (leftText === rightText) return `${leftText} million BTU`;
  return `${leftText} to ${rightText} million BTU`;
}

function applyCord() {
  if (!cordSpecies || !cordAmount || !cordResult) return;
  const row = byName.get(cordSpecies.value);
  const cords = Number(String(cordAmount.value || "").trim());
  if (!row || !Number.isFinite(cords) || cords < 0) {
    cordResult.textContent = "Enter a species from the table and a cord amount of zero or more.";
    return;
  }
  const totalLow = row.btuLow * cords;
  const totalHigh = row.btuHigh * cords;
  const heat = row.btuLow === row.btuHigh
    ? `${row.btuLow} million BTU per cord`
    : `${row.btuLow} to ${row.btuHigh} million BTU per cord`;
  let text = `${cords} cord${cords === 1 ? "" : "s"} of ${row.species} is ${millionText(totalLow, totalHigh)} from the published ${heat} figure.`;
  const efficiencyRaw = String(cordEfficiency?.value || "").trim();
  if (efficiencyRaw) {
    const efficiency = Number(efficiencyRaw);
    if (!Number.isFinite(efficiency) || efficiency <= 0 || efficiency > 100) {
      cordResult.textContent = "Stove efficiency must be a percent greater than 0 and at most 100.";
      return;
    }
    text += ` Estimated usable heat at ${efficiency} percent efficiency is ${millionText(totalLow * (efficiency / 100), totalHigh * (efficiency / 100))}. That usable figure is an estimate from the published cord value and the efficiency you entered.`;
  } else {
    text += " No stove efficiency was entered, so this is the published cord heat, not usable heat.";
  }
  cordResult.textContent = text;
}

if (cordForm) {
  cordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyCord();
  });
  cordSpecies?.addEventListener("change", applyCord);
  cordAmount?.addEventListener("input", applyCord);
  cordEfficiency?.addEventListener("input", applyCord);
  applyCord();
}
