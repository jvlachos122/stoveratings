const input = document.querySelector("#pre2020-q");
const status = document.querySelector("#pre2020-status");
const body = document.querySelector("#pre2020-rows");
if (input && status && body) {
  const rows = [...body.querySelectorAll("tr")];
  function apply() {
    const query = input.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const hay = row.getAttribute("data-search") || "";
      const match = !query || hay.includes(query);
      row.hidden = !match;
      if (match) shown += 1;
    }
    const total = rows.length;
    status.textContent = query
      ? `Showing ${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} previously certified room-heater model lines.`
      : `${total.toLocaleString("en-US")} previously certified room-heater model lines.`;
  }
  input.addEventListener("input", apply);
  apply();
}
