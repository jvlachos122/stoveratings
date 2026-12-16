import { filtersFromInputs } from "./insert-finder.js";
import { mountFilteredTable, readInsertRow } from "./insert-finder-ui.js";
import { HYBRID_SORT, compareInsertRows, hybridCaption, hybridStatusText, placeHybridRow } from "./hybrid-wood.js";
import { pelletCaption } from "./pellet-list.js";

const CAPTIONS = {
  hybrid: hybridCaption,
  pellet: pelletCaption,
};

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
    controls: [id("heat-min"), id("heat-max"), id("firebox-min"), id("firebox-max"), id("sort")],
    defaultSort: HYBRID_SORT,
    readRow: readInsertRow,
    filtersFromInputs,
    place: placeHybridRow,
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
