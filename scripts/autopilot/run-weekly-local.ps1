# HolidayMaximizer.com — Local Weekly Autopilot Runner (Fallback if EEA Gemini API Free-Tier Quota = 0)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..\..

Write-Host "Running HolidayMaximizer weekly closed-loop optimizer (--local-cli fallback supported)..."
if (-not $env:GEMINI_API_KEY) {
  node scripts/autopilot/safe-run.mjs --local-cli
} else {
  node scripts/autopilot/safe-run.mjs
}
