# HolidayMaximizer Weekly Autopilot Run — 2026-12-01

- **Mode:** Dry-Run Verification
- **Status:** ✅ 100% Acceptance Gates Passed
- **Changed Canonical URLs:** 0
- **IndexNow Submission:** `{"submitted":0,"status":"dry_run"}`

## Optimizer Summary
```json
{
  "mode": "local-cli",
  "apiCallsUsed": 0,
  "lowCtrCandidates": 0,
  "strikingCandidates": 0,
  "actionsTaken": []
}
```

## Acceptance Gate Summary
```json
{
  "numResults": {
    "patternReport": {
      "mon-fri": {
        "topBreak": "2027-03-24..2027-03-29 (1L + 3H + 2R = 6d)"
      },
      "mon-thu": {
        "topBreak": "2027-03-24..2027-03-29 (1L + 2H + 3R = 6d)"
      },
      "sun-thu": {
        "topBreak": "2027-03-25..2027-03-29 (1L + 2H + 2R = 5d)"
      },
      "tue-sat": {
        "topBreak": "2027-03-25..2027-03-29 (1L + 2H + 2R = 5d)"
      }
    },
    "dk10Summary": "8/10 leave -> 23 days off (3 breaks, 2 unused)",
    "dk20Summary": "15/20 leave -> 34 days off (3 breaks, 5 unused)",
    "promotedSamples": {
      "pt": "20/20 -> 49d (2.45x)",
      "pl": "20/20 -> 50d (2.50x)",
      "es": "19/20 -> 46d (2.42x)",
      "ch": "16/20 -> 34d (2.13x)",
      "jp": "20/20 -> 58d (2.90x)"
    },
    "leapYearCheck": "2028-02-29 verified",
    "icsCheck": "DTSTART;VALUE=DATE:20270320 -> DTEND;VALUE=DATE:20270330 verified"
  },
  "browserResults": {
    "navTiming": {
      "domContentLoadedMs": 846,
      "loadMs": 1022
    },
    "toggleCustomDayMs": 26,
    "miniCalMonths": 12,
    "interactionMs": 104,
    "adsBeforeConsent": 0,
    "adsAfterConsent": 2,
    "adsAfterRevoke": 0,
    "metaTextMonThu": "20 leave days · 10–16 day trips · 4-day Mon–Thu workweek · combined annual schedule + individual break alternatives",
    "legendRestText": "rest days (Fri–Sun)",
    "desktopCls": 0.0655,
    "desktopOverflow": false,
    "mobileOverflow": false,
    "mobileAdWidths": [
      "320",
      "320"
    ],
    "firstFocused": "skip-link",
    "adsBlockedPath": {
      "activeSlotsWhenBlocked": 0,
      "plTripsVisibleWhenBlocked": 6
    },
    "germanHub": {
      "deHubH1": "Brückentage 2027 optimal nutzen & Urlaub verdoppeln",
      "deDefaultCountry": "DE"
    }
  }
}
```
