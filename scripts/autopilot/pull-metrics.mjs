#!/usr/bin/env node
/**
 * HolidayMaximizer.com — Unified 100% API-Driven Telemetry & Search/Revenue Puller
 * Zero passwords, zero interactive 2FA:
 *  1) Cloudflare D1 human planner funnel (7d & 28d) via REST API or wrangler CLI
 *  2) Cloudflare GraphQL Edge Analytics (optional when CF_ZONE_ID + CLOUDFLARE_API_TOKEN set)
 *  3) Google Search Console Search Analytics API (via GSC_SERVICE_ACCOUNT_JSON RS256 JWT)
 *  4) Bing Webmaster API (via BING_API_KEY)
 *  5) Adsterra Publisher API v3 (via ADSTERRA_API_TOKEN filtered strictly to domain=6176073)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const D1_DB_ID = '35d7d143-dd9d-4593-90df-2509807f7d18';
const D1_DB_NAME = 'holidaymaximizer-telemetry';
const ADSTERRA_DOMAIN_ID = 6176073;

function isoDaysAgo(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function queryD1Sql(sql) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || '3f4f6856ae5c5bc1156d57bcdc65118c';
  const apiToken = process.env.CLOUDFLARE_API_TOKEN || '';

  if (apiToken) {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${D1_DB_ID}/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ sql })
      }
    );
    if (!res.ok) throw new Error(`Cloudflare D1 REST HTTP ${res.status}`);
    const json = await res.json();
    return json?.result?.[0]?.results || [];
  }

  // Local Wrangler OAuth fallback
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const { stdout } = await execFileAsync(
    cmd,
    ['wrangler', 'd1', 'execute', D1_DB_NAME, '--remote', '--json', '--command', sql],
    { cwd: ROOT, shell: process.platform === 'win32', timeout: 30000 }
  );
  const parsed = JSON.parse(stdout);
  return parsed?.[0]?.results || [];
}

async function pullD1Telemetry() {
  try {
    const d7 = isoDaysAgo(7);
    const d28 = isoDaysAgo(28);
    const [funnel7d, funnel28d, topCountries28d, topRoutes28d] = await Promise.all([
      queryD1Sql(`SELECT event_type, SUM(total_count) AS total FROM telemetry_daily WHERE event_date >= '${d7}' GROUP BY event_type ORDER BY total DESC;`),
      queryD1Sql(`SELECT event_type, SUM(total_count) AS total FROM telemetry_daily WHERE event_date >= '${d28}' GROUP BY event_type ORDER BY total DESC;`),
      queryD1Sql(`SELECT country_selected, event_type, SUM(total_count) AS total FROM telemetry_daily WHERE event_date >= '${d28}' AND country_selected != '' GROUP BY country_selected, event_type ORDER BY total DESC LIMIT 60;`),
      queryD1Sql(`SELECT route, event_type, SUM(total_count) AS total FROM telemetry_daily WHERE event_date >= '${d28}' GROUP BY route, event_type ORDER BY total DESC LIMIT 40;`)
    ]);
    return { status: 'ok', funnel7d, funnel28d, topCountries28d, topRoutes28d };
  } catch (err) {
    return { status: 'error', error: err.message };
  }
}

async function pullCloudflareEdge() {
  const token = process.env.CLOUDFLARE_API_TOKEN || '';
  const zoneId = process.env.CLOUDFLARE_ZONE_ID || '';
  if (!token || !zoneId) {
    return { status: 'unconfigured', note: 'Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID for GraphQL zone analytics.' };
  }
  try {
    const query = `query ($zoneTag: string!, $since: Date!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          httpRequests1dGroups(limit: 28, filter: { date_geq: $since }) {
            dimensions { date }
            sum { requests pageViews }
            uniq { uniques }
          }
        }
      }
    }`;
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { zoneTag: zoneId, since: isoDaysAgo(28) } })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { status: 'ok', days: data?.data?.viewer?.zones?.[0]?.httpRequests1dGroups || [] };
  } catch (err) {
    return { status: 'error', error: err.message };
  }
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleServiceAccountToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claim = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  };
  const unsigned = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(claim))}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = signer.sign(sa.private_key, 'base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  if (!res.ok) throw new Error(`Google OAuth token HTTP ${res.status}: ${await res.text()}`);
  const tok = await res.json();
  return tok.access_token;
}

async function pullGscAnalytics() {
  const raw = process.env.GSC_SERVICE_ACCOUNT_JSON || '';
  if (!raw) {
    return { status: 'unconfigured', note: 'Set GSC_SERVICE_ACCOUNT_JSON secret to enable zero-2FA Google Search Console Search Analytics API.' };
  }
  try {
    const sa = JSON.parse(raw);
    const accessToken = await getGoogleServiceAccountToken(sa);
    const startDate = isoDaysAgo(28);
    const endDate = isoDaysAgo(2);

    for (const prop of ['sc-domain:holidaymaximizer.com', 'https://holidaymaximizer.com/']) {
      const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(prop)}/searchAnalytics/query`;
      const queryDim = async (dimensions, rowLimit = 50) => {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ startDate, endDate, dimensions, rowLimit })
        });
        if (!r.ok) return null;
        return r.json();
      };

      const pagesRes = await queryDim(['page'], 100);
      if (pagesRes) {
        const queriesRes = await queryDim(['query'], 100);
        const pageQueryRes = await queryDim(['page', 'query'], 150);
        return {
          status: 'ok',
          property: prop,
          serviceAccountEmail: sa.client_email,
          window: { startDate, endDate },
          pages: pagesRes.rows || [],
          queries: queriesRes?.rows || [],
          pageQueries: pageQueryRes?.rows || []
        };
      }
    }
    return {
      status: 'permission_pending',
      serviceAccountEmail: sa.client_email,
      note: 'Ensure the Service Account email is added under GSC Settings -> Users and permissions.'
    };
  } catch (err) {
    return { status: 'error', error: err.message };
  }
}

async function pullBingAnalytics() {
  const key = process.env.BING_API_KEY || '';
  if (!key) {
    return { status: 'unconfigured', note: 'Set BING_API_KEY secret to pull Bing Webmaster query/page stats.' };
  }
  try {
    const siteUrl = encodeURIComponent('https://holidaymaximizer.com/');
    const res = await fetch(`https://ssl.bing.com/webmaster/api.svc/json/GetQueryStats?siteUrl=${siteUrl}&apikey=${encodeURIComponent(key)}`);
    if (!res.ok) throw new Error(`Bing HTTP ${res.status}`);
    const data = await res.json();
    return { status: 'ok', queries: (data?.d || []).slice(0, 50) };
  } catch (err) {
    return { status: 'error', error: err.message };
  }
}

async function pullAdsterraStats() {
  const token = process.env.ADSTERRA_API_TOKEN || '';
  if (!token) {
    return { status: 'unconfigured', domainId: ADSTERRA_DOMAIN_ID, note: 'Set ADSTERRA_API_TOKEN secret for live Adsterra v3 revenue/CPM stats.' };
  }
  try {
    const start = isoDaysAgo(28);
    const finish = isoDaysAgo(0);
    const url = `https://api3.adsterratools.com/publisher/stats.json?domain=${ADSTERRA_DOMAIN_ID}&start_date=${start}&finish_date=${finish}&group_by[]=placement&group_by[]=country`;
    const res = await fetch(url, { headers: { 'X-API-Key': token, Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Adsterra API HTTP ${res.status}`);
    const data = await res.json();
    return { status: 'ok', domainId: ADSTERRA_DOMAIN_ID, window: { start, finish }, items: data?.items || [] };
  } catch (err) {
    return { status: 'error', domainId: ADSTERRA_DOMAIN_ID, error: err.message };
  }
}

async function main() {
  const [d1, cloudflareEdge, gsc, bing, adsterra] = await Promise.all([
    pullD1Telemetry(),
    pullCloudflareEdge(),
    pullGscAnalytics(),
    pullBingAnalytics(),
    pullAdsterraStats()
  ]);

  const snapshot = {
    pulledAt: new Date().toISOString(),
    d1,
    cloudflareEdge,
    gsc,
    bing,
    adsterra
  };

  const reportsDir = path.join(ROOT, 'reports');
  await fs.mkdir(reportsDir, { recursive: true });
  const outPath = path.join(reportsDir, 'telemetry-latest.json');
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2));
  console.log(`Saved unified telemetry snapshot to ${outPath}`);
  console.log(JSON.stringify({
    d1Status: d1.status,
    gscStatus: gsc.status,
    bingStatus: bing.status,
    adsterraStatus: adsterra.status
  }));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
