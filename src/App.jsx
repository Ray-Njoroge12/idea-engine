import React, { useState } from 'react';
import { Search, Loader2, AlertTriangle, ExternalLink } from 'lucide-react';

const C = {
  desk: '#17150F',
  paper: '#E7D8AC',
  paperDeep: '#CBB27C',
  ink: '#241C10',
  inkSoft: '#6B5B3D',
  red: '#9C3B2E',
  green: '#3E6B4B',
  amber: '#C99A44',
  border: '#A88F5C',
  cream: '#F3E9CE',
};

const SANS = "'Inter', sans-serif";
const DISPLAY = "'Fraunces', serif";
const MONO = "'IBM Plex Mono', monospace";

function scoreTotal(c) {
  return (Number(c.market_size) || 0) + (Number(c.why_now) || 0) + (Number(c.tractability) || 0) + (Number(c.whitespace) || 0);
}

// --- Data layer -----------------------------------------------------------
// These now call the local server (server/index.mjs), which is the only
// place the Anthropic API key lives. The browser never sees it.

async function generateCandidates(sector) {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sector }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

async function investigateCandidateApi(candidate) {
  const res = await fetch('/api/investigate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ candidate }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json();
}
// ---------------------------------------------------------------------------

function ScoreDots({ label, value }) {
  const v = Number(value) || 0;
  return (
    <div className="flex items-center gap-1.5">
      <span style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '9px', letterSpacing: '0.08em' }}>{label}</span>
      <div className="flex gap-[3px]">
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              display: 'inline-block',
              backgroundColor: i <= v ? C.ink : 'transparent',
              border: `1px solid ${C.ink}`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function FitBadge({ label, value }) {
  const color = value === 'Good' ? C.green : value === 'Caution' ? C.amber : C.red;
  return (
    <span
      style={{
        fontFamily: MONO,
        fontSize: '9px',
        letterSpacing: '0.06em',
        color: '#fff',
        backgroundColor: color,
        padding: '2px 6px',
        borderRadius: '3px',
        textTransform: 'uppercase',
      }}
    >
      {label} · {value}
    </span>
  );
}

function Stamp({ verdict }) {
  const map = {
    Invest: { color: C.green, label: 'Invest' },
    Pass: { color: C.red, label: 'Pass' },
    'Invest-if': { color: C.amber, label: 'Invest — If' },
  };
  const s = map[verdict] || map.Pass;
  return (
    <div
      style={{
        display: 'inline-block',
        border: `3px solid ${s.color}`,
        color: s.color,
        padding: '5px 14px',
        fontFamily: MONO,
        fontWeight: 700,
        fontSize: '14px',
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        transform: 'rotate(-6deg)',
        borderRadius: '3px',
        mixBlendMode: 'multiply',
        opacity: 0.9,
        animation: 'stampIn 0.35s ease-out',
      }}
    >
      {s.label}
    </div>
  );
}

function RedactedLines() {
  return (
    <div className="space-y-2 animate-pulse">
      <div style={{ height: '8px', width: '70%', backgroundColor: C.paperDeep, borderRadius: '2px' }} />
      <div style={{ height: '8px', width: '90%', backgroundColor: C.paperDeep, borderRadius: '2px' }} />
      <div style={{ height: '8px', width: '55%', backgroundColor: C.paperDeep, borderRadius: '2px' }} />
    </div>
  );
}

export default function IdeaEngine() {
  const [sector, setSector] = useState('');
  const [phase, setPhase] = useState('idle');
  const [candidates, setCandidates] = useState([]);
  const [genError, setGenError] = useState('');
  const [verdicts, setVerdicts] = useState({});
  const [caseBatch, setCaseBatch] = useState(0);

  async function handleGenerate() {
    if (!sector.trim()) return;
    setPhase('generating');
    setGenError('');
    setCandidates([]);
    setVerdicts({});
    try {
      const parsed = await generateCandidates(sector);
      const raw = (parsed.candidates || []).slice(0, 6);
      const list = raw.map((c, i) => ({
        ...c,
        id: `c${caseBatch}-${i}`,
        caseNo: String(i + 1).padStart(2, '0'),
      }));
      const ranked = [...list].sort((a, b) => scoreTotal(b) - scoreTotal(a));
      const topIds = new Set(ranked.slice(0, 3).map((c) => c.id));
      const withSelection = list.map((c) => ({ ...c, selected: topIds.has(c.id) }));
      setCandidates(withSelection);
      setPhase('generated');
      setCaseBatch((n) => n + 1);
    } catch (e) {
      setGenError(e.message || 'Something went wrong opening this case.');
      setPhase('error');
    }
  }

  function toggleSelect(id) {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)));
  }

  async function investigateOne(candidate) {
    setVerdicts((prev) => ({ ...prev, [candidate.id]: 'loading' }));
    try {
      const parsed = await investigateCandidateApi(candidate);
      setVerdicts((prev) => ({ ...prev, [candidate.id]: parsed }));
    } catch (e) {
      setVerdicts((prev) => ({ ...prev, [candidate.id]: 'error' }));
    }
  }

  function handleInvestigate() {
    candidates.filter((c) => c.selected).forEach((c) => investigateOne(c));
  }

  const selectedCount = candidates.filter((c) => c.selected).length;

  return (
    <div style={{ backgroundColor: C.desk, fontFamily: SANS, minHeight: '100%' }} className="w-full px-4 py-8 sm:px-8">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        @keyframes stampIn {
          0% { transform: rotate(-6deg) scale(2); opacity: 0; }
          55% { transform: rotate(-6deg) scale(0.92); opacity: 1; }
          100% { transform: rotate(-6deg) scale(1); opacity: 1; }
        }
        @keyframes fadeUp {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .case-card { animation: fadeUp 0.3s ease-out; }
        input[type=text]::placeholder { color: #8A7A54; }
      `}</style>

      <div className="max-w-3xl mx-auto">
        <div className="mb-8 flex items-end justify-between flex-wrap gap-2">
          <div>
            <div style={{ fontFamily: MONO, color: C.amber, fontSize: '11px', letterSpacing: '0.2em' }} className="uppercase mb-1">
              Automated Research Pipeline · Running Locally
            </div>
            <h1 style={{ fontFamily: DISPLAY, color: C.cream, fontWeight: 600 }} className="text-3xl sm:text-4xl">
              The Idea Engine
            </h1>
          </div>
          <div style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '11px' }} className="hidden sm:block">
            Generate → Score → Verify → Verdict
          </div>
        </div>

        <div style={{ backgroundColor: C.paper, border: `1px solid ${C.border}` }} className="rounded-sm p-5 mb-8">
          <label style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px', letterSpacing: '0.12em' }} className="uppercase block mb-2">
            Open a New Case — Sector or Problem Area
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleGenerate(); }}
              placeholder="e.g. fintech tools for African freelancers, AI infra for small clinics..."
              style={{ fontFamily: SANS, color: C.ink, backgroundColor: C.cream, border: `1px solid ${C.border}` }}
              className="flex-1 rounded-sm px-3 py-2 text-sm outline-none"
            />
            <button
              onClick={handleGenerate}
              disabled={phase === 'generating' || !sector.trim()}
              style={{ fontFamily: MONO, backgroundColor: C.ink, color: C.cream }}
              className="rounded-sm px-4 py-2 text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {phase === 'generating' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              {phase === 'generating' ? 'Scanning...' : 'Scan the Sector'}
            </button>
          </div>
          <p style={{ fontFamily: SANS, color: C.inkSoft }} className="text-xs mt-2">
            Generates five candidate problems, scores each on market size, timing, tractability, and whitespace, then flags solo and global fit. Pick which ones deserve a real investigation.
          </p>
        </div>

        {genError && (
          <div style={{ backgroundColor: '#2A1512', border: `1px solid ${C.red}`, color: '#E8B4AA' }} className="rounded-sm p-3 mb-6 text-sm flex items-center gap-2">
            <AlertTriangle size={16} />
            {genError}
          </div>
        )}

        {candidates.length > 0 && (
          <div className="mb-6 space-y-3">
            {candidates.map((c) => {
              const total = scoreTotal(c);
              const v = verdicts[c.id];
              return (
                <div key={c.id} className="case-card" style={{ backgroundColor: C.paper, border: `1px solid ${C.border}` }}>
                  <div className="rounded-sm p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={c.selected}
                          onChange={() => toggleSelect(c.id)}
                          style={{ accentColor: C.ink }}
                          className="mt-1.5"
                        />
                        <div>
                          <div style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px', letterSpacing: '0.1em' }}>
                            CASE {c.caseNo}
                          </div>
                          <h3 style={{ fontFamily: DISPLAY, color: C.ink, fontWeight: 600 }} className="text-lg leading-tight">
                            {c.title}
                          </h3>
                        </div>
                      </div>
                      <div style={{ fontFamily: MONO, color: C.ink, fontSize: '13px', fontWeight: 600 }} className="whitespace-nowrap">
                        {total}/20
                      </div>
                    </div>

                    <p style={{ fontFamily: SANS, color: C.ink }} className="text-sm mb-1">
                      <strong>Unsolved:</strong> {c.what_unsolved}
                    </p>
                    <p style={{ fontFamily: SANS, color: C.inkSoft }} className="text-xs mb-3">
                      {c.who_it_hits} — {c.opportunity_angle}
                    </p>

                    <div className="flex flex-wrap gap-x-4 gap-y-2 mb-3">
                      <ScoreDots label="MKT" value={c.market_size} />
                      <ScoreDots label="NOW" value={c.why_now} />
                      <ScoreDots label="TRAC" value={c.tractability} />
                      <ScoreDots label="GAP" value={c.whitespace} />
                    </div>

                    <div className="flex flex-wrap gap-2 mb-1">
                      <FitBadge label="Solo" value={c.solo_fit} />
                      <FitBadge label="Global" value={c.global_fit} />
                    </div>
                    <p style={{ fontFamily: SANS, color: C.inkSoft }} className="text-xs italic">{c.fit_reason}</p>

                    {v === 'loading' && (
                      <div style={{ borderTop: `1px dashed ${C.border}` }} className="mt-4 pt-4">
                        <div style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px', letterSpacing: '0.1em' }} className="mb-2 flex items-center gap-2">
                          <Loader2 size={12} className="animate-spin" /> INVESTIGATING
                        </div>
                        <RedactedLines />
                      </div>
                    )}

                    {v === 'error' && (
                      <div style={{ borderTop: `1px dashed ${C.border}` }} className="mt-4 pt-4">
                        <div className="flex items-center justify-between">
                          <span style={{ fontFamily: MONO, color: C.red, fontSize: '11px' }}>INVESTIGATION STALLED</span>
                          <button onClick={() => investigateOne(c)} style={{ fontFamily: MONO, color: C.ink, textDecoration: 'underline' }} className="text-xs">
                            Retry
                          </button>
                        </div>
                      </div>
                    )}

                    {v && v !== 'loading' && v !== 'error' && (
                      <div style={{ borderTop: `1px dashed ${C.border}` }} className="mt-4 pt-4">
                        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                          <Stamp verdict={v.verdict} />
                          <div style={{ fontFamily: MONO, color: C.ink }} className="text-sm">
                            Conviction <strong>{v.conviction_score}/10</strong>
                          </div>
                        </div>
                        <div className="text-sm space-y-2" style={{ fontFamily: SANS, color: C.ink }}>
                          <p>
                            <span style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px' }} className="uppercase tracking-wider block">Primary Evidence</span>
                            {v.key_finding}
                          </p>
                          <p>
                            <span style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px' }} className="uppercase tracking-wider block">Revenue Model</span>
                            {v.business_model} — {v.business_model_why}
                          </p>
                          {v.conversion_move && (
                            <p>
                              <span style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px' }} className="uppercase tracking-wider block">Recommended Pivot</span>
                              {v.conversion_move}
                            </p>
                          )}
                          <p>
                            <span style={{ fontFamily: MONO, color: C.red, fontSize: '10px' }} className="uppercase tracking-wider block">Primary Risk</span>
                            {v.red_flag}
                          </p>
                          <p>
                            <span style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px' }} className="uppercase tracking-wider block">Reopen If</span>
                            {v.change_my_mind}
                          </p>
                          {Array.isArray(v.sources) && v.sources.filter(Boolean).length > 0 && (
                            <div>
                              <span style={{ fontFamily: MONO, color: C.inkSoft, fontSize: '10px' }} className="uppercase tracking-wider block mb-1">Sources</span>
                              <div className="flex flex-col gap-1">
                                {v.sources.filter(Boolean).map((s, idx) => (
                                  <a key={idx} href={s} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }} className="text-xs flex items-center gap-1 underline break-all">
                                    <ExternalLink size={10} /> {s}
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {candidates.length > 0 && (
          <button
            onClick={handleInvestigate}
            disabled={selectedCount === 0}
            style={{ fontFamily: MONO, backgroundColor: C.amber, color: C.desk }}
            className="w-full rounded-sm px-4 py-3 text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40 mb-4"
          >
            <Search size={14} />
            Investigate Selected ({selectedCount})
          </button>
        )}

        {phase === 'idle' && candidates.length === 0 && (
          <div style={{ fontFamily: SANS, color: C.inkSoft, border: `1px dashed ${C.border}` }} className="rounded-sm p-8 text-center text-sm">
            No case open yet. Enter a sector above to generate the first batch of candidates.
          </div>
        )}
      </div>
    </div>
  );
}
