const EVENT_ALIAS_MAP = {
  planner_loaded: 'planner_loaded',
  planner_complete: 'planner_complete',
  custom_day_toggled: 'custom_day_toggled',
  export_ics: 'export_ics',
  ics_export_single: 'export_ics',
  ics_export_plan: 'export_ics',
  copy_hr: 'copy_hr',
  hr_summary_copy: 'copy_hr',
  plan_summary_copy: 'copy_hr',
  share_plan: 'share_plan',
  share_url_copy: 'share_plan',
  copy_team_sheet: 'share_plan',
  download_png_card: 'share_plan',
  referral_click: 'referral_click',
  consent_granted: 'consent_granted',
  consent_declined: 'consent_declined',
  return_visit: 'return_visit',
  ad_slot_rendered: 'ad_slot_rendered',
  ad_slot_loaded: 'ad_slot_rendered',
  ad_slot_blocked_or_nofill: 'ad_slot_blocked_or_nofill',
  ad_slot_blocked: 'ad_slot_blocked_or_nofill'
};

const sanitizeCode = (val, maxLen = 24) =>
  typeof val === 'string' ? val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen) : '';

const sanitizeRoute = (val) => {
  if (typeof val !== 'string' || !val) return '/';
  const cleanPath = val.split('?')[0].split('#')[0].replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 64);
  return cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
};

async function persistTelemetry(env, record) {
  if (!env || !env.DB) return false;
  const {
    eventDate,
    createdAt,
    route,
    countrySelected,
    visitorCountry,
    deviceType,
    lang,
    eventType,
    slot,
    unit
  } = record;

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO telemetry_events
        (event_date, created_at, route, country_selected, visitor_country, device_type, lang, event_type, slot, unit)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
    ).bind(eventDate, createdAt, route, countrySelected, visitorCountry, deviceType, lang, eventType, slot, unit),
    env.DB.prepare(
      `INSERT INTO telemetry_daily
        (event_date, event_type, route, country_selected, visitor_country, device_type, lang, slot, total_count)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1)
       ON CONFLICT(event_date, event_type, route, country_selected, visitor_country, device_type, lang, slot)
       DO UPDATE SET total_count = total_count + 1`
    ).bind(eventDate, eventType, route, countrySelected, visitorCountry, deviceType, lang, slot)
  ]);
  return true;
}

function buildRecord(raw, request) {
  const rawEvent = sanitizeCode(raw?.event_type || raw?.event || raw?.e || '', 32);
  const eventType = EVENT_ALIAS_MAP[rawEvent] || null;
  if (!eventType) return null;

  const now = new Date();
  const createdAt = now.toISOString();
  const eventDate = createdAt.slice(0, 10);
  const visitorCountry = sanitizeCode(request.cf?.country || '', 4).toUpperCase();
  const route = sanitizeRoute(raw?.route || raw?.p || '/');
  const countrySelected = sanitizeCode(raw?.country_selected || raw?.countryPage || raw?.c || '', 12).toUpperCase();
  const deviceType = raw?.device_type === 'mobile' || raw?.device === 'mobile' ? 'mobile' : 'desktop';
  const langRaw = sanitizeCode(raw?.lang || 'en', 4).toLowerCase();
  const lang = langRaw === 'fr' || langRaw === 'de' || langRaw === 'es' ? langRaw : 'en';
  const slot = sanitizeCode(raw?.slot || '', 8);
  const unit = sanitizeCode(raw?.unit || '', 16);

  return {
    eventDate,
    createdAt,
    route,
    countrySelected,
    visitorCountry,
    deviceType,
    lang,
    eventType,
    slot,
    unit
  };
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const record = buildRecord(body, context.request);
    if (!record) {
      return new Response(JSON.stringify({ ok: false, error: 'unsupported_event' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }

    let persisted = false;
    try {
      persisted = await persistTelemetry(context.env, record);
    } catch (dbErr) {
      console.error('[HM-D1-ERROR]', dbErr?.message || String(dbErr));
    }

    return new Response(JSON.stringify({ ok: true, persisted }), {
      status: 202,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  if (url.searchParams.has('e') || url.searchParams.has('event_type')) {
    const record = buildRecord(Object.fromEntries(url.searchParams.entries()), context.request);
    if (!record) {
      return new Response(JSON.stringify({ ok: false, error: 'unsupported_event' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }
    let persisted = false;
    try {
      persisted = await persistTelemetry(context.env, record);
    } catch (dbErr) {
      console.error('[HM-D1-ERROR]', dbErr?.message || String(dbErr));
    }
    return new Response(JSON.stringify({ ok: true, persisted }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      service: 'HolidayMaximizer Aggregate Telemetry (Cloudflare D1)',
      d1Bound: Boolean(context.env?.DB),
      privacy: 'anonymous-cookieless-no-personal-dates'
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    }
  );
}
