import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const V12_FILE = path.join(ROOT, 'src', 'base', 'holidays-v12.json');
const OUT_FILE = path.join(ROOT, 'data', 'holidays-v13.json');

// Exact Gregorian Easter Sunday (Meeus/Jones/Butcher algorithm)
function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12, 0, 0);
}

function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0);
}
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function nthWeekdayOfMonth(year, month1Based, weekday0Sun, n) {
  const first = new Date(year, month1Based - 1, 1, 12, 0, 0);
  const offset = (weekday0Sun - first.getDay() + 7) % 7;
  return new Date(year, month1Based - 1, 1 + offset + (n - 1) * 7, 12, 0, 0);
}

// 1. PORTUGAL (PT): 13 mandatory national public holidays under Código do Trabalho Art. 234 (gov.pt)
function buildPortugal(year) {
  const easter = easterSunday(year);
  const items = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: iso(addDays(easter, -2)), name: 'Good Friday' },
    { date: iso(easter), name: 'Easter Sunday' },
    { date: `${year}-04-25`, name: 'Freedom Day' },
    { date: `${year}-05-01`, name: 'Labour Day' },
    { date: iso(addDays(easter, 60)), name: 'Corpus Christi' },
    { date: `${year}-06-10`, name: 'Portugal Day' },
    { date: `${year}-08-15`, name: 'Assumption Day' },
    { date: `${year}-10-05`, name: 'Republic Day' },
    { date: `${year}-11-01`, name: "All Saints' Day" },
    { date: `${year}-12-01`, name: 'Restoration of Independence' },
    { date: `${year}-12-08`, name: 'Immaculate Conception' },
    { date: `${year}-12-25`, name: 'Christmas Day' }
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

// 2. POLAND (PL): 14 statutory public holidays under Ustawa o dniach wolnych od pracy (incl. 24 Dec Wigilia effective 2025)
function buildPoland(year) {
  const easter = easterSunday(year);
  const items = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: `${year}-01-06`, name: 'Epiphany' },
    { date: iso(easter), name: 'Easter Sunday' },
    { date: iso(addDays(easter, 1)), name: 'Easter Monday' },
    { date: `${year}-05-01`, name: 'Labour Day' },
    { date: `${year}-05-03`, name: 'Constitution Day' },
    { date: iso(addDays(easter, 49)), name: 'Pentecost Sunday' },
    { date: iso(addDays(easter, 60)), name: 'Corpus Christi' },
    { date: `${year}-08-15`, name: 'Assumption of Mary' },
    { date: `${year}-11-01`, name: "All Saints' Day" },
    { date: `${year}-11-11`, name: 'National Independence Day' },
    { date: `${year}-12-24`, name: 'Christmas Eve (Wigilia)' },
    { date: `${year}-12-25`, name: 'Christmas Day' },
    { date: `${year}-12-26`, name: 'Second Day of Christmas' }
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

// 3. SPAIN (ES): Common mandatory national holidays across all Spain (BOE baseline; 15 Aug when weekday/Saturday; regional holidays noted)
function buildSpain(year) {
  const easter = easterSunday(year);
  const items = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: `${year}-01-06`, name: 'Epiphany (Día de Reyes)' },
    { date: iso(addDays(easter, -2)), name: 'Good Friday' },
    { date: `${year}-05-01`, name: 'Labour Day' },
    { date: `${year}-08-15`, name: 'Assumption of Mary' },
    { date: `${year}-10-12`, name: 'National Day of Spain' },
    { date: `${year}-11-01`, name: "All Saints' Day" },
    { date: `${year}-12-06`, name: 'Spanish Constitution Day' },
    { date: `${year}-12-08`, name: 'Immaculate Conception' },
    { date: `${year}-12-25`, name: 'Christmas Day' }
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

// 4. SWITZERLAND (CH - Canton of Zurich official full-day baseline, ch.ch / zh.ch)
function buildSwitzerlandZurich(year) {
  const easter = easterSunday(year);
  const items = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: `${year}-01-02`, name: "Berchtold's Day" },
    { date: iso(addDays(easter, -2)), name: 'Good Friday' },
    { date: iso(addDays(easter, 1)), name: 'Easter Monday' },
    { date: `${year}-05-01`, name: 'Labour Day' },
    { date: iso(addDays(easter, 39)), name: 'Ascension Day' },
    { date: iso(addDays(easter, 50)), name: 'Whit Monday' },
    { date: `${year}-08-01`, name: 'Swiss National Day' },
    { date: `${year}-12-25`, name: 'Christmas Day' },
    { date: `${year}-12-26`, name: "St Stephen's Day" }
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

// 5. JAPAN (JP): Cabinet Office of Japan (cao.go.jp) National Holidays + Furikae Kyujitsu + Kokumin no Kyujitsu
const JP_EQUINOX = {
  2026: { vernal: '03-20', autumnal: '09-23' }, // Note: 2026-09-21 Mon (Respect Aged) & 2026-09-23 Wed (Autumnal) -> Tue 2026-09-22 is Kokumin no Kyujitsu!
  2027: { vernal: '03-21', autumnal: '09-23' },
  2028: { vernal: '03-20', autumnal: '09-22' },
  2029: { vernal: '03-20', autumnal: '09-23' },
  2030: { vernal: '03-20', autumnal: '09-23' },
  2031: { vernal: '03-21', autumnal: '09-23' }
};

function buildJapan(year) {
  const eq = JP_EQUINOX[year];
  const base = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: iso(nthWeekdayOfMonth(year, 1, 1, 2)), name: 'Coming of Age Day' },
    { date: `${year}-02-11`, name: 'National Foundation Day' },
    { date: `${year}-02-23`, name: "The Emperor's Birthday" },
    { date: `${year}-${eq.vernal}`, name: 'Vernal Equinox Day' },
    { date: `${year}-04-29`, name: 'Shōwa Day' },
    { date: `${year}-05-03`, name: 'Constitution Memorial Day' },
    { date: `${year}-05-04`, name: 'Greenery Day' },
    { date: `${year}-05-05`, name: "Children's Day" },
    { date: iso(nthWeekdayOfMonth(year, 7, 1, 3)), name: 'Marine Day' },
    { date: `${year}-08-11`, name: 'Mountain Day' },
    { date: iso(nthWeekdayOfMonth(year, 9, 1, 3)), name: 'Respect for the Aged Day' },
    { date: `${year}-${eq.autumnal}`, name: 'Autumnal Equinox Day' },
    { date: iso(nthWeekdayOfMonth(year, 10, 1, 2)), name: 'Sports Day' },
    { date: `${year}-11-03`, name: 'Culture Day' },
    { date: `${year}-11-23`, name: 'Labour Thanksgiving Day' }
  ];

  const dateSet = new Set(base.map(h => h.date));
  const extras = [];

  // Rule 1: Furikae Kyujitsu — when a national holiday falls on Sunday, next non-holiday weekday is a substitute holiday
  for (const h of base) {
    const d = new Date(h.date + 'T12:00:00');
    if (d.getDay() === 0) {
      let sub = addDays(d, 1);
      while (dateSet.has(iso(sub))) sub = addDays(sub, 1);
      const subIso = iso(sub);
      dateSet.add(subIso);
      extras.push({ date: subIso, name: `Substitute Holiday (${h.name})` });
    }
  }

  // Rule 2: Kokumin no Kyujitsu — single non-Sunday working day sandwiched between two national holidays (e.g. Sep 22, 2026)
  const sortedBase = [...base].sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 0; i < sortedBase.length - 1; i++) {
    const d1 = new Date(sortedBase[i].date + 'T12:00:00');
    const d2 = new Date(sortedBase[i + 1].date + 'T12:00:00');
    const mid = addDays(d1, 1);
    if (iso(addDays(d1, 2)) === iso(d2) && mid.getDay() !== 0 && !dateSet.has(iso(mid))) {
      dateSet.add(iso(mid));
      extras.push({ date: iso(mid), name: "Citizens' Holiday (Kokumin no Kyūjitsu)" });
    }
  }

  return [...base, ...extras].sort((a, b) => a.date.localeCompare(b.date));
}

async function main() {
  const data = JSON.parse(await fs.readFile(V12_FILE, 'utf8'));
  const years = data.years; // [2026, 2027, 2028, 2029, 2030, 2031]

  data.locales['PT'] = {
    code: 'PT',
    label: 'Portugal',
    country: 'Portugal',
    region: 'Europe',
    note: '13 mandatory national public holidays under Código do Trabalho Art. 234. Carnival Tuesday and municipal St Anthony / St John holidays depend on municipality or collective agreement.'
  };
  data.locales['PL'] = {
    code: 'PL',
    label: 'Poland',
    country: 'Poland',
    region: 'Europe',
    note: '14 statutory public holidays including Christmas Eve (24 December Wigilia). Under Art. 130 § 2 of the Polish Labour Code, a public holiday falling on Saturday entitles Mon–Fri employees to an extra day off in the settlement period.'
  };
  data.locales['ES'] = {
    code: 'ES',
    label: 'Spain — National baseline',
    country: 'Spain',
    region: 'Europe',
    note: 'Common national statutory holidays (BOE). Autonomous communities add regional holidays (such as Maundy Thursday or Monday transfers when a holiday falls on Sunday) plus 2 municipal holidays.'
  };
  data.locales['CH'] = {
    code: 'CH',
    label: 'Switzerland — Zurich baseline',
    country: 'Switzerland',
    region: 'Europe',
    note: 'Swiss public holidays are set by cantons (only 1 August is federal nationwide). Baseline uses Canton of Zurich (10 statutory holidays); choose your canton in the planner.'
  };
  data.locales['JP'] = {
    code: 'JP',
    label: 'Japan',
    country: 'Japan',
    region: 'Asia',
    note: 'Official Cabinet Office national holidays (Shukujitsu) including statutory Monday substitute holidays (Furikae Kyūjitsu) and sandwiched Citizens’ Holidays.'
  };

  for (const [key, fn] of [
    ['PT', buildPortugal],
    ['PL', buildPoland],
    ['ES', buildSpain],
    ['CH', buildSwitzerlandZurich],
    ['JP', buildJapan]
  ]) {
    data.holidays[key] = {};
    for (const yr of years) {
      data.holidays[key][String(yr)] = fn(yr);
    }
  }

  await fs.writeFile(OUT_FILE, JSON.stringify(data, null, 2));
  console.log('Expanded holidays-v13.json locales:', Object.keys(data.locales).length);
  for (const k of ['PT', 'PL', 'ES', 'CH', 'JP']) {
    console.log(k, '2027 count:', data.holidays[k]['2027'].length, 'sample:', data.holidays[k]['2027'].slice(0, 3).map(x => x.date).join(', '));
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
