import { SCHEMAS, routed } from './schema.js';
import { systemPrompt, userPrompt } from './prompt.js';
import { fixYears } from './years.js';

// Used by the extension and the eval. Chosen 2026-12-29 over five runs of each query: 79 of 80
// right, against 72 with thinking off, and 1/12 the cost of Sonnet 5.6, which was no faster.
export const MODEL = 'claude-haiku-5-5';

// "The last 10 games" means games up to today. The model sometimes leaves that out, which would
// bring in games still to come, so the code sees to it.
export function endToday(answer, today) {
  const date = (field) => answer.filters.find((f) => f.field === field)?.values[0];
  if (!answer.display.latest || date('date_to') || date('date_from') > today) return answer;
  return { ...answer, filters: [...answer.filters, { field: 'date_to', values: [today] }] };
}

// settled: the page is already decided, so the model isn't asked which one (see route.js).
// client is an Anthropic SDK client. Low effort: this is short extraction and someone is waiting.
export async function interpret(client, { page, settled = false, query, today, ctx, model = MODEL, thinking }) {
  const res = await client.beta.messages.create({
    model,
    ...(thinking && { thinking }),   // only the eval sets this
    max_tokens: 8000,
    // If a request is declined, let another model answer. Haiku has no such fallback.
    ...(!model.startsWith('claude-haiku') && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
    system: [{ type: 'text', text: systemPrompt(page, { ...ctx, competitions: ctx.directory.payors.map((p) => p.name) }, settled), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userPrompt(query, today) }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: settled ? SCHEMAS[page] : routed(SCHEMAS[page]) } },
  });
  if (res.stop_reason !== 'end_turn') throw new Error(`The model did not return a usable answer (${res.stop_reason}).`);
  const answer = JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  return { answer: endToday(fixYears(answer, query, today), today), usage: res.usage };
}
