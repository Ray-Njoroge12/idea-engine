import http from 'node:http';

// This is the ONLY place ANTHROPIC_API_KEY is ever read. The browser never
// sees it — the original demo called api.anthropic.com directly from the
// client with no auth header, which only "worked" inside Claude.ai's own
// Artifact sandbox (which intercepts that specific call). Deployed anywhere
// else, that pattern either fails outright or forces you to leak the key
// into client-side code. This server exists to fix exactly that.

const PORT = process.env.PORT || 8787;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

if (!ANTHROPIC_API_KEY) {
  console.error('Missing ANTHROPIC_API_KEY. Copy .env.example to .env and add your key.');
  process.exit(1);
}

function extractJSON(text) {
  const cleaned = String(text).replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found in model response');
  return JSON.parse(cleaned.slice(start, end + 1));
}

/**
 * Real Anthropic Messages API call — verified against the current API spec:
 * requires x-api-key + anthropic-version headers (the original demo had
 * neither, which is why it only worked inside Claude.ai's sandbox).
 */
async function callClaude(prompt, useSearch) {
  const body = {
    model: MODEL,
    max_tokens: 1200,
    messages: [{ role: 'user', content: prompt }],
  };
  if (useSearch) {
    body.tools = [{ type: 'web_search_20250305', name: 'web_search' }];
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic API request failed: ${res.status} ${errText}`);
  }

  const data = await res.json();
  const text = (data.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n');

  if (!text) throw new Error('Empty response from model');
  return text;
}

function buildGeneratePrompt(sector) {
  return `You are a strict, skeptical startup analyst. Generate exactly 5 distinct, concrete startup problem candidates related to: "${sector}"

Rules:
- Be realistic, not optimistic. Assume a skeptical investor will fact-check everything you say.
- Every text field under 16 words.
- For each candidate, judge two lenses: (1) Solo-Buildability - could 1-2 people ship a v1 without raising capital or a big team, (2) Global Portability - can it be sold and delivered remotely, with no per-country licensing or in-person presence required.
- Score 1-5 on market_size, why_now, tractability, whitespace. Be conservative on whitespace specifically - assume real competitors likely already exist even if you cannot name them precisely yet.

Return ONLY this JSON. No markdown fences. No text before or after it.
{"candidates":[{"title":"","what_unsolved":"","who_it_hits":"","why_unsolved":"","opportunity_angle":"","market_size":0,"why_now":0,"tractability":0,"whitespace":0,"solo_fit":"Good","global_fit":"Good","fit_reason":""}]}`;
}

function buildVerifyPrompt(candidate) {
  return `You are a strict, skeptical startup investor doing due diligence on ONE idea for a solo founder targeting a global market.

IDEA: ${candidate.title}
Problem: ${candidate.what_unsolved}
Claimed underserved segment: ${candidate.who_it_hits}
Opportunity angle: ${candidate.opportunity_angle}

Do exactly ONE web search: a specific real competitor name plus the exact segment this idea claims is underserved - not a generic category search. Judge honestly, from what you actually find, whether that segment is really underserved.

Then output ONLY this JSON. No markdown fences, no text before or after it, total under 130 words:
{"key_finding":"","whitespace_revised":0,"business_model":"subscription","business_model_why":"","conversion_move":"","conviction_score":0,"verdict":"Invest","red_flag":"","change_my_mind":"","sources":[""]}

business_model must be exactly one of: subscription, one-time, hybrid. verdict must be exactly one of: Invest, Pass, Invest-if.`;
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/api/generate') {
      const { sector } = await readJsonBody(req);
      if (!sector || !String(sector).trim()) return sendJson(res, 400, { error: 'sector is required' });
      const text = await callClaude(buildGeneratePrompt(sector), false);
      return sendJson(res, 200, extractJSON(text));
    }

    if (req.method === 'POST' && req.url === '/api/investigate') {
      const { candidate } = await readJsonBody(req);
      if (!candidate || !candidate.title) return sendJson(res, 400, { error: 'candidate is required' });
      const text = await callClaude(buildVerifyPrompt(candidate), true);
      return sendJson(res, 200, extractJSON(text));
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`Idea Engine local API listening on http://localhost:${PORT}`);
  console.log('ANTHROPIC_API_KEY is loaded server-side only — never sent to the browser.');
});
