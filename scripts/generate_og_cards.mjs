import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { chromium } from 'file:///c:/Users/HP-User/Downloads/canichargehere.com/node_modules/playwright/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const COUNTRIES = [
  ['DK', 'DK', 'Denmark', 'Ferieplanlægger & Fridage 2027'],
  ['GB', 'GB-ENG', 'United Kingdom', 'Bank Holiday Hacks 2027'],
  ['IE', 'IE', 'Ireland', 'Bank Holiday Hacks 2027'],
  ['DE', 'DE-BE', 'Germany', 'Brückentage 2027'],
  ['FR', 'FR', 'France', 'Ponts 2027 & Congés Payés'],
  ['NL', 'NL', 'Netherlands', 'Brugdagen 2027'],
  ['IT', 'IT', 'Italy', 'Ponti 2027'],
  ['US', 'US', 'United States', 'How to Maximize PTO in 2027'],
  ['AT', 'AT', 'Austria', 'Fenstertage & Brückentage 2027'],
  ['BE', 'BE', 'Belgium', 'Ponts & Brugdagen 2027'],
  ['CA', 'CA', 'Canada', 'Stat Holidays & PTO Hacks 2027'],
  ['AU', 'AU-NSW', 'Australia', 'Public Holiday Hacks 2027'],
  ['SE', 'SE', 'Sweden', 'Klämdagar 2027'],
  ['NO', 'NO', 'Norway', 'Inneklemte dager 2027'],
  ['FI', 'FI', 'Finland', 'Arkipyhät 2027'],
  ['PT', 'PT', 'Portugal', 'Pontes e Feriados 2027'],
  ['PL', 'PL', 'Poland', 'Długie weekendy 2027'],
  ['ES', 'ES', 'Spain', 'Puentes 2027'],
  ['CH', 'CH', 'Switzerland', 'Brückentage & Ponts 2027'],
  ['JP', 'JP', 'Japan', 'Golden Week & Renkyū 2027']
];

function renderCardHtml({ badge, title, subtitle, statLeft, statRight, mult, foot }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
    body{width:1200px;height:630px;background:linear-gradient(135deg,#112c21 0%,#173c2e 55%,#215742 100%);display:flex;align-items:center;justify-content:center;padding:42px}
    .card{width:100%;height:100%;background:#f8fbf9;border-radius:32px;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 24px 60px rgba(0,0,0,.35)}
    .top{background:#173c2e;padding:38px 48px;display:flex;justify-content:space-between;align-items:center;color:#fff}
    .brand{display:flex;align-items:center;gap:16px;margin-bottom:14px}
    .mark{width:44px;height:44px;border-radius:50%;background:#f1783e;color:#fff;font-weight:900;font-size:26px;display:flex;align-items:center;justify-content:center}
    .eyebrow{color:#9fd8bc;font-weight:800;font-size:18px;letter-spacing:.06em;text-transform:uppercase}
    h1{font-size:44px;font-weight:900;letter-spacing:-.03em;line-height:1.12;max-width:780px}
    .mult{background:#f1783e;border-radius:22px;padding:18px 28px;text-align:center;min-width:190px}
    .mult strong{display:block;font-size:46px;font-weight:900;line-height:1}
    .mult span{font-size:14px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.95}
    .mid{padding:34px 48px;display:flex;gap:24px;align-items:stretch}
    .box{flex:1;background:#fff;border:2px solid #d5e4da;border-radius:22px;padding:24px 28px}
    .box.amber{background:#fffbeb;border-color:#f59e0b}
    .box.green{background:#ecfdf5;border-color:#10b981}
    .lbl{font-size:15px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:#52665b;margin-bottom:8px}
    .val{font-size:36px;font-weight:900;color:#173c2e}
    .sub{font-size:18px;color:#3b4f44;margin-top:6px;font-weight:650}
    .bot{padding:0 48px 32px;display:flex;justify-content:space-between;align-items:center;font-size:19px;font-weight:750;color:#2c4237}
    .domain{color:#173c2e;font-weight:900;font-size:22px}
  </style></head><body><div class="card">
    <div class="top">
      <div>
        <div class="brand"><div class="mark">✓</div><div class="eyebrow">${badge}</div></div>
        <h1>${title}</h1>
      </div>
      <div class="mult"><strong>${mult}</strong><span>Multiplier</span></div>
    </div>
    <div class="mid">
      <div class="box amber"><div class="lbl">Annual Leave Booked</div><div class="val">${statLeft}</div><div class="sub">${subtitle}</div></div>
      <div class="box green"><div class="lbl">Total Consecutive Rest</div><div class="val">${statRight}</div><div class="sub">12-Month Visual Calendar + .ics Export</div></div>
    </div>
    <div class="bot"><span>${foot}</span><span class="domain">holidaymaximizer.com</span></div>
  </div></body></html>`;
}

async function main() {
  const ogDir = path.join(ROOT, 'assets', 'og');
  await fs.mkdir(ogDir, { recursive: true });

  const data = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'holidays-v13.json'), 'utf8'));
  const appCode = await fs.readFile(path.join(ROOT, 'scripts', 'client_bundle_src.js'), 'utf8');
  const ctx = vm.createContext({
    document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } },
    window: { addEventListener() {}, location: { search: '', href: 'https://holidaymaximizer.com/' }, innerWidth: 1280 },
    localStorage: { getItem() { return null; }, setItem() {} },
    navigator: {},
    location: { search: '', pathname: '/', protocol: 'https:' },
    console, Intl, Date, Map, Set, URL, URLSearchParams, Float64Array, Uint8Array
  });
  vm.runInContext(appCode, ctx);

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

    for (const [cc, key, name, nativeTerm] of COUNTRIES) {
      const hs = [2026, 2027, 2028].flatMap(y => data.holidays[key]?.[String(y)] || []);
      const plan = ctx.buildAnnualPlan(hs, 2027, 20, null, 'mon-fri');
      const html = renderCardHtml({
        badge: `${name} · ${nativeTerm}`,
        title: `${name} 2027 Leave Cheat-Sheet`,
        subtitle: `Across ${plan.picks.length} non-overlapping 2027 holiday bridges`,
        statLeft: `${plan.usedLeave} Leave Days`,
        statRight: `${plan.totalOff} Days Off`,
        mult: `${plan.multiplier.toFixed(2)}×`,
        foot: `✓ Verified official 2027 public holidays · ${plan.left} leave day(s) still free`
      });
      await page.setContent(html, { waitUntil: 'load' });
      await page.screenshot({ path: path.join(ogDir, `og-${cc.toLowerCase()}-2027.png`), type: 'png' });
    }

    // French Hub OG card
    await page.setContent(renderCardHtml({
      badge: 'HolidayMaximizer · Édition 2027',
      title: 'Ponts 2027 & Optimiseur de Congés Payés',
      subtitle: '20 pays vérifiés · Semaine 4 ou 5 jours · Jours RTT',
      statLeft: '10 à 20 Jours',
      statRight: 'Jusqu’à 47 Jours Off',
      mult: '2,50×+',
      foot: '✓ Calendrier visuel 12 mois + Export .ics gratuit sans compte'
    }), { waitUntil: 'load' });
    await page.screenshot({ path: path.join(ogDir, 'og-fr.png'), type: 'png' });

    // German Hub OG card
    await page.setContent(renderCardHtml({
      badge: 'HolidayMaximizer · DACH 2027',
      title: 'Brückentage 2027 Rechner & Urlaubsplaner',
      subtitle: 'Alle Bundesländer, Österreich & Schweiz im Vergleich',
      statLeft: 'Wenige Urlaubstage',
      statRight: 'Doppelt frei',
      mult: '2,50×+',
      foot: '✓ Visueller 12-Monats-Kalender + Kostenloser .ics-Export'
    }), { waitUntil: 'load' });
    await page.screenshot({ path: path.join(ogDir, 'og-de.png'), type: 'png' });

    // Global default og-card.png
    await page.setContent(renderCardHtml({
      badge: 'HolidayMaximizer · 2027 Peak Season',
      title: 'Turn Your 2027 Leave Into Double the Days Off',
      subtitle: '200+ Countries · Regional Calendars · Custom Company Days',
      statLeft: '10–20 Leave Days',
      statRight: 'Up to 47 Days Off',
      mult: '2.50×+',
      foot: '✓ Interactive 12-Month Calendar · Instant .ics & PNG Export'
    }), { waitUntil: 'load' });
    await page.screenshot({ path: path.join(ROOT, 'assets', 'og-card.png'), type: 'png' });

    console.log(`Generated ${COUNTRIES.length + 3} branded 1200x630 OG PNG cards.`);
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
