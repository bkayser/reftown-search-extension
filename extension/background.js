// Holds the API key and makes the model call, so the key never reaches a RefTown page.
import Anthropic from '@anthropic-ai/sdk';
import { interpret } from '../src/interpret.js';

chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

const explain = (e) => {
  if (e instanceof Anthropic.AuthenticationError) return { error: 'Anthropic rejected the API key.', settings: true };
  if (e instanceof Anthropic.RateLimitError) return { error: 'Anthropic is rate limiting this key. Try again in a minute.' };
  if (e instanceof Anthropic.APIConnectionError) return { error: "I couldn't reach Anthropic. Check your connection and try again." };
  return { error: e.message };
};

async function handle({ type, request }) {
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
