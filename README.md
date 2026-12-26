<div align="center">

<img src="docs/assets/hero.svg" alt="Royal MICE Intelligence & CRM v2.5" width="100%" />


# Royal MICE Intelligence & Social CRM

**Zero-dependency Istanbul B2B conference, trade fair, roadshow, and gala decision-maker intelligence suite — crafted in Light-Only 2026 Liquid Glass.**

[![Live Demo](https://img.shields.io/badge/Live_Dashboard-GitHub_Pages-0EA5E9?style=for-the-badge&logo=githubpages&logoColor=white)](https://hafizbasem.github.io/royalmice.net/)
[![Validate Data](https://github.com/hafizbasem/royalmice.net/actions/workflows/validate.yml/badge.svg)](https://github.com/hafizbasem/royalmice.net/actions/workflows/validate.yml)
[![Zero Dependencies](https://img.shields.io/badge/Runtime-Vanilla_JS_%2B_HTML5-F59E0B?style=for-the-badge&logo=javascript&logoColor=black)](#architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E?style=for-the-badge)](LICENSE)

</div>

---

## Overview

**Royal MICE Intelligence & Social CRM** is a fast, static-hosted B2B event intelligence workspace built specifically for conference, exhibition, corporate gala, and roadshow operations in Istanbul. It requires **no backend server and no build step**, running directly from GitHub Pages with automated CI schema validation.

### Workspace Modules

| Page | Purpose |
| :--- | :--- |
| [`index.html`](index.html) | **B2B Decision-Maker CRM** — Filterable spreadsheet-grade grid with scoring, segment filters, 360° evidence drawer, and multi-language outreach hooks (`AR / TR / EN`) |
| [`pipeline.html`](pipeline.html) | **Deal & Outreach Pipeline** — Stage-by-stage Kanban / workflow tracking for qualified prospects |
| [`venues.html`](venues.html) | **Istanbul MICE Venues Directory** — Capacity, production specs, and technical requirements |
| [`calendar.html`](calendar.html) | **Event & Fair Calendar** — Chronological view of upcoming conferences, summits, and expos |
| [`map.html`](map.html) | **Geographic Intelligence Map** — Spatial overview of key districts, hotels, and exhibition centers |
| [`system.html`](system.html) | **System & Data Health** — Dataset diagnostics, import/export utilities (UTF-8 BOM CSV & JSON) |

---

## Architecture

```mermaid
flowchart TD
    DATA["data/*.json<br/>Validated B2B Datasets"] --> CI["GitHub Actions<br/>validate.yml Schema Gate"]
    DATA --> UI["Multi-Page Static App<br/>Liquid Glass UI (CSS + Vanilla JS)"]
    UI --> CRM["CRM Grid & 360° Drawer"]
    UI --> PIPE["Outreach Pipeline"]
    UI --> VENUE["Venues, Calendar & Map"]
    UI --> EXP["Excel UTF-8 CSV / JSON Sync"]
```

---

## Quick Start

Because the application is 100% static HTML/CSS/ES modules, you can run it locally with any static HTTP server:

```bash
git clone https://github.com/hafizbasem/royalmice.net.git
cd royalmice.net

# Option 1: Python
python -m http.server 8080

# Option 2: Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.

---

## Automated Quality Gate

Every push and pull request runs [`.github/workflows/validate.yml`](.github/workflows/validate.yml) to verify JSON integrity, required fields, URL hygiene, and schema consistency across `data/`.

---

## Contributing & Security

- Please review [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before contributing.
- Report any security or data concerns privately via [SECURITY.md](SECURITY.md).

## License

Released under the [MIT License](LICENSE).
