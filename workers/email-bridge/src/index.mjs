import PostalMime from 'postal-mime';

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const TOKEN_RE = /\[#(t_[0-9a-f]{12,20})\]/i;
const BODY_TOKEN_RE = /Thread-ID:\s*(t_[0-9a-f]{12,20})/i;

function escHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function textToHtml(text) {
  const escaped = escHtml(text || '');
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.55;color:#1e293b;white-space:pre-wrap">${escaped}</div>`;
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .trim();
}

function randomToken() {
  const bytes = new Uint8Array(7);
  crypto.getRandomValues(bytes);
  return 't_' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function extractEmail(val) {
  if (!val) return '';
  const s = String(val).trim();
  const angle = s.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>/);
  if (angle && EMAIL_RE.test(angle[1])) return angle[1].toLowerCase();
  if (EMAIL_RE.test(s)) return s.toLowerCase();
  return '';
}

function parseEmailList(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/[,;]+/)
    .map(part => extractEmail(part))
    .filter(Boolean);
}

function normalizeSiteSender(candidate, domain, fallbackEmail) {
  const clean = extractEmail(candidate);
  if (!clean) return fallbackEmail;
  const parts = clean.split('@');
  if (parts.length !== 2 || parts[1] !== domain) return fallbackEmail;
  const local = parts[0].split('+')[0].replace(/[^a-z0-9._-]/gi, '').toLowerCase();
  if (!local || local === 'send' || local === 'outbox' || local === 'reply') {
    return fallbackEmail;
  }
  return `${local}@${domain}`;
}

function displayNameForSiteAddress(siteEmail, defaultName) {
  const local = (siteEmail.split('@')[0] || '').toLowerCase();
  if (local === 'privacy') return `${defaultName} Privacy`;
  if (local === 'legal') return `${defaultName} Legal`;
  if (local === 'press') return `${defaultName} Press`;
  return defaultName;
}

function stripThreadTagsFromSubject(subj) {
  return String(subj || '')
    .replace(/\s*\[#t_[0-9a-f]{12,20}\]/gi, '')
    .replace(/^\[Sent ✓\]\s*/i, '')
    .replace(/\s*→\s*[^\s@]+@[^\s@]+$/i, '')
    .trim();
}

function isVerifiedOwnerMessage(message, ownerGmail) {
  const owner = ownerGmail.toLowerCase();
  const [ownerLocal, ownerDomain] = owner.split('@');
  const envFrom = (message.from || '').trim().toLowerCase();
  const matchesOwnerEnvelope =
    envFrom === owner ||
    (envFrom.startsWith(`${ownerLocal}+`) && envFrom.endsWith(`@${ownerDomain}`));

  if (!matchesOwnerEnvelope) return false;

  const authResults = (
    (message.headers.get('authentication-results') || '') +
    ' ' +
    (message.headers.get('arc-authentication-results') || '')
  ).toLowerCase();

  if (authResults.trim()) {
    const hasPass = authResults.includes('dkim=pass') || authResults.includes('spf=pass');
    const hasGoogle = authResults.includes('gmail.com') || authResults.includes('google.com');
    return hasPass && hasGoogle;
  }
  return true;
}

function mapAttachments(parsedAttachments = [], maxTotalBytes = 9 * 1024 * 1024) {
  const out = [];
  let total = 0;
  for (const att of parsedAttachments) {
    if (!att || !att.content) continue;
    const size = att.content.byteLength || att.content.length || 0;
    if (size === 0 || total + size > maxTotalBytes) continue;
    total += size;
    const filename = (att.filename || 'attachment.bin').replace(/[\r\n"]/g, '_');
    const type = att.mimeType || 'application/octet-stream';
    if (att.disposition === 'inline' && att.contentId) {
      out.push({
        disposition: 'inline',
        contentId: String(att.contentId).replace(/^[<>]+|[<>]+$/g, ''),
        filename,
        type,
        content: att.content
      });
    } else {
      out.push({
        disposition: 'attachment',
        filename,
        type,
        content: att.content
      });
    }
  }
  return out;
}

async function upsertThread(db, { externalEmail, externalName, siteEmail, lastMessageId, subject }) {
  const now = new Date().toISOString();
  const cleanExt = externalEmail.toLowerCase();
  const cleanSite = siteEmail.toLowerCase();

  if (db) {
    try {
      const existing = await db
        .prepare(
          `SELECT token FROM email_threads
           WHERE external_email = ?1 AND site_email = ?2
           ORDER BY updated_at DESC LIMIT 1`
        )
        .bind(cleanExt, cleanSite)
        .first();

      if (existing?.token) {
        await db
          .prepare(
            `UPDATE email_threads
             SET external_name = CASE WHEN ?1 != '' THEN ?1 ELSE external_name END,
                 last_message_id = CASE WHEN ?2 != '' THEN ?2 ELSE last_message_id END,
                 subject = CASE WHEN ?3 != '' THEN ?3 ELSE subject END,
                 updated_at = ?4
             WHERE token = ?5`
          )
          .bind(externalName || '', lastMessageId || '', subject || '', now, existing.token)
          .run();
        return existing.token;
      }

      const token = randomToken();
      await db
        .prepare(
          `INSERT INTO email_threads
            (token, external_email, external_name, site_email, last_message_id, subject, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
        )
        .bind(
          token,
          cleanExt,
          externalName || '',
          cleanSite,
          lastMessageId || '',
          subject || '',
          now,
          now
        )
        .run();
      return token;
    } catch (err) {
      console.error('[HM-EMAIL-DB-WARN]', err?.message || String(err));
    }
  }
  return '';
}

async function lookupThread(db, token) {
  if (!db || !token) return null;
  try {
    return await db
      .prepare(`SELECT * FROM email_threads WHERE token = ?1 LIMIT 1`)
      .bind(token.toLowerCase())
      .first();
  } catch (err) {
    console.error('[HM-EMAIL-DB-LOOKUP-ERR]', err?.message || String(err));
    return null;
  }
}

function stripBridgeBannerFromReplyText(text) {
  if (!text) return '';
  return String(text)
    .replace(/--- HolidayMaximizer Inbound Email ---[\s\S]*?--------------------------------------\r?\n?/g, '')
    .replace(/^[>\s]*--- HolidayMaximizer Inbound Email ---[\s\S]*?--------------------------------------\r?\n?/gm, '')
    .trim();
}

function stripBridgeBannerFromReplyHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<div[^>]*data-hm-bridge-banner="1"[\s\S]*?<\/div>/gi, '')
    .trim();
}

function extractReplyToken(rawSubject, rawText, rawHtml, localPart) {
  if (localPart.startsWith('reply+t_')) {
    return localPart.slice('reply+'.length).trim().toLowerCase();
  }
  const subjMatch = String(rawSubject || '').match(TOKEN_RE);
  if (subjMatch) return subjMatch[1].toLowerCase();
  const textMatch = String(rawText || '').match(BODY_TOKEN_RE) || String(rawText || '').match(TOKEN_RE);
  if (textMatch) return textMatch[1].toLowerCase();
  const htmlMatch = String(rawHtml || '').match(BODY_TOKEN_RE) || String(rawHtml || '').match(TOKEN_RE);
  if (htmlMatch) return htmlMatch[1].toLowerCase();
  return '';
}

function parseOutboundDirective(rawSubject, rawText, rawHtml, siteDomain, defaultFromEmail) {
  let subject = stripThreadTagsFromSubject(rawSubject);
  let text = String(rawText || '').trim();
  let html = String(rawHtml || '').trim();
  let toList = [];
  let ccList = [];
  let fromSite = defaultFromEmail;

  // Format 1: Subject has "recipient@example.com | Real Subject"
  const pipeIdx = subject.indexOf('|');
  if (pipeIdx > 0) {
    const left = subject.slice(0, pipeIdx).trim();
    const right = subject.slice(pipeIdx + 1).trim();
    const candidates = parseEmailList(left);
    if (candidates.length > 0) {
      toList = candidates;
      subject = right || '(no subject)';
    }
  }

  // Format 2: Top lines of plain text body start with To: / From: / Cc: / Subject:
  const sourceText = text || stripHtml(html);
  const lines = sourceText.split(/\r?\n/);
  let consumedLines = 0;
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const line = lines[i].trim();
    if (!line) {
      if (consumedLines > 0) {
        consumedLines = i + 1;
      }
      break;
    }
    const m = line.match(/^(to|cc|from|as|subject)\s*:\s*(.+)$/i);
    if (!m) break;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'to') {
      const parsedTo = parseEmailList(val);
      if (parsedTo.length) toList = parsedTo;
      consumedLines = i + 1;
    } else if (key === 'cc') {
      ccList = parseEmailList(val);
      consumedLines = i + 1;
    } else if (key === 'from' || key === 'as') {
      fromSite = normalizeSiteSender(
        val.includes('@') ? val : `${val}@${siteDomain}`,
        siteDomain,
        defaultFromEmail
      );
      consumedLines = i + 1;
    } else if (key === 'subject') {
      subject = stripThreadTagsFromSubject(val);
      consumedLines = i + 1;
    }
  }

  if (consumedLines > 0) {
    text = lines.slice(consumedLines).join('\n').trim();
    if (html) {
      for (let i = 0; i < consumedLines; i++) {
        const rawLine = lines[i].trim();
        if (!rawLine) continue;
        const escapedLine = escHtml(rawLine);
        html = html.replace(rawLine, '').replace(escapedLine, '');
      }
      html = html.replace(/^(?:\s*<(?:div|p|br)[^>]*>\s*(?:<\/(?:div|p)>)?)+/i, '').trim();
    }
  }

  if (!text && html) text = stripHtml(html);
  if (!html && text) html = textToHtml(text);

  return {
    toList,
    ccList,
    fromSite,
    subject: subject || '(no subject)',
    text: text || ' ',
    html: html || textToHtml(text || ' ')
  };
}

async function sendWithAttachmentFallback(emailBinding, payload) {
  try {
    return await emailBinding.send(payload);
  } catch (err) {
    if (payload.attachments && payload.attachments.length > 0) {
      console.warn('[HM-EMAIL-ATT-FALLBACK]', err?.message || String(err));
      const note = `\n\n[Note: ${payload.attachments.length} attachment(s) omitted due to format/size limits: ${payload.attachments.map(a => a.filename).join(', ')}]`;
      const fallbackPayload = {
        ...payload,
        text: (payload.text || '') + note,
        html: (payload.html || '') + `<p style="font-size:12px;color:#64748b">${escHtml(note)}</p>`
      };
      delete fallbackPayload.attachments;
      return await emailBinding.send(fallbackPayload);
    }
    throw err;
  }
}

export default {
  async email(message, env) {
    const ownerGmail = (env.OWNER_GMAIL || 'victory.author@gmail.com').toLowerCase();
    const siteDomain = (env.SITE_DOMAIN || 'holidaymaximizer.com').toLowerCase();
    const defaultFromEmail = (env.DEFAULT_FROM_EMAIL || `contact@${siteDomain}`).toLowerCase();
    const defaultFromName = env.DEFAULT_FROM_NAME || 'HolidayMaximizer';

    if (message.headers.get('x-hm-bridge')) {
      return;
    }

    const rcptTo = (message.to || '').trim().toLowerCase();
    const localPart = rcptTo.split('@')[0] || 'contact';
    const isReplyRoute = localPart === 'reply' || localPart.startsWith('reply+');
    const isSendAlias = localPart === 'send' || localPart === 'outbox';
    const isOutboundOnlyAddress = isReplyRoute || isSendAlias;
    const isOwner = isVerifiedOwnerMessage(message, ownerGmail);

    if (isOutboundOnlyAddress && !isOwner) {
      message.setReject('550 5.7.1 Unauthorized outbound relay address');
      return;
    }

    if (!isOutboundOnlyAddress && !isOwner && message.rawSize > 14 * 1024 * 1024) {
      await message.forward(ownerGmail);
      return;
    }

    const rawBuf = await new Response(message.raw).arrayBuffer();
    const parsed = await PostalMime.parse(rawBuf);
    const attachments = mapAttachments(parsed.attachments);
    const rawSubject = parsed.subject || message.headers.get('subject') || '';

    // =========================================================================
    // 1. OUTBOUND SENDING FROM victory.author@gmail.com -> EXTERNAL RECIPIENT
    // =========================================================================
    if (isOwner) {
      // 1A. Seamless Gmail 1-Click Reply (to:reply@holidaymaximizer.com with [#t_xxxx])
      const replyToken = isReplyRoute
        ? extractReplyToken(rawSubject, parsed.text || '', parsed.html || '', localPart)
        : '';

      if (isReplyRoute) {
        const thread = replyToken ? await lookupThread(env.DB, replyToken) : null;
        if (!thread || !thread.external_email) {
          // Also check if owner typed an explicit "recipient@domain.com | Subject" or "To: recipient@domain.com" to reply@
          const fallbackDirective = parseOutboundDirective(
            rawSubject,
            parsed.text || '',
            parsed.html || '',
            siteDomain,
            defaultFromEmail
          );
          if (fallbackDirective.toList.length === 0) {
            await env.EMAIL.send({
              from: { name: `${defaultFromName} Outbox`, email: defaultFromEmail },
              to: ownerGmail,
              subject: `[Delivery Error] Could not match reply thread`,
              headers: { 'X-HM-Bridge': 'error-v1' },
              text: `No thread token [#t_...] was found in your reply. To compose an email directly, send to send@${siteDomain} with Subject "recipient@domain.com | Your Subject".`,
              html: `<p>No thread token <code>[#t_...]</code> was found in your reply. To compose an email directly, send to <code>send@${escHtml(siteDomain)}</code> with Subject <code>recipient@domain.com | Your Subject</code>.</p>`
            });
            return;
          }
          // Fall through to 1B using fallbackDirective!
        } else {
          const siteEmail = normalizeSiteSender(thread.site_email, siteDomain, defaultFromEmail);
          const fromName = displayNameForSiteAddress(siteEmail, defaultFromName);
          const cleanText = stripBridgeBannerFromReplyText(parsed.text || stripHtml(parsed.html || ''));
          const cleanHtml = parsed.html
            ? stripBridgeBannerFromReplyHtml(parsed.html)
            : textToHtml(cleanText || ' ');
          const baseCleanSubj = stripThreadTagsFromSubject(rawSubject) || thread.subject || 'HolidayMaximizer';
          const cleanSubject = /^re:/i.test(baseCleanSubj) ? baseCleanSubj : `Re: ${baseCleanSubj}`;

          const customHeaders = {};
          if (thread.last_message_id) {
            customHeaders['In-Reply-To'] = thread.last_message_id;
            customHeaders['References'] = thread.last_message_id;
          }

          await sendWithAttachmentFallback(env.EMAIL, {
            from: { name: fromName, email: siteEmail },
            to: thread.external_name
              ? { name: thread.external_name, email: thread.external_email }
              : thread.external_email,
            replyTo: { name: fromName, email: siteEmail },
            subject: cleanSubject,
            text: cleanText || ' ',
            html: cleanHtml || textToHtml(cleanText || ' '),
            ...(Object.keys(customHeaders).length ? { headers: customHeaders } : {}),
            ...(attachments.length ? { attachments } : {})
          });

          await upsertThread(env.DB, {
            externalEmail: thread.external_email,
            externalName: thread.external_name || '',
            siteEmail,
            lastMessageId: thread.last_message_id || '',
            subject: cleanSubject
          });

          await env.EMAIL.send({
            from: { name: `${defaultFromName} Outbox`, email: siteEmail },
            to: ownerGmail,
            replyTo: { name: `${thread.external_name || thread.external_email} (reply as ${siteEmail})`, email: `reply@${siteDomain}` },
            subject: `[Sent ✓] ${cleanSubject} → ${thread.external_email} [#${replyToken}]`,
            headers: { 'X-HM-Bridge': 'receipt-v1' },
            text: `Reply delivered from ${siteEmail} to ${thread.external_email} (Cloudflare DKIM/DMARC signed).\nThread-ID: ${replyToken}`,
            html: `<p style="font-family:system-ui,sans-serif;font-size:13px;color:#14532d;background:#dcfce7;padding:10px 14px;border-radius:8px"><strong>✓ Reply sent as ${escHtml(siteEmail)}</strong> to <strong>${escHtml(thread.external_email)}</strong> (Cloudflare DKIM &amp; DMARC signed).<br/><span style="font-size:11px;color:#166534">Thread-ID: ${escHtml(replyToken)}</span></p>`
          });
          return;
        }
      }

      // 1B. Compose a new outbound email via send@holidaymaximizer.com (or outbox@ / directive on contact@)
      const directive = parseOutboundDirective(
        rawSubject,
        parsed.text || '',
        parsed.html || '',
        siteDomain,
        defaultFromEmail
      );

      if (directive.toList.length > 0) {
        const fromName = displayNameForSiteAddress(directive.fromSite, defaultFromName);
        await sendWithAttachmentFallback(env.EMAIL, {
          from: { name: fromName, email: directive.fromSite },
          to: directive.toList,
          ...(directive.ccList.length ? { cc: directive.ccList } : {}),
          replyTo: { name: fromName, email: directive.fromSite },
          subject: directive.subject,
          text: directive.text,
          html: directive.html,
          ...(attachments.length ? { attachments } : {})
        });

        const token = await upsertThread(env.DB, {
          externalEmail: directive.toList[0],
          externalName: '',
          siteEmail: directive.fromSite,
          lastMessageId: '',
          subject: directive.subject
        });

        await env.EMAIL.send({
          from: { name: `${defaultFromName} Outbox`, email: directive.fromSite },
          to: ownerGmail,
          ...(token ? { replyTo: { name: `${directive.toList[0]} (reply as ${directive.fromSite})`, email: `reply@${siteDomain}` } } : {}),
          subject: `[Sent ✓] ${directive.subject} → ${directive.toList.join(', ')}${token ? ` [#${token}]` : ''}`,
          headers: { 'X-HM-Bridge': 'receipt-v1' },
          text:
            `Delivered from ${directive.fromSite} to ${directive.toList.join(', ')} (DKIM/DMARC signed).\n` +
            (token ? `Thread-ID: ${token}\nReply to this message to follow up directly as ${directive.fromSite}.` : ''),
          html:
            `<p style="font-family:system-ui,sans-serif;font-size:13px;color:#14532d;background:#dcfce7;padding:10px 14px;border-radius:8px">` +
            `<strong>✓ Sent as ${escHtml(directive.fromSite)}</strong> to <strong>${escHtml(directive.toList.join(', '))}</strong>` +
            `${directive.ccList.length ? ` (CC: ${escHtml(directive.ccList.join(', '))})` : ''}.` +
            (token ? `<br/>Reply to this confirmation any time to follow up as <code>${escHtml(directive.fromSite)}</code>. <span style="font-size:11px;color:#166534">Thread-ID: ${escHtml(token)}</span>` : '') +
            `</p>`
        });
        return;
      }

      if (isSendAlias) {
        await env.EMAIL.send({
          from: { name: `${defaultFromName} Outbox`, email: defaultFromEmail },
          to: ownerGmail,
          subject: `How to send an email as @${siteDomain} from Gmail`,
          headers: { 'X-HM-Bridge': 'help-v1' },
          text:
            `To send an email from ${defaultFromEmail} right from ${ownerGmail}, email send@${siteDomain} using either:\n\n` +
            `Option 1 (Subject pipe):\n` +
            `  To: send@${siteDomain}\n` +
            `  Subject: recipient@example.com | Your Subject Line\n\n` +
            `Option 2 (First line To:):\n` +
            `  To: send@${siteDomain}\n` +
            `  Subject: Your Subject Line\n` +
            `  Body line 1: To: recipient@example.com\n` +
            `  Body line 2 (optional): From: privacy@${siteDomain}\n\n` +
            `And whenever anyone emails *@${siteDomain}, simply click Reply in Gmail — your reply automatically goes out from @${siteDomain}!`,
          html:
            `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.55;color:#1e293b">` +
            `<h3 style="color:#173c2e;margin-top:0">Send as @${escHtml(siteDomain)} from Gmail</h3>` +
            `<p>Email <code>send@${escHtml(siteDomain)}</code> from <code>${escHtml(ownerGmail)}</code> using either format:</p>` +
            `<p><strong>Option 1 — Subject pipe:</strong><br/><code>Subject: recipient@example.com | Your Subject Line</code></p>` +
            `<p><strong>Option 2 — First line in body:</strong><br/><code>To: recipient@example.com</code><br/><code>From: contact@${escHtml(siteDomain)}</code> <em>(optional)</em></p>` +
            `<p>For incoming emails to <code>*@${escHtml(siteDomain)}</code>, just click <strong>Reply</strong> in Gmail — your reply is automatically sent as <code>@${escHtml(siteDomain)}</code>!</p>` +
            `</div>`
        });
        return;
      }
    }

    // =========================================================================
    // 2. INBOUND RECEIVING: EXTERNAL SENDER -> *@holidaymaximizer.com -> GMAIL
    // =========================================================================
    const siteEmail = normalizeSiteSender(rcptTo, siteDomain, defaultFromEmail);
    const parsedFromAddr = extractEmail(parsed.from?.address) || extractEmail(message.from);
    const parsedReplyAddr =
      extractEmail(parsed.replyTo?.[0]?.address) ||
      extractEmail(message.headers.get('reply-to')) ||
      parsedFromAddr;
    const senderName = (parsed.from?.name || parsedFromAddr || 'External Sender').trim();
    const origSubject = stripThreadTagsFromSubject(rawSubject) || '(no subject)';
    const origMessageId = (parsed.messageId || message.headers.get('message-id') || '').trim();

    let token = '';
    if (parsedReplyAddr) {
      token = await upsertThread(env.DB, {
        externalEmail: parsedReplyAddr,
        externalName: senderName,
        siteEmail,
        lastMessageId: origMessageId,
        subject: origSubject
      });
    }

    const replyToHeader =
      token && parsedReplyAddr
        ? { name: `${senderName} (reply as ${siteEmail})`, email: `reply@${siteDomain}` }
        : parsedReplyAddr || siteEmail;

    const taggedSubject = token ? `${origSubject} [#${token}]` : origSubject;

    const textHeader =
      `--- HolidayMaximizer Inbound Email ---\n` +
      `From: ${senderName}${parsedFromAddr ? ` <${parsedFromAddr}>` : ''}\n` +
      `To: ${rcptTo}\n` +
      (token ? `Thread-ID: ${token}\nReply in Gmail to respond directly as ${siteEmail}\n` : '') +
      `--------------------------------------\n\n`;

    const htmlBanner =
      `<div data-hm-bridge-banner="1" style="font-family:system-ui,-apple-system,sans-serif;font-size:12.5px;line-height:1.45;background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d;padding:10px 14px;border-radius:8px;margin-bottom:14px">` +
      `<strong>From:</strong> ${escHtml(senderName)}${parsedFromAddr ? ` &lt;<a href="mailto:${escHtml(parsedFromAddr)}" style="color:#15803d">${escHtml(parsedFromAddr)}</a>&gt;` : ''} · ` +
      `<strong>To:</strong> ${escHtml(rcptTo)}` +
      (token
        ? `<br/><span style="color:#166534">↩ Hit <strong>Reply</strong> in Gmail to answer directly as <code>${escHtml(siteEmail)}</code>. <small style="opacity:.75">(Thread-ID: ${escHtml(token)})</small></span>`
        : '') +
      `</div>`;

    const rawBodyText = parsed.text || stripHtml(parsed.html || '') || '(Empty message body)';
    const rawBodyHtml = parsed.html || textToHtml(rawBodyText);

    try {
      await sendWithAttachmentFallback(env.EMAIL, {
        from: {
          name: `${senderName} (via ${siteEmail.split('@')[0]})`,
          email: siteEmail
        },
        to: ownerGmail,
        replyTo: replyToHeader,
        subject: taggedSubject,
        headers: { 'X-HM-Bridge': 'inbound-v1' },
        text: textHeader + rawBodyText,
        html: htmlBanner + rawBodyHtml,
        ...(attachments.length ? { attachments } : {})
      });
    } catch (err) {
      console.error('[HM-INBOUND-PLAIN-FALLBACK]', err?.message || String(err));
      await env.EMAIL.send({
        from: { name: defaultFromName, email: defaultFromEmail },
        to: ownerGmail,
        replyTo: replyToHeader,
        subject: taggedSubject.slice(0, 180) || '(Inbound Email)',
        headers: { 'X-HM-Bridge': 'inbound-fallback-v1' },
        text: textHeader + rawBodyText.slice(0, 50000),
        html: htmlBanner + textToHtml(rawBodyText.slice(0, 50000))
      });
    }
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/internal/contact') {
      try {
        const body = await request.json();
        const ownerGmail = (env.OWNER_GMAIL || 'victory.author@gmail.com').toLowerCase();
        const siteDomain = (env.SITE_DOMAIN || 'holidaymaximizer.com').toLowerCase();
        const siteEmail = (env.DEFAULT_FROM_EMAIL || `contact@${siteDomain}`).toLowerCase();
        const senderName = String(body.name || 'Website Visitor').trim().slice(0, 80);
        const senderEmail = extractEmail(body.email);
        const subjectLine = stripThreadTagsFromSubject(body.subject || 'Website Contact Form Inquiry').slice(0, 140) || 'Website Contact Form Inquiry';
        const messageText = String(body.message || '').trim().slice(0, 6000);
        const pageRoute = String(body.route || '/contact/').trim().slice(0, 80);

        if (!senderEmail || !messageText) {
          return Response.json({ ok: false, error: 'invalid_fields' }, { status: 400 });
        }

        const token = await upsertThread(env.DB, {
          externalEmail: senderEmail,
          externalName: senderName,
          siteEmail,
          lastMessageId: '',
          subject: subjectLine
        });

        const taggedSubject = token
          ? `[HolidayMaximizer] ${subjectLine} [#${token}]`
          : `[HolidayMaximizer] ${subjectLine}`;

        const textBody =
          `--- HolidayMaximizer Inbound Email ---\n` +
          `Source: Website Contact Form (${pageRoute})\n` +
          `From: ${senderName} <${senderEmail}>\n` +
          `To: ${siteEmail}\n` +
          (token ? `Thread-ID: ${token}\nReply in Gmail to respond directly as ${siteEmail}\n` : '') +
          `--------------------------------------\n\n` +
          messageText;

        const htmlBody =
          `<div data-hm-bridge-banner="1" style="font-family:system-ui,-apple-system,sans-serif;font-size:12.5px;line-height:1.45;background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d;padding:10px 14px;border-radius:8px;margin-bottom:14px">` +
          `<strong>Website Contact Form (${escHtml(pageRoute)})</strong><br/>` +
          `<strong>From:</strong> ${escHtml(senderName)} &lt;<a href="mailto:${escHtml(senderEmail)}" style="color:#15803d">${escHtml(senderEmail)}</a>&gt; · <strong>To:</strong> ${escHtml(siteEmail)}` +
          (token ? `<br/><span style="color:#166534">↩ Hit <strong>Reply</strong> in Gmail to answer directly as <code>${escHtml(siteEmail)}</code>. <small style="opacity:.75">(Thread-ID: ${escHtml(token)})</small></span>` : '') +
          `</div>` +
          textToHtml(messageText);

        await env.EMAIL.send({
          from: { name: `${senderName} (Contact Form)`, email: siteEmail },
          to: ownerGmail,
          replyTo: token
            ? { name: `${senderName} (reply as ${siteEmail})`, email: `reply@${siteDomain}` }
            : senderEmail,
          subject: taggedSubject,
          headers: { 'X-HM-Bridge': 'contact-form-v1' },
          text: textBody,
          html: htmlBody
        });

        return Response.json({ ok: true });
      } catch (err) {
        console.error('[HM-CONTACT-ERR]', err?.message || String(err));
        return Response.json({ ok: false, error: 'send_failed' }, { status: 500 });
      }
    }

    return Response.json({
      ok: true,
      worker: 'holidaymaximizer-email-bridge',
      domain: env.SITE_DOMAIN || 'holidaymaximizer.com',
      status: 'active'
    });
  }
};
