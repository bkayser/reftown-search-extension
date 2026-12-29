// Sends the sample queries to the model and compares what gets built with what should be.
// Needs ANTHROPIC_API_KEY. Costs a few cents.
// Usage: npm run eval [-- games|officials] [model-id]
import Anthropic from '@anthropic-ai/sdk';
import { interpret, MODEL } from '../src/interpret.js';
import { build } from '../src/build.js';
import { CASES, TODAY } from './cases.js';
import { gamesCtx, officialsCtx } from '../test/fixture.js';

const client = new Anthropic();
const args = process.argv.slice(2);
const page = args.find((a) => a === 'games' || a === 'officials');
const model = args.find((a) => a !== page) ?? MODEL;
const cases = CASES.filter((c) => !page || c.page === page);
let passed = 0;
for (const c of cases) {
  const ctx = c.page === 'games' ? gamesCtx : officialsCtx;
  const started = Date.now();
  try {
    const { answer, usage } = await interpret(client, { page: c.page, query: c.query, today: TODAY, ctx, model });
    const got = build(c.page, answer, ctx);
    // Every display the case accepts, compared on the whole parameter set.
    const wanted = [c.answer, ...(c.also ?? []).map((d) => ({ ...c.answer, display: { ...c.answer.display, ...d } }))].map((a) => build(c.page, a, ctx));
    const key = (p) => JSON.stringify([p.params, p.collect?.params ?? null].map((x) => x && Object.entries(x).map(([k, v]) => [k, String(v)]).sort()));
    const ok = !got.problems.length && !got.choices.length && !!answer.unsupported.length === !!c.unsupported && wanted.some((w) => key(w) === key(got));
    passed += ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${((Date.now() - started) / 1000).toFixed(1)}s in ${usage.input_tokens}+${usage.cache_read_input_tokens ?? 0} cached, out ${usage.output_tokens}  ${c.query}`);
    if (answer.assumptions.length) console.log(`       assumed: ${answer.assumptions.join('; ')}`);
    if (answer.unsupported.length) console.log(`       can't do: ${answer.unsupported.join('; ')}`);
    if (!ok) console.log(`       got    ${JSON.stringify(answer)}\n       wanted ${JSON.stringify(c.answer)}\n       ${got.problems.join(' ')}`);
  } catch (e) {
    console.log(`FAIL ${c.query}\n       ${e.message}`);
  }
}
console.log(`\n${passed} of ${cases.length} passed with ${model}`);
process.exitCode = passed === cases.length ? 0 : 1;
