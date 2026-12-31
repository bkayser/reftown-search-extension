// Holds the API key and makes the model call, so the key never reaches a RefTown page.
import Anthropic from '@anthropic-ai/sdk';
import { interpret } from '../src/interpret.js';
import { remember } from '../src/history.js';

// Safari has no setAccessLevel. There the content script could read the key, though it never does; the page still can't.
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

const explain = (e) => {
  if (e instanceof Anthropic.AuthenticationError) return { error: 'Anthropic rejected the API key.', settings: true };
  if (e instanceof Anthropic.RateLimitError) return { error: 'Anthropic is rate limiting this key. Try again in a minute.' };
  if (e instanceof Anthropic.APIConnectionError) return { error: "I couldn't reach Anthropic. Check your connection and try again." };
  return { error: e.message };
};

// Recent searches, { games: [], officials: [] }. Content scripts can't read this storage (see
// setAccessLevel above, because of the key), so they ask here. One change at a time, or two tabs could
// overwrite each other.
let turn = Promise.resolve();
function history({ page, add, clear }) {
  const result = turn.then(async () => {
    const { history: all = {} } = await chrome.storage.local.get('history');
    if (!add && !clear) return { list: all[page] ?? [] };
    const list = clear ? [] : remember(all[page] ?? [], add);
    await chrome.storage.local.set({ history: { ...all, [page]: list } });
    return { list };
  });
  turn = result.catch(() => {});
  return result;
}

async function handle({ type, request }) {
  if (type === 'history') return history(request);
  if (type === 'settings') { await chrome.runtime.openOptionsPage(); return {}; }
  if (type !== 'interpret') return { error: 'Unknown request.' };
  const { apiKey } = await chrome.storage.local.get('apiKey');
  if (!apiKey) return { error: 'Add your Anthropic API key first.', settings: true };
  // __API_BASE__ is set by build.js; only the browser test changes it.
  const client = new Anthropic({ apiKey, baseURL: __API_BASE__, dangerouslyAllowBrowser: true, timeout: 45_000, maxRetries: 1 });
  try {
    return { answer: (await interpret(client, request)).answer };
  } catch (e) {
    return explain(e);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  handle(message).then(reply, (e) => reply({ error: e.message }));
  return true;   // reply comes later
});
