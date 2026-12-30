import { filtersFromInputs, readBound } from "./insert-finder.js";
import { mountFilteredTable, readInsertRow } from "./insert-finder-ui.js";
import { HYBRID_SORT, compareInsertRows, hybridCaption, hybridStatusText, placeHybridRow } from "./hybrid-wood.js";
import { nonCatalyticCaption, placeNonCatalyticRow } from "./non-catalytic-wood.js";
import { pelletEmissionCaption, placePelletEmissionRow } from "./pellet-emission-list.js";
import { pelletCaption } from "./pellet-list.js";

const CAPTIONS = {
  hybrid: hybridCaption,
  pellet: pelletCaption,
  "non-catalytic": nonCatalyticCaption,
  "pellet-emission": pelletEmissionCaption,
};

const PLACE = {
  "non-catalytic": placeNonCatalyticRow,
  "pellet-emission": placePelletEmissionRow,
};

function listFilters(doc, prefix, values) {
  const emissionMin = doc.getElementById(`${prefix}-emission-min`);
  const emissionMax = doc.getElementById(`${prefix}-emission-max`);
  const efficiencyMin = doc.getElementById(`${prefix}-efficiency-min`);
  const efficiencyMax = doc.getElementById(`${prefix}-efficiency-max`);
  return {
    ...filtersFromInputs(values),
    emissionMin: readBound(emissionMin ? emissionMin.value : ""),
    emissionMax: readBound(emissionMax ? emissionMax.value : ""),
    efficiencyMin: readBound(efficiencyMin ? efficiencyMin.value : ""),
    efficiencyMax: readBound(efficiencyMax ? efficiencyMax.value : ""),
  };
}

export function mountListFinder(doc, prefix) {
  const id = (name) => `${prefix}-${name}`;
  mountFilteredTable(doc, {
    ids: {
      form: id("finder"),
      body: id("finder-rows"),
      table: id("finder-table"),
      status: id("finder-status"),
      empty: id("finder-empty"),
      caption: id("finder-caption"),
      sort: id("sort"),
      heatMin: id("heat-min"),
      heatMax: id("heat-max"),
      fireboxMin: id("firebox-min"),
      fireboxMax: id("firebox-max"),
      unreportedBody: id("finder-unreported-rows"),
      unreportedSection: id("finder-unreported"),
    },
    controls: [
      id("heat-min"),
      id("heat-max"),
      id("firebox-min"),
      id("firebox-max"),
      id("emission-min"),
      id("emission-max"),
      id("efficiency-min"),
      id("efficiency-max"),
      id("sort"),
    ],
    defaultSort: HYBRID_SORT,
    readRow: readInsertRow,
    filtersFromInputs: (values) => listFilters(doc, prefix, values),
    place: PLACE[prefix] || placeHybridRow,
    compare: compareInsertRows,
    captionText: CAPTIONS[prefix] || hybridCaption,
    statusText: hybridStatusText,
  });
}

export function mountFinders(doc) {
  for (const section of doc.querySelectorAll("[data-finder-prefix]")) {
    mountListFinder(doc, section.getAttribute("data-finder-prefix"));
  }
}
