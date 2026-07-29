# Idea Engine (local-only)

A "Generate → Score → Verify → Verdict" idea-vetting tool — your own design, fixed to run correctly and securely, purely on your machine. **No Cloudflare deployment, no Durable Objects, no Containers, no new subscription of any kind.** The only cost is your own pay-as-you-go Anthropic API usage, same as before.

## Why this exists (what was wrong with the original)

The original component called `https://api.anthropic.com/v1/messages` directly from the browser with no `x-api-key` or `anthropic-version` header. That only works inside Claude.ai's own Artifact sandbox, which specially intercepts that exact call. Deployed anywhere else it would either fail with a 401, or — if "fixed" by hardcoding the key into the client bundle — leak your API key to anyone who opens dev tools.

The fix: the Anthropic call now happens in `server/index.mjs`, a small local Node process that never ships the key to the browser. The React UI (your original design, unchanged visually) calls `/api/generate` and `/api/investigate` on that local server instead.

## Setup

```bash
cd idea-engine
npm install
cp .env.example .env
# edit .env and paste your key from https://console.anthropic.com/settings/keys
npm run dev
```

This starts two local processes: the API server on `http://localhost:8787` and the Vite dev server on `http://localhost:5173`. Open `http://localhost:5173` in your browser.

Nothing here is deployed anywhere. Closing the terminal stops everything — there's no always-on service, no Cloudflare resource, and no bill beyond whatever Anthropic API calls you actually make while using it.

## Verified against the real Anthropic API spec

- Endpoint, required headers (`x-api-key`, `anthropic-version: 2023-06-01`), and the web search tool type (`web_search_20250305`) were all confirmed directly against Anthropic's current API reference before writing this — not assumed.
- Your original model string, `claude-sonnet-4-6`, is a real, currently valid model — no change needed there.

## Running it

1. Enter a sector/problem area, click "Scan the Sector" — calls `/api/generate`, which asks Claude for 5 candidates (no web search, cheaper/faster).
2. Select which candidates deserve real investigation (checkboxes) — this is the human-in-the-loop step, same principle as the agent's approval gates, just expressed as a UI selection instead of a separate approve/reject call.
3. Click "Investigate Selected" — calls `/api/investigate` per candidate, which does one real web search and returns a verdict.

## Cost awareness

- Every "Scan the Sector" click and every "Investigate" click is a real, billed Anthropic API call (a handful of cents each, roughly — web search adds $10 per 1,000 searches on top of token cost). Nothing here is free, but nothing here touches Cloudflare either.
- There is no rate limiting or spend cap built in yet — if you want a hard ceiling, that's a good next addition to `server/index.mjs` before handing this to anyone else to use.
