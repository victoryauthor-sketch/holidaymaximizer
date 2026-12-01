#!/usr/bin/env node
/**
 * HolidayMaximizer.com — Weekly Data-Driven SEO & Conversion Optimizer
 * Strictly uses ONLY $0.00 Free-Tier Gemini Developer API models via the current Interactions API:
 *   gemini-4-hydrogen -> gemini-3.8-flash -> gemini-3.5-flash-lite
 *   (<= 5 API calls per weekly run; paid-only models strictly forbidden!)
 * Includes deterministic --local-cli fallback if EEA free-tier quota is 0 or GEMINI_API_KEY is unset.
 * Never invents statutory holiday dates; only writes validated JSON into src/config/seo-overrides.json.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const FREE_TIER_MODEL_CASCADE = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
];

const FORBIDDEN_PAID_MODELS = new Set([
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.1-pro-preview'
]);

const MAX_CALLS_PER_RUN = 5;
let apiCallsUsed = 0;

async function callFreeTierGeminiJson(prompt, schema) {
  if (process.argv.includes('--local-cli')) return null;
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey || apiCallsUsed >= MAX_CALLS_PER_RUN) return null;

  // Prefer official @google/genai SDK if installed, falling back cleanly to v1 Interactions REST endpoint
  let sdkClient = null;
  try {
    const mod = await import('@google/genai');
    if (mod?.GoogleGenAI) {
      sdkClient = new mod.GoogleGenAI({ apiKey });
    }
  } catch (_) {}

  for (const model of FREE_TIER_MODEL_CASCADE) {
    if (FORBIDDEN_PAID_MODELS.has(model)) {
      throw new Error(`Security policy violation: forbidden paid model ${model}`);
    }
    try {
      apiCallsUsed++;
      if (sdkClient) {
        const res = await sdkClient.interactions.create({
          model,
          input: prompt,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema
          }
        });
        if (res?.output_text) {
          return { model, data: JSON.parse(res.output_text) };
        }
      } else {
        const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            model,
            input: prompt,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema
            }
          })
        });
        if (res.ok) {
          const json = await res.json();
          const text = json?.output_text || json?.outputs?.[0]?.text || '';
          if (text) return { model, data: JSON.parse(text) };
        }
      }
    } catch (err) {
      console.warn(`[ai-optimizer] Model ${model} unavailable or quota reached (${err.message}); trying next free-tier fallback...`);
    }
    if (apiCallsUsed >= MAX_CALLS_PER_RUN) break;
  }
  return null;
}

function normalizePathFromUrl(fullUrl) {
  try {
    return new URL(fullUrl).pathname;
  } catch {
    return null;
  }
}

async function main() {
  const telemetryPath = path.join(ROOT, 'reports', 'telemetry-latest.json');
  const overridesPath = path.join(ROOT, 'src', 'config', 'seo-overrides.json');
  const holidaysPath = path.join(ROOT, 'data', 'holidays-v13.json');

  let telemetry = {};
  try {
    telemetry = JSON.parse(await fs.readFile(telemetryPath, 'utf8'));
  } catch {
    console.log('[ai-optimizer] No telemetry-latest.json found; skipping changes.');
    return;
  }

  let overrides = { updatedAt: new Date().toISOString().slice(0, 10), pages: {}, promotedCountries: [] };
  try {
    overrides = JSON.parse(await fs.readFile(overridesPath, 'utf8'));
  } catch (_) {}

  const verifiedHolidays = JSON.parse(await fs.readFile(holidaysPath, 'utf8'));
  const gscPages = telemetry?.gsc?.pages || [];
  const gscPageQueries = telemetry?.gsc?.pageQueries || [];

  // Rule 1: Identify pages with >= 15 impressions and CTR < 3% (0.03)
  const lowCtrPages = gscPages
    .filter(r => (r.impressions || 0) >= 15 && (r.ctr || 0) < 0.03)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 3);

  // Rule 2: Striking-distance pages (average position 6.0 .. 28.0)
  const strikingPages = gscPages
    .filter(r => (r.position || 99) >= 6 && (r.position || 99) <= 28 && (r.impressions || 0) >= 5)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 3);

  const actionsTaken = [];

  for (const row of lowCtrPages) {
    const pageUrl = row.keys?.[0] || '';
    const relPath = normalizePathFromUrl(pageUrl);
    if (!relPath) continue;

    const topQueries = gscPageQueries
      .filter(pq => pq.keys?.[0] === pageUrl)
      .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
      .slice(0, 5)
      .map(pq => pq.keys?.[1]);

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'SEO title <= 60 characters' },
        description: { type: 'string', description: 'Meta description <= 155 characters' }
      },
      required: ['title', 'description']
    };

    const prompt = `You are optimizing CTR for https://holidaymaximizer.com${relPath}.
Current impressions: ${row.impressions}, CTR: ${(row.ctr * 100).toFixed(2)}%, Position: ${row.position?.toFixed(1)}.
Top search queries triggering impressions: ${JSON.stringify(topQueries)}.
Write a factual, high-CTR <title> (strictly <= 60 chars) and <meta description> (strictly <= 155 chars) matching the page's language and exact 2027 holiday leave calculator intent. Never invent holiday counts or fake numbers.`;

    const aiRes = await callFreeTierGeminiJson(prompt, schema);
    if (aiRes?.data?.title && aiRes?.data?.description) {
      const cleanTitle = String(aiRes.data.title).trim().slice(0, 60);
      const cleanDesc = String(aiRes.data.description).trim().slice(0, 155);
      if (cleanTitle.length >= 20 && cleanDesc.length >= 50) {
        overrides.pages[relPath] = {
          ...(overrides.pages[relPath] || {}),
          title: cleanTitle,
          description: cleanDesc
        };
        actionsTaken.push(`Updated title/meta on ${relPath} via ${aiRes.model}`);
      }
    }
  }

  for (const row of strikingPages) {
    const pageUrl = row.keys?.[0] || '';
    const relPath = normalizePathFromUrl(pageUrl);
    if (!relPath || !relPath.startsWith('/country/')) continue;
    const cc = relPath.split('/')[2]?.toUpperCase();
    const hol2027 = verifiedHolidays.holidays?.[cc]?.['2027'];
    if (!hol2027) continue;

    const matchingQueries = gscPageQueries
      .filter(pq => pq.keys?.[0] === pageUrl)
      .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
      .slice(0, 3)
      .map(pq => pq.keys?.[1]);

    if (!matchingQueries.length) continue;

    const schema = {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Natural FAQ question matching query' },
        a: { type: 'string', description: 'Concise factual answer grounded strictly in the provided holiday list' }
      },
      required: ['q', 'a']
    };

    const prompt = `Create 1 factual FAQ item for ${pageUrl} targeting search query "${matchingQueries[0]}".
Use ONLY these verified 2027 public holidays: ${JSON.stringify(hol2027)}. Never invent dates.`;

    const aiRes = await callFreeTierGeminiJson(prompt, schema);
    if (aiRes?.data?.q && aiRes?.data?.a) {
      const existing = overrides.pages[relPath]?.extraFaqs || [];
      if (existing.length < 3 && !existing.some(x => x.q === aiRes.data.q)) {
        overrides.pages[relPath] = {
          ...(overrides.pages[relPath] || {}),
          extraFaqs: [...existing, { q: String(aiRes.data.q).trim(), a: String(aiRes.data.a).trim() }]
        };
        actionsTaken.push(`Added verified query FAQ on ${relPath} via ${aiRes.model}`);
      }
    }
  }

  // Annual quarter rollover hygiene note
  const now = new Date();
  overrides.activeSeasonalFocusYear = now.getUTCMonth() >= 9 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  overrides.updatedAt = now.toISOString().slice(0, 10);

  await fs.writeFile(overridesPath, JSON.stringify(overrides, null, 2));
  console.log(JSON.stringify({
    mode: process.argv.includes('--local-cli') ? 'local-cli' : 'free-tier-api',
    apiCallsUsed,
    lowCtrCandidates: lowCtrPages.length,
    strikingCandidates: strikingPages.length,
    actionsTaken
  }, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
