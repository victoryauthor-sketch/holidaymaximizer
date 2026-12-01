# HolidayMaximizer.com — December 2026 SEO & Indexing Baseline

- **Captured Date:** `2026-12-01`
- **Domain Property (`sc-domain:holidaymaximizer.com`):** Verified (`blenkind@googlemail.com`)
- **URL-Prefix Property (`https://holidaymaximizer.com/`):** Verified `2026-12-01` (`victory.author@gmail.com` via `google6e6c4df84872b655.html` + HTML `<meta>` tag; initial backfill in progress)
- **Google Cloud Project & GSC API:** `gen-lang-client-0018376358` (`searchconsole.googleapis.com` enabled; Service Account `gsc-autopilot@gen-lang-client-0018376358.iam.gserviceaccount.com` created)

---

## 1. Verified Search Console Baseline Metrics

| Metric | 5 Nov 2026 Audit | Latest Verified `sc-domain` Snapshot | Notes |
| :--- | ---: | ---: | :--- |
| **Total Search Clicks** | — | **8 clicks** (reached 5-click/28d milestone 18 Nov 2026) | Peak 2027 PTO/Brückentage/Ponts search window begins Dec 2026 |
| **Indexed Pages** | 2 | **68** | **+3,300%** increase after `noindex` pruning of thin stubs |
| **Not Indexed Pages** | 151 | **192** (incl. 124 intentional `noindex` + 16 canonicalized query URLs) | Healthy crawl-budget concentration |
| **Discovered – currently not indexed** | 148 | **25** | Reduced by **83%**; includes single-calendar `/<slug>/2027/` duplicates |
| **Crawled – currently not indexed** | — | **3** (`/netherlands/2026/`, `/united-kingdom-northern-ireland/2026/`, `/united-states-federal/2026/`) | Late-year 2026 pages superseded by 2027 intent |
| **Submitted Sitemap (`sitemap.xml`)** | 150 / 236 | **96** (`Status: Success`) | Expanding in V14 with worked `PT`, `PL`, `ES`, `CH`, `JP` + `/de/` localized guides |
| **HTTPS / Breadcrumbs Errors** | 0 | **0 invalid** (`33 HTTPS`, `14 Valid Breadcrumbs`) | Clean technical health |

---

## 2. Identified Cannibalization & Opportunity Findings

1. **Single-Calendar `/country/<iso2>/` vs. `/<country-slug>/2027/` Overlap:**
   - In GSC, single-calendar `/<country-slug>/2027/` pages (`/denmark/2027/`, `/france/2027/`, `/finland/2027/`, `/austria/2027/`, `/belgium/2027/`) sat in *Discovered – currently not indexed* while `/country/<iso2>/` pages (`/country/dk/`, `/country/gb/`, etc.) were indexed first because `/country/<iso2>/` had stronger internal hub links and richer 10d-vs-20d full-year schedule tables.
   - **Resolution in V14:**
     - **Multi-region countries (`GB`, `DE`, `AU`, `CA`, `US`):** Keep `/country/<iso2>/` as the **National Hub & Regional Comparison Guide** and keep regional `/<region-slug>/2027/` pages (`united-kingdom-england-wales/2027/`, `united-kingdom-scotland/2027/`, `germany-bavaria/2027/`, `australia-new-south-wales/2027/`, etc.) self-canonical and laser-focused on state/nation regional queries (*"Scotland Bank Holidays 2027"*, *"Bavaria Public Holidays & Brückentage 2027"*).
     - **Single-calendar countries (`DK`, `IE`, `FR`, `IT`, `NL`, `BE`, `AT`, `SE`, `NO`, `FI`):** Keep `/<country-slug>/2027/` live (`HTTP 200` — zero broken links or redirects) with canonical pointing to `/country/<iso2>/` so 100% of link equity and 2027 crawl budget consolidates into the richer worked `/country/<iso2>/` flagship guide, while `/<country-slug>/2026/` remains self-canonical for 2026 year-specific queries.

2. **High-Demand Crawled Unworked Markets (`ES`, `PT`, `PL`, `CH`, `JP`):**
   - GSC crawl logs showed Googlebot actively crawling `/country/es/` and European directory stubs that previously lacked pre-rendered holiday tables.
   - **Resolution in V14:** Promote **Portugal (`PT`)**, **Poland (`PL` — incl. new statutory Dec 24 Wigilia)**, **Spain (`ES`)**, **Switzerland (`CH`)**, and **Japan (`JP`)** to full worked 2027 flagship guides (bringing flagship worked guides from 15 → **20 countries** across EN + FR, plus native German `/de/` guides for `DE`, `AT`, `CH`).
