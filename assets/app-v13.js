const HM = {
  data: null,
  countries: [],
  subs: {},
  lang: 'en',
  cache: {},
  lastTrips: [],
  lastPlan: null,
  lastHolidays: [],
  extraFreeDays: new Set(),
  blackoutDays: new Set(),
  customClickMode: 'free',
  telemetry: { events: [], returnUser: false, visitCount: 1 }
};
const $ = s => document.querySelector(s);

const ADSTERRA_CONFIG = {
  enabled: true,
  domainId: 6176073,
  publisherId: 3529548,
  units: {
    desktopBanner: {
      id: 32097205,
      alias: '728x90_1',
      key: '8da4f60a736e13046a9c88be9b8de6bd',
      width: 728,
      height: 90,
      scriptUrl: 'https://bauval.org/22/8da4f60a736e13046a9c88be9b8de6bd'
    },
    rectangleBanner: {
      id: 32097166,
      alias: '300x250_1',
      key: '17d46e7ef75e864b11e99a78a4ef5046',
      width: 300,
      height: 250,
      scriptUrl: 'https://bauval.org/22/17d46e7ef75e864b11e99a78a4ef5046'
    },
    mobileBanner: {
      id: 32097241,
      alias: '320x50_1',
      key: '5302600cb2f933f200f0cf885a9bf708',
      width: 320,
      height: 50,
      scriptUrl: 'https://bauval.org/22/5302600cb2f933f200f0cf885a9bf708'
    }
  }
};

const REFERRAL_CONFIG = /*__AFFILIATE_CONFIG_START__*/ {
  enabled: true,
  provider: "travelpayouts",
  partnerConfigured: true,
  affiliateId: "826873",
  trsId: "621892",
  originAirports: {"DK":"CPH","GB":"LON","IE":"DUB","DE":"FRA","FR":"PAR","NL":"AMS","IT":"ROM","US":"NYC","AT":"VIE","BE":"BRU","CA":"YTO","AU":"SYD","SE":"STO","NO":"OSL","FI":"HEL","PT":"LIS","PL":"WAW","ES":"MAD","CH":"ZRH","JP":"TYO"},
  templates: {"google_flights_default":"https://www.google.com/travel/flights?q={query}","travelpayouts":"https://tp.media/r?campaign_id=100&marker={affiliateId}&p=4114&trs={trsId}&u={encodedTarget}","travelpayouts_hotels":"https://tp.media/r?campaign_id=137&marker={affiliateId}&p=4110&trs={trsId}&u={encodedHotelTarget}"},
  buildUrl(countryName, startIso, endIso, originCode = '') {
    const q = encodeURIComponent(`${countryName} ${startIso} to ${endIso}`);
    if (this.partnerConfigured && this.affiliateId) {
      const baseCc = String(originCode || 'GB').split('-')[0].toUpperCase();
      const iata = this.originAirports[baseCc] || 'LON';
      const target = encodeURIComponent(`https://www.aviasales.com/?origin_iata=${iata}&depart_date=${startIso}&return_date=${endIso}`);
      return `https://tp.media/r?campaign_id=100&marker=${encodeURIComponent(this.affiliateId)}&p=4114&trs=${encodeURIComponent(this.trsId || '621892')}&u=${target}`;
    }
    return `https://www.google.com/travel/flights?q=${q}`;
  },
  buildHotelUrl() {
    if (this.partnerConfigured && this.affiliateId) {
      const target = encodeURIComponent('https://www.klook.com/hotels/');
      return `https://tp.media/r?campaign_id=137&marker=${encodeURIComponent(this.affiliateId)}&p=4110&trs=${encodeURIComponent(this.trsId || '621892')}&u=${target}`;
    }
    return 'https://www.klook.com/hotels/';
  }
} /*__AFFILIATE_CONFIG_END__*/;

function makeDate(y, m, d) {
  return new Date(y, m, d, 12, 0, 0);
}
function parseIso(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return makeDate(y, m - 1, d);
}
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(d, n) {
  return makeDate(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function getWorkPattern() {
  const el = $('#workPattern');
  return el ? el.value : 'mon-fri';
}
function isWeekend(d, pattern = 'mon-fri') {
  const day = d.getDay();
  if (pattern === 'sun-thu') return day === 5 || day === 6;
  if (pattern === 'mon-thu') return day === 5 || day === 6 || day === 0;
  if (pattern === 'tue-sat') return day === 0 || day === 1;
  return day === 0 || day === 6;
}

function localeTag(lang) {
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'de') return 'de-DE';
  if (lang === 'es') return 'es-ES';
  return 'en-GB';
}

function tStr(en, fr, de, es) {
  if (HM.lang === 'fr') return fr;
  if (HM.lang === 'de') return de || en;
  if (HM.lang === 'es') return es || en;
  return en;
}

function getPatternMeta(pattern = 'mon-fri', lang = 'en') {
  const pick = (en, fr, de, es) => (lang === 'fr' ? fr : lang === 'de' ? de : lang === 'es' ? (es || en) : en);
  const map = {
    'mon-fri': {
      workdaysPerWeek: 5,
      workLabel: pick('Mon–Fri workweek', 'Semaine Lun–Ven', 'Mo–Fr Arbeitswoche', 'Jornada Lun–Vie'),
      restLabel: pick('weekend days (Sat–Sun)', 'jours de week-end (Sam–Dim)', 'Wochenendtage (Sa–So)', 'fines de semana (Sáb–Dom)'),
      restShort: pick('weekend days', 'jours de week-end', 'Wochenendtage', 'fines de semana'),
      assumption: pick(
        'Schedule assumption: Monday–Friday workdays with Saturday–Sunday rest days.',
        'Hypothèse : jours ouvrés du lundi au vendredi, repos le samedi et le dimanche.',
        'Annahme: Arbeitstage Montag–Freitag, freie Wochenendtage Samstag–Sonntag.',
        'Supuesto: días laborables de lunes a viernes y descanso sábado y domingo.'
      )
    },
    'mon-thu': {
      workdaysPerWeek: 4,
      workLabel: pick('4-day Mon–Thu workweek', 'Semaine de 4 jours Lun–Jeu', '4-Tage-Woche Mo–Do', 'Jornada 4 días Lun–Jue'),
      restLabel: pick('rest days (Fri–Sun)', 'jours de repos (Ven–Dim)', 'Ruhetage (Fr–So)', 'días libres (Vie–Dom)'),
      restShort: pick('rest days (Fri–Sun)', 'jours de repos (Ven–Dim)', 'Ruhetage (Fr–So)', 'días libres (Vie–Dom)'),
      assumption: pick(
        'Schedule assumption: 4-day Monday–Thursday workweek with Friday–Sunday rest days. Public holidays falling on Friday–Sunday are already rest days unless your contract grants a replacement day.',
        'Hypothèse : semaine de 4 jours (lundi–jeudi travaillés, vendredi–dimanche en repos). Les jours fériés tombant un vendredi, samedi ou dimanche ne sont pas comptés comme jours ouvrés économisés.',
        'Annahme: 4-Tage-Woche Montag–Donnerstag (Freitag–Sonntag frei). Feiertage von Freitag bis Sonntag zählen als reguläre Ruhetage.',
        'Supuesto: jornada de 4 días lunes–jueves (viernes–domingo libres). Los festivos en viernes–domingo ya son días de descanso.'
      )
    },
    'sun-thu': {
      workdaysPerWeek: 5,
      workLabel: pick('Sun–Thu workweek', 'Semaine Dim–Jeu', 'So–Do Arbeitswoche', 'Jornada Dom–Jue'),
      restLabel: pick('weekend days (Fri–Sat)', 'jours de week-end (Ven–Sam)', 'Wochenendtage (Fr–Sa)', 'descanso (Vie–Sáb)'),
      restShort: pick('weekend days (Fri–Sat)', 'jours de week-end (Ven–Sam)', 'Wochenendtage (Fr–Sa)', 'descanso (Vie–Sáb)'),
      assumption: pick(
        'Schedule assumption: Sunday–Thursday workdays with Friday–Saturday weekend rest days.',
        'Hypothèse : jours ouvrés du dimanche au jeudi, week-end le vendredi et le samedi.',
        'Annahme: Arbeitstage Sonntag–Donnerstag mit Ruhetagen am Freitag und Samstag.',
        'Supuesto: días laborables de domingo a jueves y descanso viernes y sábado.'
      )
    },
    'tue-sat': {
      workdaysPerWeek: 5,
      workLabel: pick('Tue–Sat workweek', 'Semaine Mar–Sam', 'Di–Sa Arbeitswoche', 'Jornada Mar–Sáb'),
      restLabel: pick('rest days (Sun–Mon)', 'jours de repos (Dim–Lun)', 'Ruhetage (So–Mo)', 'descanso (Dom–Lun)'),
      restShort: pick('rest days (Sun–Mon)', 'jours de repos (Dim–Lun)', 'Ruhetage (So–Mo)', 'descanso (Dom–Lun)'),
      assumption: pick(
        'Schedule assumption: Tuesday–Saturday workdays with Sunday–Monday rest days.',
        'Hypothèse : jours ouvrés du mardi au samedi, repos le dimanche et le lundi.',
        'Annahme: Arbeitstage Dienstag–Samstag mit Ruhetagen am Sonntag und Montag.',
        'Supuesto: días laborables de martes a sábado y descanso domingo y lunes.'
      )
    }
  };
  return map[pattern] || map['mon-fri'];
}

const FMT_CACHE = {};
const FMT_STR_CACHE = new Map();
function fmt(d, withYear = false) {
  const tag = localeTag(HM.lang);
  const strKey = `${tag}|${withYear ? 1 : 0}|${d.getTime()}`;
  const cached = FMT_STR_CACHE.get(strKey);
  if (cached !== undefined) return cached;
  const key = `${tag}-${withYear ? 'y' : 'n'}`;
  if (!FMT_CACHE[key]) {
    FMT_CACHE[key] = new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' } : {})
    });
  }
  const res = FMT_CACHE[key].format(d);
  if (FMT_STR_CACHE.size < 6000) FMT_STR_CACHE.set(strKey, res);
  return res;
}
function fmtMonthShort(d) {
  const tag = localeTag(HM.lang);
  const strKey = `m|${tag}|${d.getMonth()}`;
  const cached = FMT_STR_CACHE.get(strKey);
  if (cached !== undefined) return cached;
  const key = `m-${tag}`;
  if (!FMT_CACHE[key]) {
    FMT_CACHE[key] = new Intl.DateTimeFormat(tag, { month: 'short' });
  }
  const res = FMT_CACHE[key].format(d);
  FMT_STR_CACHE.set(strKey, res);
  return res;
}
function fmtEfficiency(n) {
  const tag = localeTag(HM.lang);
  const key = `num-${tag}`;
  if (!FMT_CACHE[key]) {
    FMT_CACHE[key] = new Intl.NumberFormat(tag, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }
  return FMT_CACHE[key].format(n);
}
function baseCode(code) {
  return code.includes('-') ? code.split('-')[0] : code;
}

function trackAggregateEvent(event, extra = {}) {
  try {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const route = typeof location !== 'undefined' ? (location.pathname || '/') : '/';
    const countrySelected = extra.countryPage || ($('#region')?.value || $('#locale')?.value || '');
    const payload = {
      event_type: event,
      event,
      route,
      country_selected: countrySelected,
      countryPage: countrySelected,
      device_type: isMobile ? 'mobile' : 'desktop',
      device: isMobile ? 'mobile' : 'desktop',
      lang: HM.lang || 'en',
      slot: extra.slot || '',
      unit: extra.unit || '',
      ts: Date.now()
    };
    HM.telemetry.events.push(payload);
    setTimeout(() => {
      try {
        const key = 'hm_agg_counts_v13';
        const counts = JSON.parse(localStorage.getItem(key) || '{}');
        counts[event] = (counts[event] || 0) + 1;
        localStorage.setItem(key, JSON.stringify(counts));
      } catch (_) {}
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && typeof location !== 'undefined' && location.protocol.startsWith('http')) {
          const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
          navigator.sendBeacon('/api/event', blob);
        }
      } catch (_) {}
    }, 0);
  } catch (_) {}
}

function initReturnUseTracking() {
  try {
    const key = 'hm_visit_meta_v13';
    const today = iso(makeDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify({ firstDate: today, lastDate: today, visits: 1 }));
    } else {
      const parsed = JSON.parse(raw);
      parsed.visits = (parsed.visits || 1) + 1;
      HM.telemetry.visitCount = parsed.visits;
      if (parsed.lastDate !== today || parsed.visits > 1) {
        HM.telemetry.returnUser = true;
        trackAggregateEvent('return_visit');
      }
      parsed.lastDate = today;
      localStorage.setItem(key, JSON.stringify(parsed));
    }
  } catch (_) {}
}

function setupLanguageSwitch() {
  const links = [...document.querySelectorAll('.lang-switch a')];
  if (!links.length) return;
  const tail = location.search + location.hash;
  const altEn = document.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute('href');
  const altFr = document.querySelector('link[rel="alternate"][hreflang="fr"]')?.getAttribute('href');
  const altDe = document.querySelector('link[rel="alternate"][hreflang="de"]')?.getAttribute('href');
  for (const a of links) {
    const t = a.textContent.trim().toUpperCase();
    const targetAlt = t === 'EN' ? altEn : t === 'FR' ? altFr : t === 'DE' ? altDe : null;
    if (targetAlt) {
      try {
        const u = new URL(targetAlt);
        a.href = (u.search ? u.pathname + u.search + u.hash : u.pathname + tail);
      } catch (_) {}
    }
  }
}

function canonicalHolidayName(code, date, name) {
  const cc = baseCode(code), md = date.slice(5);
  const fr = HM.lang === 'fr';
  const de = HM.lang === 'de';
  const map = {
    DK: { '12-25': fr ? 'Jour de Noël' : de ? '1. Weihnachtstag' : 'Christmas Day', '12-26': fr ? 'Deuxième jour de Noël' : de ? '2. Weihnachtstag' : 'Second Day of Christmas' },
    GB: { '12-25': fr ? 'Jour de Noël' : 'Christmas Day', '12-26': 'Boxing Day' },
    IE: { '12-25': fr ? 'Jour de Noël' : 'Christmas Day', '12-26': fr ? 'Saint-Étienne' : "St Stephen's Day" },
    AU: { '12-26': 'Boxing Day' },
    NZ: { '12-26': 'Boxing Day' },
    CA: { '12-26': 'Boxing Day' }
  };
  return map[cc]?.[md] || name;
}

async function apiHolidays(code, year) {
  const cc = baseCode(code), key = `${cc}-${year}`;
  if (HM.cache[key]) return HM.cache[key];
  const storageKey = `hm-holidays-v13-${key}`;
  try {
    const cached = localStorage.getItem(storageKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.items) && Date.now() - parsed.saved < 86400000) {
        HM.cache[key] = parsed.items;
        return parsed.items;
      }
    }
  } catch (_) {}
  try {
    const r = await fetch(`https://nagerholidays.com/api/v4/Holidays/${cc}/${year}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      HM.cache[key] = [];
      return [];
    }
    const a = await r.json();
    HM.cache[key] = a;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ saved: Date.now(), items: a }));
    } catch (_) {}
    return a;
  } catch (_) {
    HM.cache[key] = [];
    return [];
  }
}

function normalizeApi(a, region, code) {
  return a
    .filter(h => (!h.holidayTypes || h.holidayTypes.includes('Public')) && (region ? (h.nationalHoliday || !h.subdivisionCodes || h.subdivisionCodes.includes(region)) : h.nationalHoliday !== false))
    .map(h => ({ date: h.date, name: canonicalHolidayName(code, h.date, h.name) }));
}

function nextWorkingDay(afterDate, hmap, pattern = 'mon-fri') {
  let cur = addDays(afterDate, 1);
  for (let i = 0; i < 14; i++) {
    const k = iso(cur);
    if (!isWeekend(cur, pattern) && !hmap.has(k)) return cur;
    cur = addDays(cur, 1);
  }
  return cur;
}

function generateCandidates(hs, year, budget, minTrip, maxTrip, earliest = null, pattern = 'mon-fri', blackoutSet = null) {
  const hmap = new Map(hs.map(h => [h.date, h.name]));
  const cand = [];
  const selectedStart = makeDate(year, 0, 1);
  const selectedEnd = makeDate(year, 11, 31);
  const start = makeDate(year - 1, 11, 1);
  const lastStart = makeDate(year, 11, 31);
  const searchEnd = makeDate(year + 1, 0, 31);
  const maxWorkdaysInWeek = getPatternMeta(pattern).workdaysPerWeek;

  // Precompute 14.5-month daily timeline (start - 1 day .. searchEnd + 15 days) once (~443 items)
  const timeline = [];
  const preStart = addDays(start, -1);
  const postEnd = addDays(searchEnd, 15);
  const searchEndMs = searchEnd.getTime();
  let maxIdx = 0;
  for (let cur = new Date(preStart); cur <= postEnd; cur = addDays(cur, 1)) {
    const key = iso(cur);
    const isRest = isWeekend(cur, pattern);
    const hName = hmap.get(key) || '';
    let type = 'work';
    if (hName && !isRest) type = 'holiday';
    else if (isRest) type = 'weekend';
    timeline.push({
      date: cur,
      type,
      name: hName,
      onRestDay: Boolean(hName && isRest),
      yr: cur.getFullYear(),
      isFree: isRest || Boolean(hName),
      isBlackout: Boolean(blackoutSet && type === 'work' && blackoutSet.has(key)),
      nextReturnDate: null
    });
    if (cur.getTime() === searchEndMs) maxIdx = timeline.length - 1;
  }

  let nextWork = nextWorkingDay(timeline[timeline.length - 1].date, hmap, pattern);
  for (let i = timeline.length - 1; i >= 0; i--) {
    timeline[i].nextReturnDate = nextWork;
    if (timeline[i].type === 'work') nextWork = timeline[i].date;
  }

  // Index 1 in timeline corresponds to `start`; incremental O(N * L) window scan
  for (let sIdx = 1; sIdx <= maxIdx; sIdx++) {
    const dObj = timeline[sIdx].date;
    if (dObj > lastStart) break;
    if (earliest && dObj < earliest) continue;

    const prevFree = timeline[sIdx - 1].isFree;
    const startsOnFree = timeline[sIdx].type !== 'work';
    const crossesPrev = dObj < selectedStart;
    const maxLenHere = Math.min(maxTrip, maxIdx - sIdx + 1);

    let leave = 0, hol = 0, weekend = 0, restHol = 0, curLeaveRun = 0, maxLeaveRun = 0;
    let lPrev = 0, lCur = 0, lNext = 0;

    for (let len = 1; len <= maxLenHere; len++) {
      const eIdx = sIdx + len - 1;
      const item = timeline[eIdx];
      if (item.type === 'holiday') {
        hol++;
        curLeaveRun = 0;
      } else if (item.type === 'weekend') {
        weekend++;
        if (item.onRestDay) restHol++;
        curLeaveRun = 0;
      } else {
        if (item.isBlackout) break;
        leave++;
        if (leave > budget) break;
        curLeaveRun++;
        if (curLeaveRun > maxLeaveRun) maxLeaveRun = curLeaveRun;
        if (item.yr === year) lCur++;
        else if (item.yr < year) lPrev++;
        else lNext++;
      }

      if (len < minTrip || leave < 1 || hol < 1) continue;
      const eObj = item.date;
      if (eObj < selectedStart) continue;

      const nextFree = timeline[eIdx + 1].isFree;
      const endsOnFree = item.type !== 'work';
      const isTrueBridge = startsOnFree && endsOnFree && !prevFree && !nextFree && maxLeaveRun < maxWorkdaysInWeek;
      const crossesNext = eObj > selectedEnd;
      const eff = len / leave;
      const boundaryBonus = (crossesPrev || crossesNext) ? 2.5 : 0;
      const bridgeBonus = isTrueBridge ? 3.5 : (startsOnFree && endsOnFree ? 1.5 : 0);
      const endsOnRest = item.type === 'weekend';
      const score = eff * 12 + len * 0.28 + hol * 0.45 - (leave / budget) * 0.15 + boundaryBonus + bridgeBonus + (endsOnRest ? 0.04 : 0);
      const leaveByYear = {};
      if (lPrev > 0) leaveByYear[year - 1] = lPrev;
      if (lCur > 0) leaveByYear[year] = lCur;
      if (lNext > 0) leaveByYear[year + 1] = lNext;

      cand.push({
        start: dObj,
        end: eObj,
        returnDate: item.nextReturnDate,
        leave,
        total: len,
        hol,
        weekend,
        restHol,
        efficiency: eff,
        score,
        days: timeline.slice(sIdx, eIdx + 1),
        leaveByYear,
        crossesPrev,
        crossesNext,
        isTrueBridge
      });
    }
  }
  return cand;
}

function optimize(hs, year, budget, minTrip, maxTrip, earliest = null, pattern = 'mon-fri', blackoutSet = null, preCandidates = null) {
  const cand = preCandidates
    ? preCandidates.filter(c => c.total >= minTrip && c.total <= maxTrip)
    : generateCandidates(hs, year, budget, minTrip, maxTrip, earliest, pattern, blackoutSet);
  cand.sort((a, b) => b.score - a.score || b.total - a.total || a.leave - b.leave);
  const out = [];
  const overlaps = (a, b) => Math.max(a.start, b.start) <= Math.min(a.end, b.end);
  for (const c of cand) {
    if (!out.some(o => overlaps(c, o))) out.push(c);
    if (out.length >= 10) break;
  }
  function ensureBoundary(flag) {
    const best = cand.find(c => c[flag]);
    if (!best || out.some(o => o.start.getTime() === best.start.getTime() && o.end.getTime() === best.end.getTime()) || out.some(o => overlaps(best, o))) return;
    if (out.length >= 10) out.pop();
    out.push(best);
  }
  ensureBoundary('crossesPrev');
  ensureBoundary('crossesNext');
  out.sort((a, b) => b.score - a.score || b.total - a.total || a.leave - b.leave);
  return out.slice(0, 10);
}

function buildAnnualPlan(hs, year, budget, earliest = null, pattern = 'mon-fri', blackoutSet = null, preCandidates = null) {
  const baseCand = preCandidates
    ? preCandidates.filter(c => c.total >= 3 && c.total <= 16)
    : generateCandidates(hs, year, budget, 3, 16, earliest, pattern, blackoutSet);
  const allCand = baseCand
    .filter(c => c.isTrueBridge && (c.leaveByYear[year] || 0) >= 1 && !c.crossesPrev);

  allCand.sort((a, b) => a.end - b.end || a.start - b.start);

  const n = allCand.length;
  if (!n) {
    return {
      budget,
      usedLeave: 0,
      left: budget,
      totalOff: 0,
      totalHol: 0,
      totalWeekend: 0,
      picks: [],
      multiplier: 0,
      leaveByYear: { [year]: 0 },
      boundaryNote: '',
      unusedReason: tStr(
        'No public-holiday bridge windows were found for this period and workweek pattern.',
        'Aucun pont de jour férié disponible sur cette période avec ce rythme de travail.',
        'Für diesen Zeitraum und diese Arbeitswoche wurden keine Brückentag-Fenster gefunden.'
      )
    };
  }

  const prevIdx = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const minPrevEnd = addDays(allCand[i].start, -2);
    for (let j = i - 1; j >= 0; j--) {
      if (allCand[j].end <= minPrevEnd) {
        prevIdx[i] = j;
        break;
      }
    }
  }

  const dp = Array.from({ length: n + 1 }, () => new Float64Array(budget + 1).fill(0));
  const take = Array.from({ length: n + 1 }, () => new Uint8Array(budget + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    const c = allCand[i - 1];
    const p = prevIdx[i - 1] + 1;
    const endsOnRest = c.days[c.days.length - 1]?.type === 'weekend';
    const val = (c.total - c.leave) * 10 + c.hol * 2.5 + c.efficiency * 0.5 - c.leave * 0.05 + (endsOnRest ? 0.01 : 0);
    for (let b = 0; b <= budget; b++) {
      let bestVal = dp[i - 1][b];
      let took = 0;
      if (c.leave <= b) {
        const candVal = dp[p][b - c.leave] + val;
        if (candVal > bestVal + 1e-9) {
          bestVal = candVal;
          took = 1;
        }
      }
      dp[i][b] = bestVal;
      take[i][b] = took;
    }
  }

  const picks = [];
  let currI = n, currB = budget;
  while (currI > 0 && currB > 0) {
    if (take[currI][currB] === 1) {
      const c = allCand[currI - 1];
      picks.push(c);
      currB -= c.leave;
      currI = prevIdx[currI - 1] + 1;
    } else {
      currI--;
    }
  }
  picks.reverse();

  const usedLeave = picks.reduce((s, t) => s + t.leave, 0);
  const left = budget - usedLeave;
  const totalOff = picks.reduce((s, t) => s + t.total, 0);
  const totalHol = picks.reduce((s, t) => s + t.hol, 0);
  const totalWeekend = picks.reduce((s, t) => s + t.weekend, 0);

  const combinedLeaveByYear = {};
  for (const t of picks) {
    for (const [yr, cnt] of Object.entries(t.leaveByYear)) {
      combinedLeaveByYear[yr] = (combinedLeaveByYear[yr] || 0) + cnt;
    }
  }

  const otherYears = Object.keys(combinedLeaveByYear).filter(y => Number(y) !== Number(year) && combinedLeaveByYear[y] > 0);
  const boundaryNote = otherYears.length
    ? tStr(
      `Leave-year boundary: ${combinedLeaveByYear[year] || 0} booked leave day(s) fall in ${year} and ${otherYears.map(y => `${combinedLeaveByYear[y]} leave day(s) fall in ${y}`).join(', ')}. Confirm which employer leave year each date is deducted from.`,
      `Frontière d’exercice : ${combinedLeaveByYear[year] || 0} jour(s) posé(s) en ${year} et ${otherYears.map(y => `${combinedLeaveByYear[y]} jour(s) en ${y}`).join(', ')}. Vérifiez la période de référence de votre employeur.`,
      `Urlaubsjahresgrenze: ${combinedLeaveByYear[year] || 0} Urlaubstag(e) liegen in ${year} und ${otherYears.map(y => `${combinedLeaveByYear[y]} Tag(e) in ${y}`).join(', ')}. Prüfen Sie die Anrechnung beim Arbeitgeber.`
    )
    : tStr(
      `Leave-year boundary: all ${usedLeave} booked leave days fall within calendar year ${year} (check whether your employer leave year runs Jan–Dec, Apr–Mar or May–Apr).`,
      `Frontière d’exercice : les ${usedLeave} jours posés se situent tous sur l’année civile ${year} (vérifiez si votre exercice de congés court de janv. à déc., d’avr. à mars ou de mai à avr.).`,
      `Urlaubsjahresgrenze: Alle ${usedLeave} geplanten Urlaubstage liegen im Kalenderjahr ${year}.`
    );

  const overlaps = (a, b) => Math.max(a.start, b.start) <= Math.min(a.end, b.end);
  const nextUnpicked = allCand.find(c => !picks.some(p => overlaps(c, p)) && c.leave > left);
  let unusedReason = '';
  if (left === 0) {
    unusedReason = tStr(
      `All ${budget} leave days in your allowance are allocated across non-overlapping holiday bridges.`,
      `100 % du budget de ${budget} jours est utilisé sur des ponts sans chevauchement.`,
      `Alle ${budget} Urlaubstage Ihres Budgets sind optimal auf überschneidungsfreie Brückentage verteilt.`
    );
  } else if (earliest) {
    unusedReason = tStr(
      `Why ${left} leave day${left === 1 ? ' remains' : 's remain'} unused: past dates in ${year} are excluded and all remaining ${year} public-holiday bridges have been captured.`,
      `Pourquoi ${left} jour(s) restent libres : les dates passées de ${year} sont exclues et tous les ponts fériés restants de ${year} sont déjà couverts.`,
      `Warum ${left} Urlaubstag(e) übrig bleiben: Vergangene Daten in ${year} sind ausgeblendet und alle verbleibenden Brückentage in ${year} sind bereits abgedeckt.`
    );
  } else if (nextUnpicked) {
    unusedReason = tStr(
      `Why ${left} leave day${left === 1 ? ' remains' : 's remain'} unused: the next non-overlapping holiday bridge requires ${nextUnpicked.leave} leave days (${fmt(nextUnpicked.start)} – ${fmt(nextUnpicked.end)}). Keep ${left === 1 ? 'this day' : `these ${left} days`} for standalone personal days or a long weekend.`,
      `Pourquoi ${left} jour(s) restent libres : le prochain pont férié sans chevauchement nécessite ${nextUnpicked.leave} jours de congé (${fmt(nextUnpicked.start)} – ${fmt(nextUnpicked.end)}). Gardez ces ${left} jour(s) pour des journées isolées ou un week-end prolongé.`,
      `Warum ${left} Urlaubstag(e) übrig bleiben: Das nächste freie Brückentag-Fenster erfordert ${nextUnpicked.leave} Urlaubstage (${fmt(nextUnpicked.start)} – ${fmt(nextUnpicked.end)}). Nutzen Sie die ${left} Tag(e) flexibel für freie Einzelurlaubstage.`
    );
  } else {
    unusedReason = tStr(
      `Why ${left} leave day${left === 1 ? ' remains' : 's remain'} unused: every weekday public-holiday cluster in this ${year} calendar has already been bridged across its adjacent weekends (any remaining holidays fall on rest days). Use ${left === 1 ? 'this day' : `these ${left} days`} for standalone summer vacation or personal time.`,
      `Pourquoi ${left} jour(s) restent libres : tous les groupes de jours fériés ouvrés de ${year} sont déjà pontés avec les week-ends adjacents (les autres jours fériés tombent le week-end). Utilisez ces ${left} jour(s) pour une semaine de vacances d’été ou des congés libres.`,
      `Warum ${left} Urlaubstag(e) übrig bleiben: Alle Werktags-Feiertage im Kalender ${year} wurden bereits optimal mit angrenzenden Wochenenden verbunden. Nutzen Sie die restlichen ${left} Tag(e) frei für Ihren Sommerurlaub.`
    );
  }

  return {
    budget,
    usedLeave,
    left,
    totalOff,
    totalHol,
    totalWeekend,
    picks,
    multiplier: usedLeave > 0 ? totalOff / usedLeave : 0,
    leaveByYear: combinedLeaveByYear,
    boundaryNote,
    unusedReason
  };
}

function toIcsDate(d) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
function escIcsText(s) {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function generateIcsContent(tripList, titlePrefix) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HolidayMaximizer.com//Annual Leave Planner V14//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escIcsText(titlePrefix)}`
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  tripList.forEach((t, idx) => {
    const dtStart = toIcsDate(t.start);
    const dtEnd = toIcsDate(addDays(t.end, 1));
    const leaveDays = t.days.filter(x => x.type === 'work').map(x => fmt(x.date, true)).join('; ');
    const hols = [...new Set(t.days.filter(x => x.type === 'holiday').map(x => x.name))].join(', ');
    const retDay = t.returnDate ? fmt(t.returnDate, true) : '';
    const summary = `${titlePrefix}: ${t.total} days off (${t.leave} leave day${t.leave === 1 ? '' : 's'})`;
    const desc = `Book annual leave on: ${leaveDays}.\nPublic holidays included: ${hols || 'None'}.\nReturn to work: ${retDay}.\nEfficiency multiplier: ${t.efficiency.toFixed(2)}x.\nPlanned via https://holidaymaximizer.com/`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:hm-${dtStart}-${dtEnd}-${idx}@holidaymaximizer.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      'TRANSP:OPAQUE',
      `SUMMARY:${escIcsText(summary)}`,
      `DESCRIPTION:${escIcsText(desc)}`,
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function downloadIcs(icsText, filename) {
  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 200);
}

function formatHrRequestSummary(plan, cn, year, pattern) {
  const patMeta = getPatternMeta(pattern, HM.lang);
  const header = tStr(
    `Annual Leave Request Summary — ${cn} (${year}) · ${patMeta.workLabel}\nTotal: ${plan.usedLeave} of ${plan.budget} leave days requested (${plan.left} remaining) → ${plan.totalOff} total days off across ${plan.picks.length} break(s) (${fmtEfficiency(plan.multiplier)}×)`,
    `Demande de congés annuels — ${cn} (${year}) · ${patMeta.workLabel}\nTotal : ${plan.usedLeave} jour(s) posé(s) sur ${plan.budget} (${plan.left} jour(s) restant(s)) → ${plan.totalOff} jours de repos sur ${plan.picks.length} période(s) (${fmtEfficiency(plan.multiplier)}×)`,
    `Urlaubsantrag-Übersicht — ${cn} (${year}) · ${patMeta.workLabel}\nGesamt: ${plan.usedLeave} von ${plan.budget} Urlaubstagen geplant (${plan.left} übrig) → ${plan.totalOff} freie Tage über ${plan.picks.length} Zeitraum/Zeiträume (${fmtEfficiency(plan.multiplier)}×)`
  );
  const rows = plan.picks.map((t, i) => {
    const L = t.days.filter(x => x.type === 'work').map(x => fmt(x.date, true)).join(', ');
    const H = [...new Set(t.days.filter(x => x.type === 'holiday').map(x => x.name))].join(' + ');
    const ret = t.returnDate ? fmt(t.returnDate, true) : '';
    return tStr(
      `${i + 1}. ${fmt(t.start, true)} – ${fmt(t.end, true)} (${t.total} days off, ${t.leave} leave day${t.leave === 1 ? '' : 's'})\n   • Workdays to book off: ${L}\n   • Public holidays in window: ${H}\n   • Return to work: ${ret}`,
      `${i + 1}. Du ${fmt(t.start, true)} au ${fmt(t.end, true)} (${t.total} jours de repos, ${t.leave} jour(s) de congé)\n   • Jours ouvrés à poser : ${L}\n   • Jour(s) férié(s) inclus : ${H}\n   • Reprise du travail : ${ret}`,
      `${i + 1}. ${fmt(t.start, true)} – ${fmt(t.end, true)} (${t.total} Tage frei, ${t.leave} Urlaubstag${t.leave === 1 ? '' : 'e'})\n   • Einzureichende Urlaubstage: ${L}\n   • Enthaltene Feiertage: ${H}\n   • Erster Arbeitstag danach: ${ret}`
    );
  });
  return `${header}\n\n${rows.join('\n\n')}\n\n${plan.boundaryNote}\n${plan.unusedReason}`;
}

function formatTeamCheatSheet(plan, cn, year, shareUrl) {
  const bullets = plan.picks.map(t => {
    const L = t.days.filter(x => x.type === 'work').map(x => fmt(x.date)).join(', ');
    return `• ${fmt(t.start, true)} → ${fmt(t.end, true)} (${t.total}d off · book ${t.leave}d: ${L})`;
  }).join('\n');
  return tStr(
    `🗓️ How to turn ${plan.usedLeave} leave days into ${plan.totalOff} days off in ${cn} in ${year} (${fmtEfficiency(plan.multiplier)}× multiplier):\n${bullets}\nInteractive calendar + .ics export: ${shareUrl}`,
    `🗓️ Comment transformer ${plan.usedLeave} jours de congé en ${plan.totalOff} jours de repos (${cn} ${year} · ${fmtEfficiency(plan.multiplier)}×) :\n${bullets}\nCalendrier interactif + export .ics : ${shareUrl}`,
    `🗓️ Brückentage ${year} (${cn}): Aus ${plan.usedLeave} Urlaubstagen ${plan.totalOff} freie Tage machen (${fmtEfficiency(plan.multiplier)}× Faktor):\n${bullets}\nInteraktiver Kalender + .ics-Export: ${shareUrl}`,
    `🗓️ Puentes ${year} (${cn}): Cómo convertir ${plan.usedLeave} días de vacaciones en ${plan.totalOff} días libres (${fmtEfficiency(plan.multiplier)}×):\n${bullets}\nCalendario interactivo + exportar .ics: ${shareUrl}`
  );
}

function downloadCheatSheetPng(plan, cn, year) {
  if (!plan || !plan.picks.length || typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, '#133326');
  grad.addColorStop(0.55, '#173c2e');
  grad.addColorStop(1, '#1e4f3c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle decorative card frame
  ctx.fillStyle = '#f8fbf9';
  ctx.beginPath();
  ctx.roundRect(44, 40, 1112, 550, 26);
  ctx.fill();

  // Top emerald header band inside card
  ctx.fillStyle = '#173c2e';
  ctx.beginPath();
  ctx.roundRect(44, 40, 1112, 138, [26, 26, 0, 0]);
  ctx.fill();

  // Brand mark
  ctx.fillStyle = '#f1783e';
  ctx.beginPath();
  ctx.arc(96, 109, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('✓', 86, 118);

  // Header text
  ctx.fillStyle = '#a7d7bf';
  ctx.font = 'bold 17px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(`${cn.toUpperCase()} · ${year} ANNUAL LEAVE CHEAT-SHEET`, 136, 94);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(`Turn ${plan.usedLeave} Leave Days into ${plan.totalOff} Days Off (${fmtEfficiency(plan.multiplier)}×)`, 136, 138);

  // Multiplier badge on right
  ctx.fillStyle = '#f1783e';
  ctx.beginPath();
  ctx.roundRect(968, 72, 152, 74, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${fmtEfficiency(plan.multiplier)}×`, 1044, 112);
  ctx.font = '600 13px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('EFFICIENCY', 1044, 133);
  ctx.textAlign = 'left';

  // Rows of breaks (up to 5)
  const rows = plan.picks.slice(0, 5);
  let yPos = 212;
  rows.forEach((t, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#eef6f1' : '#ffffff';
    ctx.strokeStyle = '#d3e2d8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(76, yPos - 26, 1048, 60, 12);
    ctx.fill();
    ctx.stroke();

    // Amber pill for leave count
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(92, yPos - 14, 112, 36, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 15px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(`Book ${t.leave}d`, 112, yPos + 9);

    // Emerald pill for total off
    ctx.fillStyle = '#dcfce7';
    ctx.beginPath();
    ctx.roundRect(214, yPos - 14, 116, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#166534';
    ctx.font = 'bold 15px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(`→ ${t.total}d off`, 230, yPos + 9);

    // Dates & exact days to book
    ctx.fillStyle = '#173c2e';
    ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, sans-serif';
    const rangeTxt = `${fmt(t.start, true)} – ${fmt(t.end, true)}`;
    ctx.fillText(rangeTxt, 346, yPos + 9);

    const bookDates = t.days.filter(x => x.type === 'work').map(x => fmt(x.date)).join(', ');
    const trimmedBook = bookDates.length > 48 ? bookDates.slice(0, 45) + '…' : bookDates;
    ctx.fillStyle = '#4a5d52';
    ctx.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(`Request: ${trimmedBook}`, 700, yPos + 9);

    yPos += 68;
  });

  // Footer watermark & legend
  ctx.fillStyle = '#52665b';
  ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(`${plan.left} allowance day(s) still free for personal/summer use · ${plan.totalHol} weekday public holidays bridged`, 76, 560);

  ctx.fillStyle = '#173c2e';
  ctx.font = 'bold 17px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('holidaymaximizer.com', 1124, 560);
  ctx.textAlign = 'left';

  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `holidaymaximizer-${cn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${year}-cheatsheet.png`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 250);
  }, 'image/png');
}

function getSmartPresets(code, year, baseHolidayList) {
  const cc = baseCode(code);
  const baseDates = new Set(baseHolidayList.map(h => h.date));
  const presets = [];

  const dec24 = `${year}-12-24`;
  if (!baseDates.has(dec24)) {
    presets.push({
      iso: dec24,
      label: tStr('🎄 Dec 24 Free (Christmas Eve)', '🎄 24 déc. offert (Veille de Noël)', '🎄 24. Dez. frei (Heiligabend)')
    });
  }
  const dec31 = `${year}-12-31`;
  if (!baseDates.has(dec31)) {
    presets.push({
      iso: dec31,
      label: tStr("🥂 Dec 31 Free (New Year's Eve)", '🥂 31 déc. offert (Saint-Sylvestre)', '🥂 31. Dez. frei (Silvester)')
    });
  }

  // Country-specific employer closures
  if (cc === 'DK') {
    const jun5 = `${year}-06-05`;
    if (!baseDates.has(jun5)) {
      presets.push({
        iso: jun5,
        label: tStr('🇩🇰 5 Jun Free (Grundlovsdag)', '🇩🇰 5 juin offert (Grundlovsdag)', '🇩🇰 5. Juni frei (Grundlovsdag)')
      });
    }
  }
  if (cc === 'US') {
    // Friday after Thanksgiving (4th Thursday of November + 1 day)
    const nov1 = makeDate(year, 10, 1);
    const thuOffset = (4 - nov1.getDay() + 7) % 7;
    const blackFri = iso(makeDate(year, 10, 1 + thuOffset + 21 + 1));
    if (!baseDates.has(blackFri)) {
      presets.push({
        iso: blackFri,
        label: tStr('🦃 Black Friday Free (Day after Thanksgiving)', '🦃 Black Friday offert', '🦃 Black Friday frei')
      });
    }
  }

  // Bridge Friday after Ascension Thursday (if a Thursday holiday in May exists and Friday is working)
  const mayThuHol = baseHolidayList.find(h => {
    if (!h.date.startsWith(`${year}-05-`)) return false;
    return parseIso(h.date).getDay() === 4;
  });
  if (mayThuHol) {
    const friAfter = iso(addDays(parseIso(mayThuHol.date), 1));
    if (!baseDates.has(friAfter)) {
      presets.push({
        iso: friAfter,
        label: tStr('🌉 Bridge Friday after Ascension Free', '🌉 Vendredi du pont de l’Ascension offert', '🌉 Brückentag nach Christi Himmelfahrt frei')
      });
    }
  }

  return presets;
}

function renderMiniCalendarGrid(year, baseHolidayList, plan, pattern, code) {
  const hmap = new Map(baseHolidayList.map(h => [h.date, h.name]));
  const bookedSet = new Set();
  const inPlanSet = new Set();
  if (plan && plan.picks) {
    for (const p of plan.picks) {
      for (const d of p.days) {
        const k = iso(d.date);
        inPlanSet.add(k);
        if (d.type === 'work') bookedSet.add(k);
      }
    }
  }

  const weekdayHeaders = HM.lang === 'fr'
    ? ['L', 'M', 'M', 'J', 'V', 'S', 'D']
    : HM.lang === 'de'
      ? ['M', 'D', 'M', 'D', 'F', 'S', 'S']
      : HM.lang === 'es'
        ? ['L', 'M', 'X', 'J', 'V', 'S', 'D']
        : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  const presets = getSmartPresets(code, year, baseHolidayList);
  const customCount = HM.extraFreeDays.size + HM.blackoutDays.size;

  if (!HM._yearCalCache) HM._yearCalCache = {};
  if (!HM._yearCalCache[year]) {
    const months = [];
    for (let m = 0; m < 12; m++) {
      const first = makeDate(year, m, 1);
      const startOffset = (first.getDay() + 6) % 7;
      const daysInMonth = makeDate(year, m + 1, 0).getDate();
      const days = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const cur = makeDate(year, m, d);
        days.push({ d, cur, k: iso(cur) });
      }
      months.push({ first, startOffset, days });
    }
    HM._yearCalCache[year] = months;
  }

  const monthsHtml = [];
  for (let m = 0; m < 12; m++) {
    const mInfo = HM._yearCalCache[year][m];
    const monthName = fmtMonthShort(mInfo.first);
    const cells = [];
    for (let s = 0; s < mInfo.startOffset; s++) {
      cells.push('<span class="mc-empty"></span>');
    }
    for (let i = 0; i < mInfo.days.length; i++) {
      const { d, cur, k } = mInfo.days[i];
      const isExtraFree = HM.extraFreeDays.has(k);
      const isBlackout = HM.blackoutDays.has(k);
      const isHol = hmap.has(k);
      const isBooked = bookedSet.has(k);
      const isRest = isWeekend(cur, pattern);
      const inPlan = inPlanSet.has(k);

      let cls = 'mc-day';
      let tip = fmt(cur, true);
      if (isBlackout) {
        cls += ' mc-blackout';
        tip += ' · ' + tStr('Blackout day (no leave)', 'Jour bloqué (congé impossible)', 'Urlaubssperre');
      } else if (isExtraFree) {
        cls += ' mc-hol mc-custom-free';
        tip += ' · ' + tStr('Extra company free day', 'Jour offert entreprise', 'Freier Firmen-/Brückentag');
      } else if (isHol && !isRest) {
        cls += ' mc-hol';
        tip += ` · ${hmap.get(k)}`;
      } else if (isBooked) {
        cls += ' mc-leave';
        tip += ' · ' + tStr('Booked annual leave day', 'Jour de congé posé', 'Geplanter Urlaubstag');
      } else if (isRest && inPlan) {
        cls += ' mc-rest-trip';
        tip += ' · ' + tStr('Rest day inside break', 'Repos inclus dans le pont', 'Ruhetag im Urlaubsfenster');
      } else if (isRest) {
        cls += ' mc-rest';
        if (isHol) tip += ` · ${hmap.get(k)}`;
      }

      cells.push(`<button type="button" class="${cls}" data-mc-iso="${k}" title="${tip.replace(/"/g, '&quot;')}" aria-label="${tip.replace(/"/g, '&quot;')}">${d}</button>`);
    }
    monthsHtml.push(`<div class="mc-month"><div class="mc-month-title">${monthName} ${year}</div><div class="mc-weekdays">${weekdayHeaders.map(w => `<span>${w}</span>`).join('')}</div><div class="mc-days">${cells.join('')}</div></div>`);
  }

  return `<div class="mini-cal-wrap" id="miniCalendarBox">
    <div class="mini-cal-head">
      <div>
        <h5>🗓️ ${tStr(`${year} Visual Leave & Holiday Map`, `Carte visuelle des congés et ponts ${year}`, `Visueller Brückentage- & Urlaubskalender ${year}`)}</h5>
        <p>${tStr(
          'Click any date to cycle: Normal → Extra Free Company Day (★) → Blackout Day (✕), or toggle common employer closures below.',
          'Cliquez sur une date pour basculer : Normal → Jour offert employeur/RTT (★) → Jour bloqué (✕).',
          'Klicken Sie auf ein Datum: Normal → Freier Firmentag (★) → Urlaubssperre (✕) – Neuberechnung sofort.'
        )}</p>
      </div>
      ${customCount > 0 ? `<button type="button" class="chip-btn" data-action="reset-custom-days">↺ ${tStr(`Reset custom days (${customCount})`, `Réinitialiser (${customCount})`, `Zurücksetzen (${customCount})`)}</button>` : ''}
    </div>
    ${presets.length ? `<div class="preset-toggles" role="group" aria-label="${tStr('Common employer closure toggles', 'Jours offerts fréquents', 'Häufige freie Firmentage')}">
      ${presets.map(p => {
        const active = HM.extraFreeDays.has(p.iso);
        return `<button type="button" class="preset-chip ${active ? 'active' : ''}" data-action="toggle-preset-free" data-iso="${p.iso}" aria-pressed="${active}">${p.label}</button>`;
      }).join('')}
    </div>` : ''}
    <div class="mc-legend">
      <span><i class="mc-dot mc-leave"></i> ${tStr('Booked Leave (Amber)', 'Congé posé (Ambre)', 'Urlaubstag (Gold)')}</span>
      <span><i class="mc-dot mc-hol"></i> ${tStr('Public / Company Holiday (Emerald)', 'Jour férié / offert (Vert)', 'Feiertag / Firmentag (Grün)')}</span>
      <span><i class="mc-dot mc-rest-trip"></i> ${tStr('Bridged Rest Days (Slate)', 'Week-ends pontés (Bleu-gris)', 'Verbundene Wochenenden (Blau)')}</span>
      <span><i class="mc-dot mc-blackout"></i> ${tStr('Blackout Day', 'Jour bloqué', 'Urlaubssperre')}</span>
    </div>
    <div class="mc-grid">${monthsHtml.join('')}</div>
  </div>`;
}

function renderSeasonalUrgencyBanner(trips, plan, cn, year) {
  const nowYear = new Date().getFullYear();
  const firstBridge = (plan && plan.picks && plan.picks[0]) || (trips && trips[0]);
  const showDec2026Switch = nowYear === 2026 && Number(year) === 2027;
  const show2027Switch = nowYear === 2026 && Number(year) === 2026;

  if (!firstBridge && !showDec2026Switch && !show2027Switch) return '';

  const bridgeLead = firstBridge
    ? tStr(
      `<strong>First High-Multiplier ${year} Bridge in ${cn}:</strong> <span>${fmt(firstBridge.start, true)} → ${fmt(firstBridge.end, true)}</span> — book just <strong>${firstBridge.leave} workday${firstBridge.leave === 1 ? '' : 's'}</strong> for <strong>${firstBridge.total} consecutive days off (${fmtEfficiency(firstBridge.efficiency)}×)</strong>.`,
      `<strong>Premier pont ${year} à fort levier (${cn}) :</strong> <span>du ${fmt(firstBridge.start, true)} au ${fmt(firstBridge.end, true)}</span> — posez seulement <strong>${firstBridge.leave} jour${firstBridge.leave === 1 ? '' : 's'}</strong> pour <strong>${firstBridge.total} jours de repos (${fmtEfficiency(firstBridge.efficiency)}×)</strong>.`,
      `<strong>Erster Top-Brückentag ${year} (${cn}):</strong> <span>${fmt(firstBridge.start, true)} → ${fmt(firstBridge.end, true)}</span> — nur <strong>${firstBridge.leave} Urlaubstag${firstBridge.leave === 1 ? '' : 'e'}</strong> für <strong>${firstBridge.total} freie Tage am Stück (${fmtEfficiency(firstBridge.efficiency)}×)</strong>.`
    )
    : '';

  const switchBtn = showDec2026Switch
    ? `<button type="button" class="chip-btn" data-action="switch-year" data-year="2026">🎄 ${tStr('Remaining Dec 2026 bridges →', 'Ponts de Noël déc. 2026 →', 'Resturlaub Dez. 2026 prüfen →')}</button>`
    : show2027Switch
      ? `<button type="button" class="chip-btn primary" data-action="switch-year" data-year="2027">🚀 ${tStr('Switch to Peak 2027 Planner →', 'Passer aux Ponts 2027 →', 'Zu den Brückentagen 2027 →')}</button>`
      : '';

  return `<div class="seasonal-urgency-banner" id="seasonalBanner">
    <div class="seasonal-banner-text">⚡ ${bridgeLead}</div>
    ${switchBtn ? `<div class="seasonal-banner-cta">${switchBtn}</div>` : ''}
  </div>`;
}

function renderAnnualPlanCard(plan, cn, year, pattern = 'mon-fri', baseHolidayList = [], code = 'DK') {
  if (!plan || plan.picks.length < 1) {
    if (HM.extraFreeDays.size || HM.blackoutDays.size) {
      return renderMiniCalendarGrid(year, baseHolidayList, plan, pattern, code);
    }
    return '';
  }
  const patMeta = getPatternMeta(pattern, HM.lang);
  const hrText = formatHrRequestSummary(plan, cn, year, pattern);
  const firstBreak = plan.picks[0];
  const refUrl = REFERRAL_CONFIG.buildUrl(cn, iso(firstBreak.start), iso(firstBreak.end), code);
  const hotelUrl = typeof REFERRAL_CONFIG.buildHotelUrl === 'function' ? REFERRAL_CONFIG.buildHotelUrl() : refUrl;
  const miniCalHtml = baseHolidayList.length ? renderMiniCalendarGrid(year, baseHolidayList, plan, pattern, code) : '';

  return `<aside class="annual-plan-card" id="annualPlanSection" aria-label="${tStr('Combined non-overlapping annual leave schedule', 'Plan annuel combiné sans chevauchement', 'Kombinierter Jahresurlaubsplan ohne Überschneidung', 'Plan anual combinado sin solapamientos')}">
    <div class="annual-plan-top">
      <div>
        <span class="eyebrow">✦ ${tStr('Mode 1 · Combined full-year schedule (non-overlapping)', 'Mode 1 · Plan annuel combiné (sans chevauchement)', 'Modus 1 · Kombinierter Jahresplan (überschneidungsfrei)', 'Modo 1 · Plan anual combinado (sin solapamientos)')}</span>
        <h4>${plan.totalOff} ${tStr('total days off using', 'jours de repos au total avec', 'freie Tage insgesamt mit', 'días libres en total usando')} ${plan.usedLeave} ${tStr('of', 'jours posés sur', 'von', 'de')} ${plan.budget} (${plan.picks.length} ${tStr(`break${plan.picks.length === 1 ? '' : 's'}`, 'période(s)', 'Urlaubsfenster', 'puente(s)')})</h4>
        <p class="annual-plan-sub"><strong>${plan.left} ${tStr(`leave day${plan.left === 1 ? '' : 's'} unused`, 'jour(s) de congé non utilisé(s)', 'Urlaubstag(e) frei verfügbar', 'día(s) de vacaciones restantes')}</strong> · ${plan.totalHol} ${tStr('workday-saving public holidays', 'jours fériés ouvrés économisés', 'genutzte Werktags-Feiertage', 'festivos entre semana aprovechados')} · ${plan.totalWeekend} ${patMeta.restShort}</p>
      </div>
      <div class="score">
        <strong>${fmtEfficiency(plan.multiplier)}×</strong>
        <span>${tStr('combined multiplier', 'multiplicateur annuel', 'Jahres-Faktor', 'multiplicador anual')}</span>
      </div>
    </div>
    <div class="trip-actions trip-actions-top" style="margin:12px 0 6px;padding-top:10px">
      <button type="button" class="chip-btn primary" data-action="export-plan-ics">📅 ${tStr('Export 2027 calendar (.ics)', 'Exporter le calendrier (.ics)', 'Kalender exportieren (.ics)', 'Exportar calendario (.ics)')}</button>
      <button type="button" class="chip-btn whatsapp-btn" data-action="share-whatsapp">🟢 ${tStr('Share to WhatsApp', 'Partager sur WhatsApp', 'Per WhatsApp teilen', 'Compartir por WhatsApp')}</button>
      <button type="button" class="chip-btn" data-action="copy-team-sheet">💬 ${tStr('Copy Slack / Teams cheat-sheet', 'Copier mémo Slack / Teams', 'Team-Spickzettel kopieren', 'Copiar resumen para equipo')}</button>
      <button type="button" class="chip-btn" data-action="download-png-card">🖼️ ${tStr(`Download ${year} PNG card`, `Image ${year} (PNG)`, `${year} PNG-Karte`, `Descargar imagen ${year} (PNG)`)}</button>
      <button type="button" class="chip-btn" data-action="share-linkedin">💼 LinkedIn</button>
      <a class="chip-btn referral-link" href="${refUrl}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click">✈️ ${tStr('Flights for Break #1 (affiliate)', 'Vols 1er pont (affilié)', 'Flüge Brücke #1 (Affiliate)', 'Vuelos Puente #1 (afiliado)')}</a>
      <a class="chip-btn referral-link" href="${hotelUrl}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click">🏨 ${tStr('Hotels & stays (affiliate)', 'Hôtels & séjours (affilié)', 'Hotels & Kurztrips (Affiliate)', 'Hoteles y estancias (afiliado)')}</a>
    </div>
    <ul class="annual-plan-list">
      ${plan.picks.map(t => {
        const L = t.days.filter(x => x.type === 'work');
        const hn = [...new Set(t.days.filter(x => x.type === 'holiday').map(x => x.name))].join(' + ');
        const ret = t.returnDate ? fmt(t.returnDate, true) : '';
        return `<li><strong>${fmt(t.start, true)} → ${fmt(t.end, true)}</strong> (${t.total} ${tStr('days off', 'jours de repos', 'Tage frei', 'días libres')}, ${t.leave} ${tStr(`leave day${t.leave === 1 ? '' : 's'}`, 'congé(s)', 'Urlaubstag(e)', 'día(s) pedidos')} · ${hn})<br/><span><strong>${tStr('Book:', 'Jours à poser :', 'Einreichen:', 'Pedir:')}</strong> ${L.map(x => fmt(x.date, true)).join('; ')}${ret ? ` · <strong>${tStr('Return:', 'Reprise :', 'Rückkehr:', 'Vuelta:')}</strong> ${ret}` : ''}</span></li>`;
      }).join('')}
    </ul>
    ${miniCalHtml}
    <div class="plan-meta-notes">
      <p class="plan-note-item"><strong>${tStr('Unused allowance:', 'Solde restant :', 'Resturlaub:', 'Días restantes:')}</strong> ${plan.unusedReason}</p>
      <p class="plan-note-item">${plan.boundaryNote}</p>
    </div>
    <div class="trip-actions">
      <button type="button" class="chip-btn primary" data-action="export-plan-ics">📅 ${tStr('Export full-year calendar (.ics)', 'Exporter le calendrier annuel (.ics)', 'Jahreskalender exportieren (.ics)', 'Exportar calendario anual (.ics)')}</button>
      <button type="button" class="chip-btn" data-action="copy-plan">📋 ${tStr('Copy employer leave request', 'Copier la demande RH', 'Urlaubsantrag kopieren', 'Copiar solicitud para RRHH')}</button>
      <button type="button" class="chip-btn whatsapp-btn" data-action="share-whatsapp">🟢 ${tStr('WhatsApp coworkers', 'WhatsApp collègues', 'WhatsApp Kollegen', 'Enviar por WhatsApp')}</button>
      <button type="button" class="chip-btn" data-action="copy-share-url">🔗 ${tStr('Copy shareable plan link', 'Copier le lien du plan', 'Plan-Link kopieren', 'Copiar enlace del plan')}</button>
      <a class="chip-btn referral-link" href="${refUrl}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click">✈️ ${tStr('Check flights for these dates (disclosed travel link)', 'Comparer les vols pour ces dates (lien voyage déclaré)', 'Flüge für diesen Zeitraum prüfen (Reiselink)', 'Ver vuelos para estas fechas (enlace de viaje)')}</a>
    </div>
    <details class="hr-summary-box">
      <summary>${tStr('Preview / copy formatted employer leave-request text', 'Afficher / copier le texte complet pour votre employeur ou RH', 'Formatierte Urlaubsantrag-Vorschau anzeigen', 'Ver / copiar solicitud de vacaciones formateada para tu empresa')}</summary>
      <pre class="hr-summary-pre">${hrText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
    </details>
  </aside>`;
}

function render(t, idx, pattern = 'mon-fri', cn = '', code = '') {
  const L = t.days.filter(x => x.type === 'work');
  const hn = [...new Set(t.days.filter(x => x.type === 'holiday').map(x => x.name))];
  const restHn = [...new Set(t.days.filter(x => x.onRestDay).map(x => x.name))];
  const crossYear = t.start.getFullYear() !== t.end.getFullYear();
  const patMeta = getPatternMeta(pattern, HM.lang);
  const yearSplit = Object.entries(t.leaveByYear || {}).map(([y, c]) => `${c} ${tStr('in', 'en', 'in')} ${y}`).join(' + ');
  const boundary = (t.crossesPrev || t.crossesNext || Object.keys(t.leaveByYear || {}).length > 1)
    ? `${tStr('Leave-year split:', 'Frontière d’exercice :', 'Urlaubsjahr-Aufteilung:')} ${yearSplit}`
    : '';
  const holidayLabel = hn.length <= 3 ? hn.join(' + ') : hn.slice(0, 2).join(' + ') + ` + ${hn.length - 2} ${tStr('more', 'autre(s)', 'weitere')}`;
  const refUrl = REFERRAL_CONFIG.buildUrl(cn || 'Destination', iso(t.start), iso(t.end), code);
  const hotelUrl = typeof REFERRAL_CONFIG.buildHotelUrl === 'function' ? REFERRAL_CONFIG.buildHotelUrl() : refUrl;
  return `<article class="trip-card" data-trip-idx="${idx}">
    <div class="trip-top">
      <div>
        <div class="trip-title">${t.total} ${tStr('days off using', 'jours de repos avec', 'freie Tage mit')} ${t.leave} ${tStr('leave day' + (t.leave === 1 ? '' : 's'), 'jour(s) de congé', 'Urlaubstag' + (t.leave === 1 ? '' : 'en'))}</div>
        <div class="trip-sub">${fmt(t.start, true)} → ${fmt(t.end, true)}${holidayLabel ? ' · ' + holidayLabel : ''}</div>
      </div>
      <div class="score">
        <strong>${fmtEfficiency(t.efficiency)}×</strong>
        <span>${tStr('days-off multiplier', 'multiplicateur', 'Effizienz-Faktor')}</span>
      </div>
    </div>
    <div class="trip-metrics">
      <span class="pill orange">${tStr('Book', 'Poser', 'Urlaub')} ${L.length}</span>
      <span class="pill green">${t.hol} ${tStr(`workday public holiday${t.hol === 1 ? '' : 's'}`, 'jour(s) férié(s) ouvré(s)', `Werktags-Feiertag${t.hol === 1 ? '' : 'e'}`)}</span>
      <span class="pill">${t.weekend} ${patMeta.restShort}</span>
      ${boundary ? `<span class="pill">${boundary}</span>` : ''}
    </div>
    <p class="book-dates"><strong>${tStr('Book these workdays:', 'Jours ouvrés à poser :', 'Diese Arbeitstage einreichen:')}</strong> ${L.map(x => fmt(x.date, true)).join('; ')}${t.returnDate ? ` · <strong>${tStr('Return to work:', 'Reprise :', 'Erster Arbeitstag:')}</strong> ${fmt(t.returnDate, true)}` : ''}</p>
    ${restHn.length ? `<p class="rest-holiday-note"><small>${tStr(
      `Note: ${restHn.join(', ')} falls on a scheduled rest day (${patMeta.restShort}) and is not counted as a saved workday unless a replacement day applies.`,
      `Note : ${restHn.join(', ')} tombe sur un jour de repos habituel (${patMeta.restShort}) et n’est pas compté comme jour ouvré économisé.`,
      `Hinweis: ${restHn.join(', ')} fällt auf einen regulären Ruhetag (${patMeta.restShort}) und zählt nicht als eingesparter Arbeitstag.`
    )}</small></p>` : ''}
    <div class="trip-days">${t.days.map(x => `<div class="date-chip ${x.type === 'work' ? 'leave' : x.type}" title="${(x.name || '').replace(/"/g, '&quot;')}"><small>${fmt(x.date).split(' ')[0]}</small><b>${x.date.getDate()}</b><small>${fmtMonthShort(x.date)}</small>${crossYear ? `<small class="chip-year">${x.date.getFullYear()}</small>` : ''}</div>`).join('')}</div>
    <div class="trip-actions">
      <button type="button" class="chip-btn" data-action="export-ics" data-idx="${idx}">📅 ${tStr('Add to calendar (.ics)', 'Ajouter au calendrier (.ics)', 'Zum Kalender (.ics)')}</button>
      <button type="button" class="chip-btn" data-action="copy-trip" data-idx="${idx}">📋 ${tStr('Copy dates for HR', 'Copier pour les RH', 'Daten für HR kopieren', 'Copiar para RRHH')}</button>
      <a class="chip-btn referral-link" href="${refUrl}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click">✈️ ${tStr('Flights for these dates (affiliate)', 'Vols pour ces dates (affilié)', 'Flüge prüfen (Affiliate)', 'Vuelos para estas fechas (afiliado)')}</a>
      <a class="chip-btn referral-link" href="${hotelUrl}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click">🏨 ${tStr('Hotels (affiliate)', 'Hôtels (affilié)', 'Hotels (Affiliate)', 'Hoteles (afiliado)')}</a>
    </div>
  </article>`;
}

async function updateRegions() {
  const c = $('#locale'), r = $('#region');
  if (!c || !r) return;
  const cc = baseCode(c.value);
  const names = HM.subs[cc] || [];
  const year = +($('#year')?.value || new Date().getFullYear());
  const local = Object.values(HM.data.locales).filter(x => x.code.startsWith(cc + '-')).map(x => ({ code: x.code, name: x.label.replace(/^.*?—\s*/, ''), local: true }));
  const opts = [...local];
  const api = await apiHolidays(cc, year);
  const used = new Set(api.flatMap(h => h.subdivisionCodes || []));
  for (const x of names) {
    if (used.has(x.code) && !opts.some(o => o.code === x.code)) opts.push(x);
  }
  opts.sort((a, b) => a.name.localeCompare(b.name));
  const prev = new URLSearchParams(location.search).get('region') || '';
  r.innerHTML = `<option value="">${tStr('National / all regions', 'National / toutes les régions', 'National / alle Regionen')}</option>` + opts.map(x => `<option value="${x.code}">${x.name}</option>`).join('');
  r.disabled = !opts.length;
  if (prev && [...r.options].some(o => o.value === prev)) r.value = prev;
}

function ensureWorkPatternField() {
  const form = $('#plannerForm');
  if (!form || $('#workPattern')) return;
  const tripRangeField = $('#tripRange')?.closest('.field');
  if (!tripRangeField) return;
  const div = document.createElement('div');
  div.className = 'field';
  div.innerHTML = `<label for="workPattern">${tStr('Workweek pattern', 'Rythme de travail', 'Arbeitswoche')}</label>
    <select id="workPattern">
      <option value="mon-fri" selected>${tStr('Mon–Fri (Sat–Sun weekend)', 'Lun–Ven (week-end Sam–Dim)', 'Mo–Fr (Sa–So frei)')}</option>
      <option value="mon-thu">${tStr('4-day week Mon–Thu (Fri–Sun off)', 'Semaine de 4 jours Lun–Jeu (Ven–Dim off)', '4-Tage-Woche Mo–Do (Fr–So frei)')}</option>
      <option value="sun-thu">${tStr('Sun–Thu (Fri–Sat weekend)', 'Dim–Jeu (week-end Ven–Sam)', 'So–Do (Fr–Sa frei)')}</option>
      <option value="tue-sat">${tStr('Tue–Sat (Sun–Mon off)', 'Mar–Sam (repos Dim–Lun)', 'Di–Sa (So–Mo frei)')}</option>
    </select>`;
  tripRangeField.after(div);
}

function hydrateCustomDaysFromUrl(year) {
  HM.extraFreeDays.clear();
  HM.blackoutDays.clear();
  try {
    const p = new URLSearchParams(location.search);
    const freeParam = p.get('free') || '';
    const blackParam = p.get('blackout') || '';
    const parseList = (raw, set) => {
      raw.split(',').map(s => s.trim()).filter(Boolean).forEach(tok => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(tok)) set.add(tok);
        else if (/^\d{2}-\d{2}$/.test(tok)) set.add(`${year}-${tok}`);
      });
    };
    parseList(freeParam, HM.extraFreeDays);
    parseList(blackParam, HM.blackoutDays);
  } catch (_) {}
}

function ensureQuickCountryBar() {
  const form = $('#plannerForm');
  if (!form || $('#quickCountryBar')) return;
  const topWrap = form.closest('.planner-top') || form.parentElement;
  if (!topWrap) return;
  const bar = document.createElement('div');
  bar.id = 'quickCountryBar';
  bar.className = 'preset-toggles';
  bar.style.cssText = 'margin:0 0 14px;align-items:center';
  const pills = [
    ['GB', '🇬🇧 UK'],
    ['US', '🇺🇸 US'],
    ['IE', '🇮🇪 Ireland'],
    ['NL', '🇳🇱 NL'],
    ['DE', '🇩🇪 DE'],
    ['ES', '🇪🇸 España'],
    ['FR', '🇫🇷 FR'],
    ['CA', '🇨🇦 CA'],
    ['AU', '🇦🇺 AU'],
    ['BE', '🇧🇪 BE'],
    ['AT', '🇦🇹 AT'],
    ['JP', '🇯🇵 JP']
  ];
  bar.innerHTML =
    `<span style="font-size:12px;font-weight:800;color:#173c2e;margin-right:4px">${tStr('Quick country:', 'Accès rapide :', 'Schnellwahl:', 'País rápido:')}</span>` +
    pills.map(([cc, lbl]) => `<button type="button" class="preset-chip" data-quick-cc="${cc}">${lbl}</button>`).join('');
  topWrap.before(bar);
  bar.addEventListener('click', async e => {
    const b = e.target.closest('button[data-quick-cc]');
    if (!b || !$('#locale')) return;
    $('#locale').value = b.dataset.quickCc;
    HM.extraFreeDays.clear();
    HM.blackoutDays.clear();
    await updateRegions();
    run();
  });
}

async function populate() {
  const loc = $('#locale');
  if (!loc) return;
  ensureWorkPatternField();
  ensureQuickCountryBar();
  const p = new URLSearchParams(location.search);
  const current = p.get('country') || loc.dataset.default || (HM.lang === 'es' ? 'ES' : HM.lang === 'de' ? 'DE' : HM.lang === 'fr' ? 'FR' : 'DK');
  let displayNames;
  try {
    displayNames = new Intl.DisplayNames([HM.lang === 'fr' ? 'fr' : HM.lang === 'de' ? 'de' : HM.lang === 'es' ? 'es' : 'en'], { type: 'region' });
  } catch (_) {}
  const entries = HM.countries.map(x => ({ code: x.code, label: (displayNames && displayNames.of(x.code)) || x.name }));
  entries.sort((a, b) => a.label.localeCompare(b.label, HM.lang === 'fr' ? 'fr' : HM.lang === 'de' ? 'de' : HM.lang === 'es' ? 'es' : 'en'));
  loc.innerHTML = entries.map(e => `<option value="${e.code}">${HM.lang === 'en' && e.code === 'GB' ? 'UK' : e.label}</option>`).join('');
  loc.value = baseCode(current);
  if (!loc.value) loc.value = 'DK';
  const y = $('#year');
  const now = new Date().getFullYear();
  const defaultYear = new Date().getMonth() >= 9 ? now + 1 : now;
  y.innerHTML = [0, 1, 2, 3, 4, 5].map(n => `<option>${now + n}</option>`).join('');
  y.value = p.get('year') || defaultYear;
  if (!y.value) y.value = String(defaultYear);
  const savedRange = p.get('range');
  if (savedRange && [...$('#tripRange').options].some(o => o.value === savedRange)) $('#tripRange').value = savedRange;
  const savedPattern = p.get('pattern');
  if (savedPattern && $('#workPattern') && [...$('#workPattern').options].some(o => o.value === savedPattern)) $('#workPattern').value = savedPattern;
  $('#leave').value = p.get('leave') || 20;
  hydrateCustomDaysFromUrl(+y.value);
  await updateRegions();
  const regionParam = p.get('region') || (current.includes('-') ? current : '');
  if (regionParam && $('#region') && [...$('#region').options].some(o => o.value === regionParam)) {
    $('#region').value = regionParam;
  }
}

function holidayListLocalSync(code, region, year) {
  const localKey = region && HM.data.holidays[region]?.[String(year)]
    ? region
    : (!region && HM.data.holidays[code]?.[String(year)] ? code : null);
  if (!localKey) return null;
  return {
    items: HM.data.holidays[localKey][String(year)].map(h => ({ ...h, name: canonicalHolidayName(code, h.date, h.name) })),
    localKey
  };
}

async function holidayList(code, region, year) {
  const syncRes = holidayListLocalSync(code, region, year);
  if (syncRes) return syncRes;
  return { items: normalizeApi(await apiHolidays(code, year), region, code), localKey: null };
}

async function run() {
  const results = $('#results');
  if (!results) return;
  results.setAttribute('aria-busy', 'true');
  try {
    const code = $('#locale').value;
    const region = $('#region')?.value || '';
    const year = +$('#year').value;
    const budget = Math.min(90, Math.max(1, Math.floor(+$('#leave').value || 1)));
    const range = $('#tripRange').value.split('-').map(Number);
    const min = range[0] || 3;
    const max = range[1] || 30;
    const pattern = getWorkPattern();
    const patMeta = getPatternMeta(pattern, HM.lang);

    const pSync = holidayListLocalSync(code, region, year - 1);
    const cSync = holidayListLocalSync(code, region, year);
    const nSync = holidayListLocalSync(code, region, year + 1);
    const [previous, current, next] = (pSync && cSync && nSync)
      ? [pSync, cSync, nSync]
      : await Promise.all([
          pSync || holidayList(code, region, year - 1),
          cSync || holidayList(code, region, year),
          nSync || holidayList(code, region, year + 1)
        ]);
    const seen = new Map();
    [...previous.items, ...current.items, ...next.items].forEach(h => seen.set(h.date, h));
    const baseYearHolidays = current.items;
    HM.lastHolidays = baseYearHolidays;

    // Merge user's custom Extra Free Company Days into active holiday map for calculation
    const extraFreeLabel = tStr('Company / Custom Free Day', 'Jour offert entreprise', 'Freier Firmentag');
    for (const fIso of HM.extraFreeDays) {
      if (!seen.has(fIso)) {
        seen.set(fIso, { date: fIso, name: extraFreeLabel });
      }
    }
    const hs = [...seen.values()];

    const meta = HM.data.locales[current.localKey || code];
    const note = $('#countryNote');
    if (note) {
      note.innerHTML =
        (meta ? `<strong>${meta.label}:</strong> ${meta.note} ` : '') +
        (region ? `${tStr('Regional calendar selected.', 'Calendrier régional sélectionné.', 'Regionaler Kalender ausgewählt.')} ` : '') +
        `<strong>${patMeta.workLabel}:</strong> ${patMeta.assumption} ` +
        (note.dataset.note || '');
    }

    const legendSpans = document.querySelectorAll('.legend span');
    if (legendSpans.length >= 3) {
      legendSpans[0].textContent = tStr('Leave days to book', 'Jours de congé à poser', 'Einzureichende Urlaubstage');
      legendSpans[1].textContent = tStr('Workday public holidays', 'Jours fériés ouvrés', 'Werktags-Feiertage');
      legendSpans[2].textContent = patMeta.restLabel;
    }

    const now = new Date();
    const today = makeDate(now.getFullYear(), now.getMonth(), now.getDate());
    const earliest = year === today.getFullYear() ? today : null;
    const blackoutArg = HM.blackoutDays.size ? HM.blackoutDays : null;
    const hasHols = current.items.length > 0 || HM.extraFreeDays.size > 0;
    const sharedCand = hasHols ? generateCandidates(hs, year, budget, Math.min(min, 3), Math.max(max, 16), earliest, pattern, blackoutArg) : [];
    const trips = hasHols ? optimize(hs, year, budget, min, max, earliest, pattern, blackoutArg, sharedCand) : [];
    HM.lastTrips = trips;
    HM.lastPlan = hasHols ? buildAnnualPlan(hs, year, budget, earliest, pattern, blackoutArg, sharedCand) : null;

    const cn = $('#locale').selectedOptions[0].text;
    const rn = region && $('#region').selectedOptions[0].text;
    const labelTitle = `${cn}${rn ? ' — ' + rn : ''} · ${year}`;
    $('#resultsTitle').textContent = labelTitle;
    $('#resultsMeta').textContent = `${budget} ${tStr('leave days', 'jours de congé', 'Urlaubstage')} · ${min}–${max} ${tStr('day trips', 'jours', 'Tage')} · ${patMeta.workLabel} · ${tStr('combined annual schedule + individual break alternatives', 'plan annuel combiné + options individuelles', 'kombinierter Jahresplan + einzelne Brückentag-Optionen')}`;

    const urgencyHtml = renderSeasonalUrgencyBanner(trips, HM.lastPlan, cn, year);

    if (trips.length || (HM.lastPlan && HM.lastPlan.picks.length)) {
      const planHtml = renderAnnualPlanCard(HM.lastPlan, cn, year, pattern, baseYearHolidays, region || code);
      const singleHeader = `<div class="single-breaks-header" id="singleBreaksSection">
        <h4>${tStr('Mode 2 · Individual break alternatives (pick any single window)', 'Mode 2 · Options de coupures individuelles (alternatives indépendantes)', 'Modus 2 · Einzelne Brückentag-Optionen (unabhängige Alternativen)')}</h4>
        <p>${tStr(
          `Each card below is a standalone ${min}–${max} day break option within your ${budget}-day allowance. Compare these individual alternatives separately from the combined annual schedule above.`,
          `Chaque carte ci-dessous est une option indépendante de ${min} à ${max} jours respectant votre budget de ${budget} jour(s). Comparez ces périodes séparément du plan annuel combiné ci-dessus.`,
          `Jede Karte zeigt ein einzelnes Urlaubsfenster (${min}–${max} Tage) innerhalb Ihres Budgets von ${budget} Tagen – unabhängig vom kombinierten Jahresplan oben.`
        )}</p>
      </div>`;
      results.innerHTML = urgencyHtml + planHtml + singleHeader + trips.map((t, i) => render(t, i, pattern, cn, region || code)).join('');
      trackAggregateEvent('planner_complete', { countryPage: region || code });
    } else {
      const fallbackCal = baseYearHolidays.length ? renderMiniCalendarGrid(year, baseYearHolidays, null, pattern, region || code) : '';
      results.innerHTML = urgencyHtml + fallbackCal + `<div class="empty"><strong>${tStr('No useful combination found.', 'Aucune combinaison utile trouvée.', 'Keine passende Kombination gefunden.')}</strong> ${current.items.length ? tStr('Try another trip length, year or leave budget.', 'Essayez une autre durée de séjour, une autre année ou un autre budget de congés.', 'Versuchen Sie eine andere Reisedauer, ein anderes Jahr oder ein höheres Urlaubsbudget.') : tStr('No supported public-holiday data was returned for this country/year. Check the country guide and official sources.', 'Aucune donnée de jour férié prise en charge n’a été renvoyée pour ce pays/cette année.', 'Für dieses Land/Jahr wurden keine Feiertagsdaten gefunden.')}</div>`;
    }

    const compactDates = set => [...set]
      .filter(d => d.startsWith(`${year}-`))
      .map(d => d.slice(5))
      .sort()
      .join(',');
    const freeStr = compactDates(HM.extraFreeDays);
    const blackStr = compactDates(HM.blackoutDays);

    const q =
      `?country=${code}&year=${year}&leave=${budget}&range=${min}-${max}` +
      (region ? `&region=${encodeURIComponent(region)}` : '') +
      (pattern !== 'mon-fri' ? `&pattern=${pattern}` : '') +
      (freeStr ? `&free=${freeStr}` : '') +
      (blackStr ? `&blackout=${blackStr}` : '');
    history.replaceState(null, '', location.pathname + q);
  } finally {
    results.setAttribute('aria-busy', 'false');
  }
}

function flashBtnText(btn, msg) {
  const orig = btn.textContent;
  btn.textContent = msg;
  setTimeout(() => {
    btn.textContent = orig;
  }, 1800);
}

function setupResultActions() {
  const results = $('#results');
  if (!results) return;
  results.addEventListener('click', async e => {
    const refLink = e.target.closest('a[data-action="referral-click"]');
    if (refLink) {
      trackAggregateEvent('referral_click');
      return;
    }

    // Mini-calendar day click: cycle Normal -> Extra Free Day -> Blackout Day -> Normal
    const mcBtn = e.target.closest('button[data-mc-iso]');
    if (mcBtn) {
      const k = mcBtn.dataset.mcIso;
      if (HM.extraFreeDays.has(k)) {
        HM.extraFreeDays.delete(k);
        HM.blackoutDays.add(k);
      } else if (HM.blackoutDays.has(k)) {
        HM.blackoutDays.delete(k);
      } else {
        HM.extraFreeDays.add(k);
      }
      trackAggregateEvent('custom_day_toggled');
      run();
      return;
    }

    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const cn = $('#locale')?.selectedOptions?.[0]?.text || 'HolidayMaximizer';
    const year = $('#year')?.value || '2027';
    const pattern = getWorkPattern();

    if (action === 'toggle-preset-free') {
      const k = btn.dataset.iso;
      if (k) {
        HM.blackoutDays.delete(k);
        if (HM.extraFreeDays.has(k)) HM.extraFreeDays.delete(k);
        else HM.extraFreeDays.add(k);
        trackAggregateEvent('custom_day_toggled');
        run();
      }
    } else if (action === 'reset-custom-days') {
      HM.extraFreeDays.clear();
      HM.blackoutDays.clear();
      trackAggregateEvent('custom_day_toggled');
      run();
    } else if (action === 'switch-year') {
      const targetYear = btn.dataset.year;
      if (targetYear && $('#year')) {
        $('#year').value = targetYear;
        HM.extraFreeDays.clear();
        HM.blackoutDays.clear();
        await updateRegions();
        run();
      }
    } else if (action === 'export-ics') {
      const idx = +btn.dataset.idx;
      const t = HM.lastTrips[idx];
      if (!t) return;
      const ics = generateIcsContent([t], `${cn} Leave Break`);
      downloadIcs(ics, `holidaymaximizer-${iso(t.start)}-to-${iso(t.end)}.ics`);
      trackAggregateEvent('export_ics');
    } else if (action === 'export-plan-ics') {
      if (!HM.lastPlan || !HM.lastPlan.picks.length) return;
      const ics = generateIcsContent(HM.lastPlan.picks, `${cn} ${year} Leave Plan`);
      downloadIcs(ics, `holidaymaximizer-${cn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${year}-plan.ics`);
      trackAggregateEvent('export_ics');
    } else if (action === 'copy-trip') {
      const idx = +btn.dataset.idx;
      const t = HM.lastTrips[idx];
      if (!t) return;
      const L = t.days.filter(x => x.type === 'work').map(x => fmt(x.date, true)).join('; ');
      const ret = t.returnDate ? fmt(t.returnDate, true) : '';
      const txt = `${cn} Leave Request: ${t.total} days off (${fmt(t.start, true)} – ${fmt(t.end, true)}, ${t.efficiency.toFixed(2)}x multiplier) using ${t.leave} leave day(s). Workdays to book off: ${L}.${ret ? ` Return to work: ${ret}.` : ''}`;
      try {
        await navigator.clipboard.writeText(txt);
      } catch (_) {}
      trackAggregateEvent('copy_hr');
      flashBtnText(btn, tStr('✓ Copied!', '✓ Copié !', '✓ Kopiert!'));
    } else if (action === 'copy-plan') {
      if (!HM.lastPlan || !HM.lastPlan.picks.length) return;
      const txt = formatHrRequestSummary(HM.lastPlan, cn, year, pattern);
      try {
        await navigator.clipboard.writeText(txt);
      } catch (_) {}
      trackAggregateEvent('copy_hr');
      flashBtnText(btn, tStr('✓ Copied!', '✓ Copié !', '✓ Kopiert!'));
    } else if (action === 'copy-team-sheet') {
      if (!HM.lastPlan || !HM.lastPlan.picks.length) return;
      const shareUrl = window.location.href.includes('#') ? window.location.href : `${window.location.href}#planner`;
      const txt = formatTeamCheatSheet(HM.lastPlan, cn, year, shareUrl);
      try {
        await navigator.clipboard.writeText(txt);
      } catch (_) {}
      trackAggregateEvent('share_plan');
      flashBtnText(btn, tStr('✓ Team cheat-sheet copied!', '✓ Mémo équipe copié !', '✓ Team-Spickzettel kopiert!'));
    } else if (action === 'download-png-card') {
      if (!HM.lastPlan || !HM.lastPlan.picks.length) return;
      downloadCheatSheetPng(HM.lastPlan, cn, year);
      trackAggregateEvent('share_plan');
      flashBtnText(btn, tStr('✓ PNG downloaded!', '✓ PNG téléchargé !', '✓ PNG gespeichert!'));
    } else if (action === 'copy-share-url') {
      try {
        await navigator.clipboard.writeText(window.location.href);
      } catch (_) {}
      trackAggregateEvent('share_plan');
      flashBtnText(btn, tStr('✓ Link copied!', '✓ Lien copié !', '✓ Link kopiert!', '✓ ¡Enlace copiado!'));
    } else if (action === 'share-whatsapp') {
      if (!HM.lastPlan || !HM.lastPlan.picks.length) return;
      const shareUrl = window.location.href.includes('#') ? window.location.href : `${window.location.href}#planner`;
      const txt = formatTeamCheatSheet(HM.lastPlan, cn, year, shareUrl);
      trackAggregateEvent('share_plan');
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
    } else if (action === 'share-linkedin') {
      trackAggregateEvent('share_plan');
      window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href.split('#')[0])}`, '_blank', 'noopener');
    }
  });
}

function setupNav() {
  const b = $('.menu-toggle'), n = $('.navlinks');
  if (!b || !n) return;
  b.addEventListener('click', () => {
    const open = n.classList.toggle('open');
    b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? tStr('Close', 'Fermer', 'Schließen') : 'Menu';
  });
  n.querySelectorAll('a').forEach(a =>
    a.addEventListener('click', () => {
      n.classList.remove('open');
      b.setAttribute('aria-expanded', 'false');
      b.textContent = 'Menu';
    })
  );
}

function isEeaOrUkVisitor() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('eea') === '1') return true;
    if (params.get('eea') === '0') return false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return tz.startsWith('Europe/') || tz === 'Atlantic/Reykjavik' || tz === 'Atlantic/Faroe' || tz === 'Atlantic/Canary' || tz === 'Atlantic/Madeira';
  } catch (_) {
    return true;
  }
}

function clearAdSlots() {
  document.querySelectorAll('.ad-slot').forEach(slot => {
    slot.classList.remove('ad-active', 'ad-size-728', 'ad-size-320', 'ad-size-300');
    delete slot.dataset.adLoaded;
    slot.innerHTML = '';
  });
}

function renderAdSlots() {
  try {
    if (!ADSTERRA_CONFIG.enabled) {
      clearAdSlots();
      return;
    }
    const isMobile = window.innerWidth < 768;
    const slots = document.querySelectorAll('.ad-slot[data-ad-slot]');
    slots.forEach(slot => {
      if (slot.dataset.adLoaded === '1') return;
      const slotId = slot.getAttribute('data-ad-slot');
      let unit = null;
      let sizeClass = 'ad-size-728';
      if (slotId === 'M1') {
        unit = ADSTERRA_CONFIG.units.rectangleBanner;
        sizeClass = 'ad-size-300';
      } else if (isMobile) {
        unit = ADSTERRA_CONFIG.units.mobileBanner;
        sizeClass = 'ad-size-320';
      } else {
        unit = ADSTERRA_CONFIG.units.desktopBanner;
        sizeClass = 'ad-size-728';
      }
      if (!unit || !unit.key || !unit.scriptUrl) {
        slot.classList.remove('ad-active');
        return;
      }
      slot.dataset.adLoaded = '1';
      slot.classList.add('ad-active', sizeClass);

      const label = document.createElement('div');
      label.className = 'ad-slot-label';
      label.textContent = tStr('Advertisement · Adsterra', 'Publicité · Adsterra', 'Anzeige · Adsterra');

      const frameWrap = document.createElement('div');
      frameWrap.className = 'ad-frame-reserve';
      frameWrap.style.cssText = `min-height:${unit.height}px;width:100%;display:flex;align-items:center;justify-content:center;`;

      const iframe = document.createElement('iframe');
      iframe.className = 'adsterra-frame';
      iframe.width = String(unit.width);
      iframe.height = String(unit.height);
      iframe.scrolling = 'no';
      iframe.frameBorder = '0';
      iframe.loading = 'lazy';
      iframe.title = tStr('Advertisement', 'Publicité', 'Anzeige');
      iframe.style.cssText = `border:0;overflow:hidden;width:${unit.width}px;height:${unit.height}px;max-width:100%;display:block;margin:0 auto;`;
      iframe.srcdoc = `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;"><script>atOptions={'key':'${unit.key}','format':'iframe','height':${unit.height},'width':${unit.width},'params':{}};<\/script><script src="${unit.scriptUrl}" async onload="window.parent.postMessage({type:'hm-ad-loaded',slot:'${slotId}',unit:'${unit.alias}'},'*')" onerror="window.parent.postMessage({type:'hm-ad-error',slot:'${slotId}',unit:'${unit.alias}'},'*')"><\/script></body></html>`;

      frameWrap.appendChild(iframe);
      slot.innerHTML = '';
      slot.appendChild(label);
      slot.appendChild(frameWrap);
    });
  } catch (_) {
    clearAdSlots();
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.HM = HM;
  HM.getTelemetrySummary = () => {
    try {
      return {
        sessionEvents: HM.telemetry.events,
        storedCounts: JSON.parse(localStorage.getItem('hm_agg_counts_v13') || '{}'),
        visitMeta: JSON.parse(localStorage.getItem('hm_visit_meta_v13') || '{}')
      };
    } catch (_) {
      return { sessionEvents: HM.telemetry.events };
    }
  };
  window.addEventListener('message', e => {
    if (!e || !e.data) return;
    if (e.data.type === 'hm-ad-error' && e.data.slot) {
      const slot = document.querySelector(`.ad-slot[data-ad-slot="${e.data.slot}"]`);
      if (slot) {
        slot.classList.remove('ad-active', 'ad-size-728', 'ad-size-320', 'ad-size-300');
        delete slot.dataset.adLoaded;
        slot.innerHTML = '';
      }
      trackAggregateEvent('ad_slot_blocked_or_nofill', { slot: e.data.slot, unit: e.data.unit || '' });
    } else if (e.data.type === 'hm-ad-loaded' && e.data.slot) {
      trackAggregateEvent('ad_slot_rendered', { slot: e.data.slot, unit: e.data.unit || '' });
    }
  });
}

function initConsentAndAds() {
  const STORAGE_KEY = 'hm_ad_consent';
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (_) {}

  function showConsentBanner() {
    let banner = $('#consent-banner');
    if (!banner) {
      banner = document.createElement('aside');
      banner.id = 'consent-banner';
      banner.className = 'consent-banner';
      banner.setAttribute('role', 'region');
      banner.setAttribute('aria-label', tStr('Cookie and advertising preferences', 'Préférences de confidentialité et de cookies', 'Cookie- und Werbeeinstellungen'));
      const privUrl = HM.lang === 'fr' ? '/fr/privacy/' : '/privacy/';
      banner.innerHTML = `
        <div class="wrap consent-inner">
          <p class="consent-text"><strong>${tStr('Privacy &amp; cookies:', 'Confidentialité et cookies :', 'Datenschutz &amp; Cookies:', 'Privacidad y cookies:')}</strong> ${tStr(
            `HolidayMaximizer runs in your browser without transmitting your personal leave dates. With your consent, our advertising partner (Adsterra) may use cookies and device data to show display banners that keep this planner free. See our <a href="${privUrl}">Privacy Policy</a>.`,
            `HolidayMaximizer fonctionne dans votre navigateur sans transmettre vos dates personnelles. Avec votre accord, notre partenaire publicitaire (Adsterra) peut utiliser des cookies pour afficher des bannières qui financent cet outil gratuit. Voir notre <a href="${privUrl}">Politique de confidentialité</a>.`,
            `HolidayMaximizer berechnet Ihren Urlaub lokal im Browser, ohne persönliche Daten zu übertragen. Mit Ihrer Zustimmung zeigt unser Werbepartner (Adsterra) Banner an, um diesen Rechner kostenlos zu halten. Siehe <a href="${privUrl}">Datenschutz</a>.`,
            `HolidayMaximizer calcula tus puentes localmente sin enviar tus fechas personales. Con tu consentimiento, nuestro socio publicitario (Adsterra) muestra banners para mantener gratuita esta herramienta. Ver <a href="${privUrl}">Política de privacidad</a>.`
          )}</p>
          <div class="consent-actions">
            <button type="button" class="btn consent-btn-accept" id="consent-accept">${tStr('Accept advertising cookies', 'Accepter les bannières publicitaires', 'Werbebanner akzeptieren', 'Aceptar cookies publicitarias')}</button>
            <button type="button" class="btn consent-btn-decline" id="consent-decline">${tStr('Essential only (no ads)', 'Essentiels uniquement (sans pub)', 'Nur notwendige (ohne Werbung)', 'Solo esenciales (sin anuncios)')}</button>
          </div>
        </div>
      `;
      document.body.appendChild(banner);
      document.body.classList.add('has-consent-banner');
      $('#consent-accept')?.addEventListener('click', () => {
        try {
          localStorage.setItem(STORAGE_KEY, 'granted');
        } catch (_) {}
        banner.remove();
        document.body.classList.remove('has-consent-banner');
        trackAggregateEvent('consent_granted');
        renderAdSlots();
      });
      $('#consent-decline')?.addEventListener('click', () => {
        try {
          localStorage.setItem(STORAGE_KEY, 'declined');
        } catch (_) {}
        banner.remove();
        document.body.classList.remove('has-consent-banner');
        trackAggregateEvent('consent_declined');
        clearAdSlots();
      });
    }
  }

  document.querySelectorAll('[data-open-consent]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      showConsentBanner();
    });
  });

  if (saved === 'granted') {
    renderAdSlots();
  } else if (saved === 'declined') {
    clearAdSlots();
  } else if (isEeaOrUkVisitor()) {
    showConsentBanner();
  } else {
    renderAdSlots();
  }
}

function setupContactForm() {
  const form = $('#contactForm');
  if (!form) return;
  const statusEl = $('#contactStatus');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = tStr('Sending message…', 'Envoi en cours…', 'Nachricht wird gesendet…');
      statusEl.style.color = '#173c2e';
    }
    try {
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      body.route = location.pathname;
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        form.reset();
        if (statusEl) {
          statusEl.textContent = tStr(
            '✓ Message sent to contact@holidaymaximizer.com. Thank you!',
            '✓ Message envoyé à contact@holidaymaximizer.com. Merci !',
            '✓ Nachricht an contact@holidaymaximizer.com gesendet. Vielen Dank!'
          );
          statusEl.style.color = '#15803d';
        }
      } else {
        throw new Error(json.error || 'send_failed');
      }
    } catch (_) {
      if (statusEl) {
        statusEl.textContent = tStr(
          'Could not submit form automatically — please email contact@holidaymaximizer.com directly.',
          'Envoi automatique indisponible — écrivez directement à contact@holidaymaximizer.com.',
          'Bitte schreiben Sie direkt an contact@holidaymaximizer.com.'
        );
        statusEl.style.color = '#b91c1c';
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function setupStaticGuideActions() {
  document.addEventListener('click', async e => {
    const staticRef = e.target.closest('a[data-action="referral-click"]');
    if (staticRef && !staticRef.closest('#results')) {
      trackAggregateEvent('referral_click', { countryPage: staticRef.dataset.shareCc || '' });
      return;
    }
    const btn = e.target.closest('button[data-guide-share]');
    if (!btn) return;
    const mode = btn.dataset.guideShare;
    const summary = btn.dataset.shareSummary || document.title;
    const cc = btn.dataset.shareCc || '';
    const pageUrl = window.location.href.split('#')[0];
    const fullText = `${summary}\n${pageUrl}`;
    trackAggregateEvent('share_plan', { countryPage: cc });
    if (mode === 'whatsapp') {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(fullText)}`, '_blank', 'noopener');
    } else if (mode === 'linkedin') {
      window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`, '_blank', 'noopener');
    } else if (mode === 'copy') {
      try {
        await navigator.clipboard.writeText(fullText);
      } catch (_) {}
      flashBtnText(btn, tStr('✓ Cheat-sheet copied!', '✓ Mémo copié !', '✓ Spickzettel kopiert!', '✓ ¡Resumen copiado!'));
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  HM.lang = document.documentElement.lang || 'en';
  setupNav();
  setupLanguageSwitch();
  initReturnUseTracking();
  initConsentAndAds();
  setupContactForm();
  setupStaticGuideActions();
  if (!document.querySelector('#plannerForm')) return;
  trackAggregateEvent('planner_loaded');
  setupResultActions();
  try {
    const [d, c, s] = await Promise.all([
      fetch('/data/holidays-v13.json').then(r => r.json()),
      fetch('/data/countries.json').then(r => r.json()),
      fetch('/data/subdivisions.json').then(r => r.json())
    ]);
    HM.data = d;
    HM.countries = c;
    HM.subs = s;
    await populate();
    $('#locale')?.addEventListener('change', async () => {
      HM.extraFreeDays.clear();
      HM.blackoutDays.clear();
      await updateRegions();
      run();
    });
    $('#region')?.addEventListener('change', () => {
      HM.extraFreeDays.clear();
      HM.blackoutDays.clear();
      run();
    });
    $('#year')?.addEventListener('change', async () => {
      HM.extraFreeDays.clear();
      HM.blackoutDays.clear();
      await updateRegions();
      run();
    });
    $('#leave')?.addEventListener('change', run);
    $('#tripRange')?.addEventListener('change', run);
    $('#workPattern')?.addEventListener('change', run);
    $('#plannerForm').addEventListener('submit', e => {
      e.preventDefault();
      run();
    });
    window.addEventListener('popstate', async () => {
      await populate();
      run();
    });
    run();
  } catch (e) {
    console.error(e);
    const results = $('#results');
    if (results) {
      results.setAttribute('aria-busy', 'false');
      results.textContent = tStr(
        'The calendar could not load. Reload this page or use the dated country guides below.',
        'Impossible de charger le calendrier. Rechargez la page ou consultez les guides.',
        'Der Kalender konnte nicht geladen werden. Bitte laden Sie die Seite neu.'
      );
    }
  }
});
