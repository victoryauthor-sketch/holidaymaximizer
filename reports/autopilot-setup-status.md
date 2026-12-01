# HolidayMaximizer.com — Autopilot & Credentials Setup Status

- **Updated:** `2026-12-01`
- **Repository:** `victoryauthor-sketch/holidaymaximizer` (`main`)
- **Cloudflare Pages Project:** `holidaymaximizer-live2` (`https://holidaymaximizer.com/`)
- **Cloudflare D1 Telemetry Database:** `holidaymaximizer-telemetry` (`35d7d143-dd9d-4593-90df-2509807f7d18`, bound as `DB`)
- **Sunday Cron Schedule:** `.github/workflows/autonomous-optimizer.yml` (`15 3 * * 0` — Sunday `03:15 UTC`, staggered 30m after `caniwashthesetogether` and 60m after `puzpets`)

---

## 1. Completed & Verified Infrastructure

| Component | Status | Details |
| :--- | :--- | :--- |
| **Cloudflare D1 (`DB`)** | ✅ **Live** | `telemetry_events` + `telemetry_daily` active on `EEUR` primary (`0.22ms` read latency; zero PII) |
| **Google Cloud Project & GSC API** | ✅ **Enabled** | Project `gen-lang-client-0018376358` · `searchconsole.googleapis.com` enabled |
| **GSC Service Account** | ✅ **Created & Authorized** | `gsc-autopilot@gen-lang-client-0018376358.iam.gserviceaccount.com` added with **Full** permission on `https://holidaymaximizer.com/` in Google Search Console |
| **GitHub Secret: `CLOUDFLARE_ACCOUNT_ID`** | ✅ **Wired** | Set on `victoryauthor-sketch/holidaymaximizer` (`3f4f6856ae5c5bc1156d57bcdc65118c`) |
| **GitHub Secret: `GEMINI_API_KEY`** | ✅ **Wired** | Set from `gen-lang-client-0018376358` Default Gemini API Key (used strictly with free-tier cascade `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite`) |
| **Local Fallback Runner** | ✅ **Ready** | `powershell -ExecutionPolicy Bypass -File scripts/autopilot/run-weekly-local.ps1` |

---

## 2. Optional 1-Click Secret Additions (Browser Download / Account Tokens)

Because Browserbase sandboxes file downloads from `console.cloud.google.com` unless interactively approved within 60s, complete these optional 1-click secret pastes whenever convenient to enable full cloud-only CI telemetry pulls:

1. **`GSC_SERVICE_ACCOUNT_JSON` (Service Account already created & authorized in GSC!):**
   - Open `https://console.cloud.google.com/iam-admin/serviceaccounts/details/109239657099521166938/keys?project=gen-lang-client-0018376358`
   - Click **Add key → Create new key → JSON → Create**, then run:
     ```powershell
     Get-Content "$HOME\Downloads\gen-lang-client-0018376358-*.json" -Raw | & "C:\Program Files\GitHub CLI\gh.exe" secret set GSC_SERVICE_ACCOUNT_JSON -R victoryauthor-sketch/holidaymaximizer
     ```
   - *(Optional)* Also add `gsc-autopilot@gen-lang-client-0018376358.iam.gserviceaccount.com` under `sc-domain:holidaymaximizer.com` (`blenkind@googlemail.com`) if you want domain-level vs URL-prefix parity.

2. **`CLOUDFLARE_API_TOKEN` (for headless GitHub Actions deploys & D1 REST queries):**
   - Create a Cloudflare API Token (`Account -> Cloudflare Pages: Edit`, `Account -> D1: Edit`) at `https://dash.cloudflare.com/profile/api-tokens` and run:
     ```powershell
     "<token>" | & "C:\Program Files\GitHub CLI\gh.exe" secret set CLOUDFLARE_API_TOKEN -R victoryauthor-sketch/holidaymaximizer
     ```

3. **`ADSTERRA_API_TOKEN` & `BING_API_KEY` (optional search/revenue enrichment):**
   - Copy your API token from `https://beta.publishers.adsterra.com/api-tokens` and Bing Webmaster Tools API Settings, then set:
     ```powershell
     "<adsterra_token>" | & "C:\Program Files\GitHub CLI\gh.exe" secret set ADSTERRA_API_TOKEN -R victoryauthor-sketch/holidaymaximizer
     "<bing_key>" | & "C:\Program Files\GitHub CLI\gh.exe" secret set BING_API_KEY -R victoryauthor-sketch/holidaymaximizer
     ```
