import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { chromium } from 'file:///c:/Users/HP-User/Downloads/canichargehere.com/node_modules/playwright/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ARTIFACT_DIR = 'C:/Users/HP-User/.gemini/antigravity/brain/bac83926-cae2-42a1-95b6-441468267346';

const TARGETS = [
  {
    id: 'de',
    key: 'DE-BE',
    lang: 'de',
    locale: 'de-DE',
    badge: 'DEUTSCHLAND · BRÜCKENTAGE 2027 SPICKZETTEL',
    headline: (u, t) => `Aus ${u} Urlaubstagen ${t} freie Tage machen`,
    effLabel: 'FAKTOR',
    colWindow: 'Freier Zeitraum',
    colOff: 'Frei',
    colBook: 'Urlaub einreichen am',
    colHol: 'Genutzte Feiertage',
    footLeft: left => `+ ${left} Resturlaubstage frei verfügbar · Alle Bundesländer im Rechner`,
    urlText: 'holidaymaximizer.com/de/'
  },
  {
    id: 'us',
    key: 'US',
    lang: 'en',
    locale: 'en-US',
    badge: 'UNITED STATES · 2027 FEDERAL HOLIDAYS PTO CHEAT-SHEET',
    headline: (u, t) => `Turn ${u} PTO Days Into ${t} Days Off in 2027`,
    effLabel: 'MULTIPLIER',
    colWindow: 'Break Window',
    colOff: 'Total Off',
    colBook: 'PTO Workdays to Request',
    colHol: 'Federal Holiday(s) Bridged',
    footLeft: left => `+ ${left} PTO day(s) still left over · Toggle Black Friday in 1 click`,
    urlText: 'holidaymaximizer.com/country/us/'
  },
  {
    id: 'gb',
    key: 'GB-ENG',
    lang: 'en',
    locale: 'en-GB',
    badge: 'UNITED KINGDOM · 2027 BANK HOLIDAY CHEAT-SHEET',
    headline: (u, t) => `Turn ${u} Annual Leave Days Into ${t} Days Off`,
    effLabel: 'MULTIPLIER',
    colWindow: 'Break Window',
    colOff: 'Total Off',
    colBook: 'Annual Leave Days to Book',
    colHol: 'Bank Holiday(s) Bridged',
    footLeft: left => `+ ${left} leave day(s) still free · England/Wales, Scotland & NI`,
    urlText: 'holidaymaximizer.com/country/gb/'
  },
  {
    id: 'ie',
    key: 'IE',
    lang: 'en',
    locale: 'en-IE',
    badge: 'IRELAND · 2027 BANK HOLIDAYS LEAVE CHEAT-SHEET',
    headline: (u, t) => `Turn ${u} Annual Leave Days Into ${t} Days Off`,
    effLabel: 'MULTIPLIER',
    colWindow: 'Break Window',
    colOff: 'Total Off',
    colBook: 'Workdays to Book Off',
    colHol: 'Irish Public Holiday(s)',
    footLeft: left => `All 10 Irish statutory public holidays · Free .ics calendar export`,
    urlText: 'holidaymaximizer.com/country/ie/'
  },
  {
    id: 'nl',
    key: 'NL',
    lang: 'nl',
    locale: 'nl-NL',
    badge: 'NEDERLAND · BRUGDAGEN & FEESTDAGEN 2027 OVERZICHT',
    headline: (u, t) => `Van ${u} Vakantiedagen naar ${t} Dagen Vrij in 2027`,
    effLabel: ' RENDEMENT',
    colWindow: 'Vrije Periode',
    colOff: 'Vrij',
    colBook: 'Vakantiedagen Opnemen',
    colHol: 'Feestdagen in Periode',
    footLeft: left => `+ ${left} van 20 vakantiedagen nog vrij voor de zomervakantie!`,
    urlText: 'holidaymaximizer.com/country/nl/'
  },
  {
    id: 'es',
    key: 'ES',
    lang: 'es',
    locale: 'es-ES',
    badge: 'ESPAÑA · CALENDARIO DE PUENTES Y VACACIONES 2027 (BOE)',
    headline: (u, t) => `Convierte ${u} Días de Vacaciones en ${t} Días Libres`,
    effLabel: 'MULTIPLICADOR',
    colWindow: 'Puente / Periodo Libre',
    colOff: 'Libres',
    colBook: 'Días Laborables a Pedir',
    colHol: 'Festivos Oficiales',
    footLeft: left => `+ ${left} día(s) restantes · Elige tu Comunidad Autónoma en la web`,
    urlText: 'holidaymaximizer.com/es/'
  }
];

const esc = s => String(s || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const HOLIDAY_TRANSLATIONS = {
  de: {
    "International Women's Day": 'Internationaler Frauentag',
    'Good Friday': 'Karfreitag',
    'Easter Monday': 'Ostermontag',
    'Ascension Day': 'Christi Himmelfahrt',
    'Whit Monday': 'Pfingstmontag',
    'Labour Day': 'Tag der Arbeit',
    'German Unity Day': 'Tag der Deutschen Einheit'
  },
  nl: {
    'Easter Monday': 'Tweede Paasdag',
    "King's Day": 'Koningsdag',
    'Liberation Day': 'Bevrijdingsdag',
    'Ascension Day': 'Hemelvaartsdag',
    'Whit Monday': 'Tweede Pinksterdag'
  },
  es: {
    "New Year's Day": 'Año Nuevo',
    'Epiphany (Día de Reyes)': 'Día de Reyes',
    'Good Friday': 'Viernes Santo',
    'National Day of Spain': 'Fiesta Nacional (12 Oct)',
    "All Saints' Day": 'Todos los Santos',
    'Spanish Constitution Day': 'Día de la Constitución',
    'Immaculate Conception': 'Inmaculada Concepción'
  }
};

function translateHolidayName(name, lang) {
  return HOLIDAY_TRANSLATIONS[lang]?.[name] || name;
}

function fmtShort(d, locale) {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(d);
}

function buildCheatSheetHtml(cfg, plan) {
  const rowsHtml = plan.picks.slice(0, 6).map((p, idx) => {
    const leaveDays = p.days.filter(x => x.type === 'work').map(x => fmtShort(x.date, cfg.locale)).join(', ');
    const hols = [...new Set(p.days.filter(x => x.type === 'holiday').map(x => translateHolidayName(x.name, cfg.lang)))].slice(0, 2).join(' + ');
    const offUnit = cfg.lang === 'de' ? 'Tage' : cfg.lang === 'es' ? 'días' : cfg.lang === 'nl' ? 'dgn' : 'days';
    const bookBadge = cfg.lang === 'de'
      ? `${p.leave}d Urlaub`
      : cfg.lang === 'es'
        ? `${p.leave}d pedidos`
        : cfg.lang === 'nl'
          ? `${p.leave}d verlof`
          : `Book ${p.leave}d`;
    return `<tr class="${idx % 2 === 0 ? 'even' : 'odd'}">
      <td class="win"><strong>${fmtShort(p.start, cfg.locale)} – ${fmtShort(p.end, cfg.locale)}</strong></td>
      <td class="off"><span class="off-pill">${p.total} ${offUnit}</span> <span class="book-pill">${bookBadge}</span></td>
      <td class="book">${esc(leaveDays)}</td>
      <td class="hol">${esc(hols)}</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
    body{width:1200px;height:675px;background:linear-gradient(135deg,#0f291e 0%,#173c2e 55%,#1f513d 100%);padding:30px;display:flex}
    .card{width:100%;height:100%;background:#f8fbf9;border-radius:26px;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 24px 54px rgba(0,0,0,.36)}
    .top{background:#173c2e;color:#fff;padding:24px 36px;display:flex;justify-content:space-between;align-items:center;gap:20px}
    .brand{display:flex;align-items:center;gap:12px;margin-bottom:8px}
    .mark{width:34px;height:34px;border-radius:50%;background:#f1783e;color:#fff;font-weight:900;font-size:20px;display:flex;align-items:center;justify-content:center}
    .eyebrow{color:#9fd8bc;font-weight:800;font-size:14px;letter-spacing:.07em;text-transform:uppercase}
    h1{font-size:34px;font-weight:900;letter-spacing:-.025em;line-height:1.12}
    .mult{background:#f1783e;border-radius:18px;padding:12px 22px;text-align:center;min-width:155px}
    .mult strong{display:block;font-size:36px;font-weight:900;line-height:1}
    .mult span{font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
    .table-wrap{padding:16px 32px;flex:1;display:flex;align-items:center}
    table{width:100%;border-collapse:separate;border-spacing:0 7px;font-size:15px}
    th{text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:#52665b;padding:0 12px 4px;font-weight:800}
    td{padding:10px 12px;color:#1e293b;vertical-align:middle;border-top:1px solid #dce7df;border-bottom:1px solid #dce7df}
    tr.even td{background:#ffffff}
    tr.odd td{background:#eef6f1}
    td:first-child{border-left:1px solid #dce7df;border-radius:11px 0 0 11px;white-space:nowrap;color:#173c2e;font-size:15.5px}
    td:last-child{border-right:1px solid #dce7df;border-radius:0 11px 11px 0;color:#166534;font-weight:700;font-size:13.5px}
    .off{white-space:nowrap}
    .off-pill{background:#dcfce7;color:#14532d;font-weight:900;padding:4px 9px;border-radius:999px;font-size:13.5px;border:1px solid #86efac}
    .book-pill{background:#fef3c7;color:#92400e;font-weight:800;padding:4px 8px;border-radius:999px;font-size:12.5px;border:1px solid #fcd34d;margin-left:4px}
    .book{font-weight:700;color:#334155;font-size:14px}
    .bot{padding:12px 36px 20px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #e2ece5;background:#f1f7f3}
    .foot-note{font-size:14.5px;font-weight:700;color:#33463c}
    .url{font-size:18px;font-weight:900;color:#173c2e;background:#fff;padding:6px 16px;border-radius:999px;border:1.5px solid #2b6b4f}
  </style></head><body><div class="card">
    <div class="top">
      <div>
        <div class="brand"><div class="mark">✓</div><div class="eyebrow">${esc(cfg.badge)}</div></div>
        <h1>${esc(cfg.headline(plan.usedLeave, plan.totalOff))}</h1>
      </div>
      <div class="mult"><strong>${plan.multiplier.toFixed(2)}×</strong><span>${esc(cfg.effLabel)}</span></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>${esc(cfg.colWindow)}</th><th>${esc(cfg.colOff)}</th><th>${esc(cfg.colBook)}</th><th>${esc(cfg.colHol)}</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="bot">
      <span class="foot-note">✓ ${esc(cfg.footLeft(plan.left))}</span>
      <span class="url">${esc(cfg.urlText)}</span>
    </div>
  </div></body></html>`;
}

async function main() {
  const outDir = path.join(ROOT, 'assets', 'cheatsheets');
  await fs.mkdir(outDir, { recursive: true });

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
  const summaries = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 2 });
    for (const cfg of TARGETS) {
      const hs = [2026, 2027, 2028].flatMap(y => data.holidays[cfg.key]?.[String(y)] || []);
      const plan = ctx.buildAnnualPlan(hs, 2027, 20, null, 'mon-fri');
      const html = buildCheatSheetHtml(cfg, plan);
      await page.setContent(html, { waitUntil: 'load' });
      const fileName = `cheatsheet-${cfg.id}-2027.png`;
      const sitePath = path.join(outDir, fileName);
      const artPath = path.join(ARTIFACT_DIR, fileName);
      await page.screenshot({ path: sitePath, type: 'png' });
      await fs.copyFile(sitePath, artPath);
      summaries[cfg.id] = {
        usedLeave: plan.usedLeave,
        totalOff: plan.totalOff,
        left: plan.left,
        multiplier: plan.multiplier.toFixed(2),
        breaks: plan.picks.map(p => ({
          window: `${fmtShort(p.start, cfg.locale)} – ${fmtShort(p.end, cfg.locale)}`,
          total: p.total,
          leave: p.leave,
          book: p.days.filter(x => x.type === 'work').map(x => fmtShort(x.date, cfg.locale)).join(', '),
          holidays: [...new Set(p.days.filter(x => x.type === 'holiday').map(x => x.name))].join(' + ')
        }))
      };
    }
    console.log(JSON.stringify(summaries, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
