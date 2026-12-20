const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export async function onRequestPost(context) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };

  try {
    const contentType = (context.request.headers.get('content-type') || '').toLowerCase();
    let payload = {};
    if (contentType.includes('application/json')) {
      payload = await context.request.json();
    } else if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      const fd = await context.request.formData();
      payload = Object.fromEntries(fd.entries());
    }

    // Silent honeypot trap for automated spam bots
    if (payload.company_website && String(payload.company_website).trim() !== '') {
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
    }

    const name = String(payload.name || '').trim().slice(0, 80);
    const email = String(payload.email || '').trim().toLowerCase().slice(0, 140);
    const subject = String(payload.subject || 'HolidayMaximizer Contact Inquiry').trim().slice(0, 140);
    const message = String(payload.message || '').trim().slice(0, 5000);
    const route = String(payload.route || '/contact/').trim().slice(0, 64);

    if (!EMAIL_RE.test(email) || message.length < 3) {
      return new Response(
        JSON.stringify({ ok: false, error: 'invalid_input' }),
        { status: 400, headers }
      );
    }

    if (!context.env?.EMAIL_BRIDGE) {
      return new Response(
        JSON.stringify({ ok: false, error: 'bridge_unavailable' }),
        { status: 503, headers }
      );
    }

    const res = await context.env.EMAIL_BRIDGE.fetch('https://email-bridge.internal/internal/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name || 'HolidayMaximizer Visitor',
        email,
        subject,
        message,
        route
      })
    });

    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: 'delivery_error' }),
        { status: 502, headers }
      );
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  } catch (err) {
    console.error('[HM-API-CONTACT-ERROR]', err?.message || String(err));
    return new Response(
      JSON.stringify({ ok: false, error: 'bad_request' }),
      { status: 400, headers }
    );
  }
}
