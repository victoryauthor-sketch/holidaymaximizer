import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

async function loadChromium() {
  try {
    const pw = await import('playwright');
    return pw.chromium;
  } catch {
    const pw = await import('file:///c:/Users/HP-User/Downloads/canichargehere.com/node_modules/playwright/index.mjs');
    return pw.chromium;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function createStaticServer() {
  return http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/api/event') {
        res.statusCode = req.method === 'POST' ? 202 : 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, persisted: true }));
        return;
      }
      let p = decodeURIComponent(u.pathname);
      if (p.endsWith('/')) p += 'index.html';
      let fullPath = path.join(ROOT, p);
      try {
        const stat = await fs.stat(fullPath);
        if (stat.isDirectory()) fullPath = path.join(fullPath, 'index.html');
      } catch {
        fullPath = path.join(ROOT, '404.html');
        res.statusCode = 404;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      res.end(await fs.readFile(fullPath));
    } catch (err) {
      res.statusCode = 500;
      res.end(String(err));
    }
  });
}

async function runNumericalAndBoundaryChecks() {
  const data = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'holidays-v13.json'), 'utf8'));
  const appCode = await fs.readFile(path.join(ROOT, 'assets', 'app-v13.js'), 'utf8');

  // Verify Adsterra Domain 6176073 unit keys are intact
  for (const key of ['8da4f60a736e13046a9c88be9b8de6bd', '17d46e7ef75e864b11e99a78a4ef5046', '5302600cb2f933f200f0cf885a9bf708']) {
    assert(appCode.includes(key), `Protected Adsterra key ${key} missing from bundle`);
  }

  const ctx = vm.createContext({
    document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } },
    window: { addEventListener() {}, location: { search: '', href: 'https://holidaymaximizer.com/' }, innerWidth: 1280 },
    localStorage: { getItem() { return null; }, setItem() {} },
    navigator: {},
    location: { search: '', pathname: '/', protocol: 'https:' },
    console,
    Intl,
    Date,
    Map,
    Set,
    URL,
    URLSearchParams,
    Float64Array,
    Uint8Array
  });
  vm.runInContext(appCode, ctx);

  const getHols = (key, yr) => [yr - 1, yr, yr + 1].flatMap(y => data.holidays[key]?.[String(y)] || []);

  // 1. All 4 workweek patterns
  const patternReport = {};
  for (const pat of ['mon-fri', 'mon-thu', 'sun-thu', 'tue-sat']) {
    const trips = ctx.optimize(getHols('DK', 2027), 2027, 20, 3, 16, null, pat);
    assert(trips.length > 0, `Expected trips for pattern ${pat}`);
    for (const t of trips) {
      assert.equal(t.leave + t.hol + t.weekend, t.total, `Day sum mismatch on ${pat}`);
      for (const d of t.days) {
        if (d.type === 'holiday') {
          assert.equal(ctx.isWeekend(d.date, pat), false, `Holiday on rest day must not be counted as saved workday on ${pat}`);
        }
      }
    }
    patternReport[pat] = {
      topBreak: `${ctx.iso(trips[0].start)}..${ctx.iso(trips[0].end)} (${trips[0].leave}L + ${trips[0].hol}H + ${trips[0].weekend}R = ${trips[0].total}d)`
    };
  }

  // 2. Regional calendars & newly promoted flagship calendars (PT, PL, ES, CH, JP)
  assert.equal(data.holidays['GB-ENG']['2027'].length, 8);
  assert.equal(data.holidays['GB-SCT']['2027'].length, 9);
  assert.equal(data.holidays['GB-NIR']['2027'].length, 10);
  assert.equal(data.holidays['PT']['2027'].length, 13, 'Portugal 2027 must have 13 mandatory national holidays');
  assert.equal(data.holidays['PL']['2027'].length, 14, 'Poland 2027 must have 14 statutory holidays including 24 Dec Wigilia');
  assert(data.holidays['PL']['2027'].some(h => h.date === '2027-12-24'), 'Poland 2027 must include 2027-12-24 Wigilia');
  assert.equal(data.holidays['JP']['2027'].length, 17, 'Japan 2027 must include 16 national + 1 Furikae Kyujitsu (2027-03-22)');

  // 3. Cross-year breaks and leave-year boundary partitioning
  const gbTrips = ctx.optimize(getHols('GB-ENG', 2027), 2027, 10, 6, 16, null, 'mon-fri');
  const crossNext = gbTrips.find(t => t.crossesNext);
  assert(crossNext, 'Expected cross-year break at end of 2027 for GB-ENG');
  assert.equal(Object.values(crossNext.leaveByYear).reduce((a, b) => a + b, 0), crossNext.leave);

  // 4. Non-overlapping DP annual plans + static HTML parity across ALL 20 flagship countries
  const flagshipCheck = {};
  const flagshipKeys = {
    dk: 'DK', gb: 'GB-ENG', ie: 'IE', de: 'DE-BE', fr: 'FR',
    nl: 'NL', it: 'IT', us: 'US', at: 'AT', be: 'BE',
    ca: 'CA', au: 'AU-NSW', se: 'SE', no: 'NO', fi: 'FI',
    pt: 'PT', pl: 'PL', es: 'ES', ch: 'CH', jp: 'JP'
  };
  for (const [ccLower, key] of Object.entries(flagshipKeys)) {
    ctx.window.HM.lang = 'en';
    const p10 = ctx.buildAnnualPlan(getHols(key, 2027), 2027, 10, null, 'mon-fri');
    const p20 = ctx.buildAnnualPlan(getHols(key, 2027), 2027, 20, null, 'mon-fri');
    assert(p20.usedLeave >= p10.usedLeave && p20.totalOff >= p10.totalOff, `${ccLower} 20d plan must >= 10d plan`);
    for (const plan of [p10, p20]) {
      for (let i = 1; i < plan.picks.length; i++) {
        assert(plan.picks[i - 1].end < plan.picks[i].start, `${ccLower} annual plan breaks must never overlap`);
      }
    }
    const html = await fs.readFile(path.join(ROOT, 'country', ccLower, 'index.html'), 'utf8');
    assert(html.includes(`${p10.usedLeave} of 10 leave days used across ${p10.picks.length} non-overlapping breaks`), `Static parity mismatch on /country/${ccLower}/ (10d)`);
    assert(html.includes(`${p20.usedLeave} of 20 leave days used across ${p20.picks.length} non-overlapping breaks`), `Static parity mismatch on /country/${ccLower}/ (20d)`);
    flagshipCheck[ccLower] = `${p20.usedLeave}/20 -> ${p20.totalOff}d (${p20.multiplier.toFixed(2)}x)`;
  }

  // 5. Custom blackoutSet support in optimizer/DP
  const dk10 = ctx.buildAnnualPlan(getHols('DK', 2027), 2027, 10, null, 'mon-fri');
  const dk20 = ctx.buildAnnualPlan(getHols('DK', 2027), 2027, 20, null, 'mon-fri');
  const blackoutTest = new Set(['2027-03-22']);
  const dkBlackoutPlan = ctx.buildAnnualPlan(getHols('DK', 2027), 2027, 20, null, 'mon-fri', blackoutTest);
  for (const pick of dkBlackoutPlan.picks) {
    for (const d of pick.days) {
      if (d.type === 'work') assert(!blackoutTest.has(ctx.iso(d.date)), 'Blackout date must never be booked as leave');
    }
  }

  // 6. Past dates excluded in current-year mode + Leap Year 2028 + ICS DST safety
  const earliest2026 = ctx.makeDate(2026, 11, 1);
  for (const t of ctx.optimize(getHols('GB-ENG', 2026), 2026, 20, 3, 16, earliest2026, 'mon-fri')) {
    assert(t.start >= earliest2026);
  }
  assert.equal(ctx.iso(ctx.addDays(ctx.makeDate(2028, 1, 28), 1)), '2028-02-29');
  const icsText = ctx.generateIcsContent([dk10.picks[0]], 'Denmark Test');
  assert(icsText.includes('DTSTART;VALUE=DATE:20270320') && icsText.includes('DTEND;VALUE=DATE:20270330'));

  // 7. Anti-cannibalization & reciprocal hreflang audit
  const dk2027Regional = await fs.readFile(path.join(ROOT, 'denmark', '2027', 'index.html'), 'utf8');
  assert(dk2027Regional.includes('rel="canonical" href="https://holidaymaximizer.com/country/dk/"'), 'Single-calendar /denmark/2027/ must consolidate canonical to /country/dk/');
  const sct2027Regional = await fs.readFile(path.join(ROOT, 'united-kingdom-scotland', '2027', 'index.html'), 'utf8');
  assert(sct2027Regional.includes('rel="canonical" href="https://holidaymaximizer.com/united-kingdom-scotland/2027/"'), 'Multi-region /united-kingdom-scotland/2027/ must stay self-canonical');
  const deDeHtml = await fs.readFile(path.join(ROOT, 'de', 'country', 'de', 'index.html'), 'utf8');
  assert(deDeHtml.includes('hreflang="de" href="https://holidaymaximizer.com/de/country/de/"'), '/de/country/de/ must include reciprocal German hreflang');
  const esEsHtml = await fs.readFile(path.join(ROOT, 'es', 'country', 'es', 'index.html'), 'utf8');
  assert(esEsHtml.includes('hreflang="es" href="https://holidaymaximizer.com/es/country/es/"'), '/es/country/es/ must include reciprocal Spanish hreflang');
  assert(esEsHtml.includes('data-guide-share="whatsapp"'), 'Flagship guides must render above-the-fold WhatsApp viral share strip');
  const enEsHtml = await fs.readFile(path.join(ROOT, 'country', 'es', 'index.html'), 'utf8');
  assert(enEsHtml.includes('hreflang="es" href="https://holidaymaximizer.com/es/country/es/"'), '/country/es/ must reciprocate Spanish hreflang');
  assert(enEsHtml.includes('marker=826873') && appCode.includes('826873'), 'Travelpayouts affiliate marker 826873 must be active in static guides and client bundle');

  // Verify Ireland 2027 St Patrick's Day 2.50x long-weekend bridge (17–21 Mar 2027, Thu 18 + Fri 19 Mar) & non-repetitive showcase
  const enIeHtml = await fs.readFile(path.join(ROOT, 'country', 'ie', 'index.html'), 'utf8');
  const homeHtml = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const howHtml = await fs.readFile(path.join(ROOT, 'how-it-works', 'index.html'), 'utf8');
  assert(enIeHtml.includes('17 Mar 2027 – 21 Mar 2027') && enIeHtml.includes('2.50×'), '/country/ie/ must showcase the 2.50x St Patrick’s Day 5-day bridge (17–21 Mar 2027)');
  assert(homeHtml.includes('17–21 March 2027') && homeHtml.includes('2.50×') && homeHtml.includes('27 March–4 April 2027'), 'Homepage must showcase both the 2.50x St Patrick’s Day long weekend and 2.25x Easter week example');
  assert(howHtml.includes('2.50×') && howHtml.includes('4-day Monday–Thursday'), '/how-it-works/ must reflect V14 multi-workweek & Ireland 2.50x/2.25x arithmetic');

  // 8. Website email address audit (all public contact addresses must use @holidaymaximizer.com, never legacy @kattegatstudio.dk)
  for (const rel of ['contact/index.html', 'fr/contact/index.html', 'privacy/index.html', 'fr/privacy/index.html', 'legal/index.html', 'fr/legal/index.html', 'about/index.html', 'fr/about/index.html', 'sources/index.html', 'fr/sources/index.html']) {
    const pageContent = await fs.readFile(path.join(ROOT, rel), 'utf8');
    assert(pageContent.includes('mailto:contact@holidaymaximizer.com'), `${rel} must include mailto:contact@holidaymaximizer.com`);
    assert(!pageContent.includes('kattegatstudio.dk'), `${rel} must not reference unrouted kattegatstudio.dk email`);
  }

  return {
    patternReport,
    dk10Summary: `${dk10.usedLeave}/10 leave -> ${dk10.totalOff} days off (${dk10.picks.length} breaks, ${dk10.left} unused)`,
    dk20Summary: `${dk20.usedLeave}/20 leave -> ${dk20.totalOff} days off (${dk20.picks.length} breaks, ${dk20.left} unused)`,
    promotedSamples: { pt: flagshipCheck.pt, pl: flagshipCheck.pl, es: flagshipCheck.es, ch: flagshipCheck.ch, jp: flagshipCheck.jp },
    leapYearCheck: '2028-02-29 verified',
    icsCheck: 'DTSTART;VALUE=DATE:20270320 -> DTEND;VALUE=DATE:20270330 verified'
  };
}

async function runBrowserChecks() {
  const chromium = await loadChromium();
  const server = createStaticServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${baseUrl}/?eea=1`, { waitUntil: 'networkidle' });

    const navTiming = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      return { domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), loadMs: Math.round(n.loadEventEnd) };
    });

    await page.evaluate(() => {
      window.__cls = 0;
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });

    // Verify default year in December 2026 is 2027 + 12-month mini-calendar rendered
    const selectedYear = await page.locator('#year').inputValue();
    assert.equal(selectedYear, '2027', 'Planner must default to 2027 during peak season');
    const miniCalMonths = await page.locator('.mc-month').count();
    assert.equal(miniCalMonths, 12, '12-month visual mini-calendar must render all 12 months');

    // Test custom closure toggle speed (<50ms in-browser recalculation) & URL state encoding
    const toggleMs = await page.evaluate(async () => {
      const btn = document.querySelector('button[data-action="toggle-preset-free"]');
      const t0 = performance.now();
      btn.click();
      await new Promise(r => requestAnimationFrame(() => r()));
      return Math.round(performance.now() - t0);
    });
    assert(toggleMs < 50, `Custom closure toggle recalculation (${toggleMs}ms) must finish in <50ms`);
    const urlAfterToggle = page.url();
    assert(urlAfterToggle.includes('free='), 'Toggling a preset company day must encode &free= in shareable URL');

    const adsBeforeConsent = await page.locator('.adsterra-frame').count();
    assert.equal(adsBeforeConsent, 0);
    await page.click('#consent-accept');
    await page.waitForTimeout(300);
    const adsAfterConsent = await page.locator('.adsterra-frame').count();
    assert(adsAfterConsent >= 2);

    const t0 = Date.now();
    await page.selectOption('#workPattern', 'mon-thu');
    await page.waitForSelector('#resultsMeta');
    const interactionMs = Date.now() - t0;
    const metaTextMonThu = await page.locator('#resultsMeta').textContent();
    const legendRestText = await page.locator('.legend span').nth(2).textContent();

    await page.click('[data-open-consent]');
    await page.waitForSelector('#consent-decline');
    await page.click('#consent-decline');
    await page.waitForTimeout(200);
    const adsAfterRevoke = await page.locator('.adsterra-frame').count();
    assert.equal(adsAfterRevoke, 0);

    const desktopCls = await page.evaluate(() => Number(window.__cls.toFixed(4)));
    assert(desktopCls < 0.10, `Desktop CLS (${desktopCls}) must stay < 0.10`);
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(desktopOverflow, false, 'Zero horizontal overflow on desktop');

    // Narrow Mobile (320px) check
    const mobilePage = await browser.newPage({ viewport: { width: 320, height: 800 } });
    await mobilePage.goto(`${baseUrl}/?eea=0`, { waitUntil: 'networkidle' });
    const mobileOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(mobileOverflow, false, 'Zero horizontal overflow at 320px narrow mobile');
    const mobileAdWidths = await mobilePage.locator('.adsterra-frame').evaluateAll(els => els.map(e => e.getAttribute('width')));
    await mobilePage.keyboard.press('Tab');
    const firstFocused = await mobilePage.evaluate(() => document.activeElement?.className || document.activeElement?.tagName);

    // Ads-blocked simulation + German /de/ hub check
    const blockedContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await blockedContext.route('**/*bauval.org/**', route => route.abort());
    const blockedPage = await blockedContext.newPage();
    await blockedPage.goto(`${baseUrl}/country/pl/?eea=0`, { waitUntil: 'networkidle' });
    await blockedPage.waitForTimeout(400);
    const activeSlotsWhenBlocked = await blockedPage.locator('.ad-slot.ad-active').count();
    const plTripsVisibleWhenBlocked = await blockedPage.locator('.trip-card').count();
    assert.equal(activeSlotsWhenBlocked, 0);
    assert(plTripsVisibleWhenBlocked >= 5);

    await blockedPage.goto(`${baseUrl}/de/?eea=0`, { waitUntil: 'networkidle' });
    const deHubH1 = await blockedPage.locator('h1').textContent();
    const deDefaultCountry = await blockedPage.locator('#locale').inputValue();
    assert.equal(deDefaultCountry, 'DE');

    return {
      navTiming,
      toggleCustomDayMs: toggleMs,
      miniCalMonths,
      interactionMs,
      adsBeforeConsent,
      adsAfterConsent,
      adsAfterRevoke,
      metaTextMonThu,
      legendRestText,
      desktopCls,
      desktopOverflow,
      mobileOverflow,
      mobileAdWidths,
      firstFocused,
      adsBlockedPath: { activeSlotsWhenBlocked, plTripsVisibleWhenBlocked },
      germanHub: { deHubH1, deDefaultCountry }
    };
  } finally {
    await browser.close();
    server.close();
  }
}

const numResults = await runNumericalAndBoundaryChecks();
const browserResults = await runBrowserChecks();
console.log(JSON.stringify({ numResults, browserResults }, null, 2));
