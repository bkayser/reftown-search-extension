// Sends the sample queries to the model and compares what gets built with what should be.
// Each is asked from both pages, as it would be in the extension. Signs in with
// ANTHROPIC_API_KEY, from the environment or a .env file here, or else with `ant auth login`.
//
//   npm run eval                                  each query once from each page, on the extension's model
//   npm run eval -- games                         only queries that belong on that page (games or officials)
//   npm run eval -- --runs=5 claude-haiku-5-5 claude-sonnet-5-6
//                                                 repeat each query and compare models
//
// Add ":nothink" to a Haiku id to turn its thinking off (Opus and Sonnet 5.6 don't allow that).
import Anthropic from '@anthropic-ai/sdk';
import { interpret, MODEL } from '../src/interpret.js';
import { build } from '../src/build.js';
import { route } from '../src/route.js';
import { CASES, TODAY, list } from './cases.js';
import { gamesCtx, officialsCtx } from '../test/fixture.js';

// Dollars per million tokens (2026-12): input, output, cache read, cache write.
const PRICES = {
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125], 'claude-sonnet-5-6': [2, 10, 0.1, 2.5], 'claude-opus-5-6': [4, 20, 0.2, 5],
};
const AT_ONCE = 4;   // makes each request slower than one asked on its own, so times only compare models

try { process.loadEnvFile(); } catch { /* no .env */ }
const client = new Anthropic();
const args = process.argv.slice(2);
const runs = Number(args.find((a) => a.startsWith('--runs='))?.slice(7) ?? 1);
const page = args.find((a) => a === 'games' || a === 'officials');
const named = args.filter((a) => a.startsWith('claude-'));
const unknown = args.filter((a) => !a.startsWith('--runs=') && a !== page && !named.includes(a));
if (unknown.length || !Number.isInteger(runs) || runs < 1) { console.error(`I don't understand: ${unknown.join(' ') || '--runs'}`); process.exit(2); }
const models = named.length ? named : [MODEL];
const cases = CASES.filter((c) => !page || c.page === page).flatMap((c) => (c.from ?? ['games', 'officials']).map((from) => ({ ...c, from })));

const requestKey = (p) => JSON.stringify([p.params, p.collect?.params ?? null, { latest: p.latest ?? 0 }].map((x) => x && Object.entries(x).map(([k, v]) => [k, String(v)]).sort()));

async function attempt(c, spec) {
  const [model, option] = spec.split(':');
  const ctxOf = (p) => (p === 'games' ? gamesCtx : officialsCtx);
  const ctx = ctxOf(c.page), usages = [];
  const started = performance.now();
  try {
    const ask = async (p, settled) => {
      const { answer, usage } = await interpret(client, { page: p, settled, query: c.query, today: TODAY, ctx: ctxOf(p), model, ...(option === 'nothink' && { thinking: { type: 'disabled' } }) });
      usages.push(usage);
      return answer;
    };
    const { page: went, answer } = await route(ask, c.from);
    const seconds = (performance.now() - started) / 1000;
    if (went !== c.page) return { ok: false, wrongPage: true, seconds, answer, usages, problems: [`Went to ${went}.`] };
    const got = build(c.page, answer, ctx);
    // Every answer the case accepts, compared on the whole parameter set.
    const wanted = [c.answer, ...(c.also ?? []).map((a) => ({ ...c.answer, ...(a.filters && { filters: list(a.filters) }), display: { ...c.answer.display, ...a.display } }))].map((a) => requestKey(build(c.page, a, ctx)));
    const ok = !got.problems.length && !got.choices.length && !!answer.unsupported.length === !!c.unsupported && wanted.includes(requestKey(got));
    return { ok, seconds, answer, usages, problems: got.problems };
  } catch (e) {
    return { ok: false, error: e.message, usages };
  }
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0;
const thought = (u) => u.output_tokens_details?.thinking_tokens ?? 0;
const total = (r, f) => r.usages.reduce((sum, u) => sum + f(u), 0);
const cost = (u, model) => {
  const p = PRICES[model.split(':')[0]];
  return p && (u.input_tokens * p[0] + u.output_tokens * p[1] + (u.cache_read_input_tokens ?? 0) * p[2] + (u.cache_creation_input_tokens ?? 0) * p[3]) / 1e6;
};

const typical = (rs) => (rs.length ? quantile(rs.map((r) => r.seconds), 0.5).toFixed(1) : '-');

const summary = [];
for (const model of models) {
  const results = cases.map(() => []);
  const jobs = cases.flatMap((c, i) => Array.from({ length: runs }, () => i));
  // One request per page first, so the rest find its prompt in the cache.
  const first = [...new Set(cases.map((c) => c.from))].map((p) => cases.findIndex((c) => c.from === p));
  for (const i of first) { jobs.splice(jobs.indexOf(i), 1); results[i].push(await attempt(cases[i], model)); }
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (jobs.length) { const i = jobs.shift(); results[i].push(await attempt(cases[i], model)); }
  }));

  console.log(`\n${model}`);
  cases.forEach((c, i) => {
    const rs = results[i], good = rs.filter((r) => r.ok).length;
    console.log(`${good === runs ? 'ok  ' : 'FAIL'} ${runs > 1 ? `${good}/${runs}  ` : ''}${c.from === c.page ? '' : `[from ${c.from}] `}${c.query}`);
    if (runs === 1 && rs[0].answer) {
      const { assumptions, unsupported } = rs[0].answer;
      if (assumptions.length) console.log(`       assumed: ${assumptions.join('; ')}`);
      if (unsupported.length) console.log(`       can't do: ${unsupported.join('; ')}`);
    }
    // Each different wrong answer once.
    const wrong = new Set(rs.filter((r) => !r.ok).map((r) => r.error ?? `${JSON.stringify(r.answer)} ${r.problems.join(' ')}`));
    for (const w of wrong) console.log(`       got    ${w}`);
    if (wrong.size) console.log(`       wanted ${JSON.stringify(c.answer)}`);
  });
  const all = results.flat(), done = all.filter((r) => r.seconds);
  const secs = done.map((r) => r.seconds), costs = done.map((r) => total(r, (u) => cost(u, model)));
  summary.push({ model, passed: `${all.filter((r) => r.ok).length}/${all.length}`, 'always right': `${results.filter((rs) => rs.every((r) => r.ok)).length}/${cases.length}`,
    'wrong page': all.filter((r) => r.wrongPage).length, 'typical s': typical(done.filter((r) => r.usages.length === 1)), 'typical s, switched': typical(done.filter((r) => r.usages.length > 1)), 'slowest 10% s': quantile(secs, 0.9).toFixed(1),
    'tokens out': Math.round(mean(done.map((r) => total(r, (u) => u.output_tokens)))), 'of it thinking': Math.round(mean(done.map((r) => total(r, thought)))),
    'cents/query': costs.some(Number.isNaN) || !costs.length ? '?' : (mean(costs) * 100).toFixed(3) });
}
console.log();
console.table(summary);
process.exitCode = summary.every((s) => s.passed.split('/')[0] === s.passed.split('/')[1]) ? 0 : 1;
