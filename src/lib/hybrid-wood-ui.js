import { filtersFromInputs } from "./insert-finder.js";
import { mountFilteredTable, readInsertRow } from "./insert-finder-ui.js";
import {
  HYBRID_SORT,
  compareInsertRows,
  hybridCaption,
  hybridStatusText,
  placeHybridRow,
} from "./hybrid-wood.js";

const IDS = {
  form: "hybrid-finder",
  body: "hybrid-finder-rows",
  table: "hybrid-finder-table",
  status: "hybrid-finder-status",
  empty: "hybrid-finder-empty",
  caption: "hybrid-finder-caption",
  sort: "hybrid-sort",
  heatMin: "hybrid-heat-min",
  heatMax: "hybrid-heat-max",
  fireboxMin: "hybrid-firebox-min",
  fireboxMax: "hybrid-firebox-max",
  unreportedBody: "hybrid-finder-unreported-rows",
  unreportedSection: "hybrid-finder-unreported",
};

export function mountHybridFinder(doc) {
  mountFilteredTable(doc, {
    ids: IDS,
    controls: [IDS.heatMin, IDS.heatMax, IDS.fireboxMin, IDS.fireboxMax, IDS.sort],
    defaultSort: HYBRID_SORT,
    readRow: readInsertRow,
    filtersFromInputs,
    place: placeHybridRow,
    compare: compareInsertRows,
    captionText: hybridCaption,
    statusText: hybridStatusText,
  });
}
