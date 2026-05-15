# UofT Timetable Map

MVP discovery workspace for an unofficial University of Toronto room-usage viewer.

This phase only implements the Playwright network discovery scraper for <https://ttb.utoronto.ca/>. It does not parse timetable records, promote production JSON, or render the calendar UI yet.

## Setup

```bash
npm install
npm run playwright:install
```

## Run the discovery scraper

```bash
npm run scrape:ttb
```

The scraper opens Chromium visibly by default so the TTB interaction can be inspected. It targets:

- Faculty / Division: `Faculty of Arts and Science`
- Session: `Fall-Winter 2026-2027`

Optional environment overrides:

```powershell
$env:SCRAPER_HEADLESS="true"
$env:SCRAPER_SLOWMO_MS="0"
$env:TTB_FACULTY_DIVISION="Faculty of Arts and Science"
$env:TTB_ACADEMIC_SESSION="Fall-Winter 2026-2027"
npm run scrape:ttb
```

## Generated files

Discovery artifacts are written to `data/scrapes/`:

- `raw-network-[timestamp].json` contains JSON responses that matched discovery strings such as `LEC`, `ABP`, `MP`, or `Faculty of Arts and Science`.
- `debug-network-summary-[timestamp].json` contains a summary of all network responses.
- `debug-search-results-[timestamp].png` is saved after the search step.
- `debug-error-[timestamp].png` is saved if the script fails after a page is available.

The generated JSON and PNG files are ignored by git. Keep the files locally for inspection before planning parser work.

## Validate TypeScript

```bash
npm run check
```
