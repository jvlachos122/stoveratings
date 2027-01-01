# EPA Certified Wood Heater Database snapshot

**Source:** U.S. EPA Certified Wood Heater Database, public landing page
https://www.epa.gov/compliance/epa-certified-wood-heater-database
(database application: cfpub.epa.gov). EPA content is U.S. government work and is in the public domain.

**Retrieval date:** 2027-01-01.

**Files in this folder:**

| File | What was saved | Rows (excluding the header) |
|---|---|---|
| `rh_all.csv` | Room heaters, including previously certified models | 1,444 |
| `rh_inprod.csv` | Room heaters, currently certified only (`z_outofproduction=0`) | 265 |
| `wh_all.csv` | Central heaters (hydronic and forced-air), including previously certified | 192 |
| `wh_inprod.csv` | Central heaters, currently certified only | 41 |
| `SNAPSHOT_DATE` | Date of the latest save represented by this folder | 2027-01-01 |

`rh_inprod.csv` is the 2027-01-01 spreadsheet export of currently certified room heaters (one sheet, 265 rows), aligned to the column names in this folder. Compared with the committed 2026-12-01 snapshot, two cells changed on one model line: Stove Builder International, Inc., model `SR-3.2 Series: St-Louis, Helia, Elevate, Chambly, HEA200`, has `Firebox Volume (Cubic Feet)` set to 1.900 and `Certified Fuel Type` set to Cord Wood. Those same cells were updated in `rh_all.csv`. The export writes that model with the HTML entity `&#x3a;` in place of the colon; the committed model name keeps the colon. No models were added or removed. `wh_all.csv`, `wh_inprod.csv`, and the previously certified rows in `rh_all.csv` are carried forward. Row counts are unchanged. Emission rates, HHV efficiency, and heat output are unchanged.

The 2026-12-01 copy is in `data/snapshots/2026-12-01/`. That save recorded one cell change from the 2026-11-15 export: Dielle SpA, model `FBX S, FBX S+, FBX T, FBX R, FBX BUMP, ZEFIRO`, has `NSPS Compliance 2020` set to Yes.

The 2026-11-15 copy is in `data/snapshots/2026-11-15/`. That export was also 265 currently certified room-heater rows. The seven currently certified room-heater rows whose New cell said `New!` on 2026-10-23 are blank in the 2026-11-15 export; those same cells stay blank in `rh_all.csv` so each in-production row is still present in the all-rows file.

The 2026-10-23 files were parsed from EPA "show all" result pages with `scripts/parse_epa.py`. The parser reads a local HTML file. It does not contact EPA. The 2026-11-15, 2026-12-01, and 2027-01-01 room-heater files were saved in a browser with Export as Excel Spreadsheet and aligned to these column names. Nothing in the build fetches cfpub.epa.gov.

## Refresh

cfpub.epa.gov's robots.txt disallows automated access (`User-agent: *` / `Disallow: /`). This repository must not fetch cfpub.epa.gov in the build, in CI, or on a schedule.

To refresh:

1. Save the four EPA result pages yourself, in a browser.
2. Before replacing the files, copy the current four CSVs into `data/snapshots/YYYY-MM-DD/`, using the date already in `SNAPSHOT_DATE`. The changelog reads those copies. Also copy `data/brand-crosswalk.csv`, `data/brand-redirects.csv`, and `data/insert-overrides.csv` into that folder (all three) if the next changelog should include crosswalk and insert-label changes.
3. Commit the new export under `data/raw/` as HTML (`rh_all.html`, `rh_inprod.html`, `wh_all.html`, `wh_inprod.html`) or as CSV exports with the names above. If an HTML file is present, the rebuild uses it instead of the CSV for that dataset. Keep the CSV copies: the changelog reads the CSVs.
4. Update `SNAPSHOT_DATE` to the day you saved the pages.
5. Run the **Rebuild EPA snapshot** GitHub Actions workflow manually (`workflow_dispatch`). There is no cron job.

The workflow parses the committed files, diffs them against the previous `data/stoves.json`, and commits only when the snapshot changed. It does not download anything from EPA.
