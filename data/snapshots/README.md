# Earlier EPA snapshots

This directory holds EPA exports that `data/raw/` used to contain. `2026-10-23/` is the launch export. `2026-11-15/` is the export `data/raw/` held before the 2026-12-01 save. `2026-12-01/` is the export `data/raw/` held before the 2027-01-01 save.

The changelog at `/data/changelog/` reads each `YYYY-MM-DD` folder plus the current files in `data/raw/`. It does not contact cfpub.epa.gov, and it does not invent a folder that was never committed.

When you save a newer export, copy the current files here first. The steps are in `data/raw/README.md`.
