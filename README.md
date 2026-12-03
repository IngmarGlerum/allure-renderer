# Allure Report Viewer

A small Vite + React + TypeScript web app that renders an **Allure report from a zip file**,
for example the `artifacts.zip` you download from a CI run:

```
artifacts.zip
├── allure-report/        ← generated with `allure generate` (Allure 2)
│   ├── assets/
│   ├── data/
│   ├── export/
│   ├── history/
│   ├── widgets/
│   └── index.html
└── test-results/
```

Everything happens in the browser; the zip is never uploaded anywhere.

## Features

- Drag & drop (or pick) a `.zip`; the report folder is found automatically, even when nested
  or when the zip contains other folders (or a nested zip). Single-file reports
  (`allure generate --single-file`) also work, as `.html` or inside a zip.
- **Overview**: success rate, status counts, suites, features, categories, trend, environment, executors.
- **Suites / Behaviors / Packages / Categories** trees with status filters, search, sorting,
  expand/collapse, and deep links (`#/suites/<test uid>`).
- **Test case details**: error message & stack trace, severity, tags, parameters, links, labels,
  set-up / test body / tear-down steps (nested), attachments (images, video, text, JSON, CSV,
  HTML in a sandboxed frame, URI lists, image diffs), history and retries.
- **Graphs**: status, severity, duration distribution, slowest tests, and history trends.
- **Timeline**: when each test ran, per host/thread.
- **Original report**: runs the report's own `index.html` (the official Allure UI) in an iframe,
  served from memory by a service worker (`public/sw.js`). Needs HTTPS or `localhost`.
- The last opened zip is kept in IndexedDB, so a page reload reopens it.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
npm run preview
npm run lint
```

The build uses relative asset paths (`base: './'`), so `dist/` can be hosted from any folder
of a static web server (GitHub Pages, S3, nginx, …).

## Supported formats

The viewer reads the data files of an **Allure 2** report (`data/test-cases/*.json`,
`data/suites.json`, `widgets/summary.json`, …). Raw `allure-results` (`*-result.json`)
need to be turned into a report with `allure generate` first.
