// The search box on RefTown's Games and Officials pages.
import { build, withOfficials, toUrl } from '../src/build.js';
import { collectOfficials } from '../src/collect.js';
import { canReuse } from '../src/history.js';
import { searchForm, readOptions, readDirectory } from '../src/page.js';

const PAGE = /roster\.asp$/i.test(location.pathname) ? 'officials' : 'games';
const EXAMPLES = {
  games: 'Games after 5 pm in Portland the first weekend in October, sorted by location',
  officials: 'Officials under 18 who worked in September, with license status',
};
const LAST = 'rse:last', LISTS = 'rse:lists', LISTS_MAX_AGE = 30 * 60_000;

// ---- RefTown -----------------------------------------------------------------

async function getHtml(plan) {
  const res = await (plan.method === 'POST'
    ? fetch(plan.target, { method: 'POST', body: new URLSearchParams(plan.params) })
    : fetch(toUrl(plan)));
  if (!res.ok) throw new Error(`RefTown answered with an error (${res.status}).`);
  const html = await res.text();
  if (!/name="?SearchForm/i.test(html)) throw new Error('RefTown did not return a search page. You may need to sign in again.');
  return html;
}

// The name lists are only on the Games page. On Officials they are fetched from there and
// kept for this tab (sessionStorage), since that page takes several seconds.
async function loadContext() {
  const options = readOptions(document);
  if (PAGE === 'games') return { options, directory: readDirectory(document) };
  try {
    const kept = JSON.parse(sessionStorage.getItem(LISTS));
    if (kept && Date.now() - kept.at < LISTS_MAX_AGE) return { options, ...kept.lists };
  } catch { /* unreadable: fetch again */ }
  const doc = new DOMParser().parseFromString(await getHtml({ target: 'games.asp', params: {}, method: 'GET' }), 'text/html');
  const lists = { gameOptions: readOptions(doc), directory: readDirectory(doc) };
  try { sessionStorage.setItem(LISTS, JSON.stringify({ at: Date.now(), lists })); } catch { /* full: not kept */ }
  return { options, ...lists };
}

function open(plan) {
  if (plan.method === 'GET') { location.assign(toUrl(plan)); return; }
  const form = document.createElement('form');
  form.method = 'post'; form.action = plan.target; form.hidden = true;
  for (const [name, value] of Object.entries(plan.params)) {
    form.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value }));
  }
  document.body.append(form);
  form.submit();
  form.remove();
}

// ---- the box -------------------------------------------------------------------

const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

const input = el('input', { type: 'text', id: 'q', placeholder: EXAMPLES[PAGE], autocomplete: 'off', maxLength: 500 });
const go = el('button', { textContent: 'Search' });
const status = el('div', { className: 'status' });
status.setAttribute('role', 'status');
const form = el('form', {}, el('label', { htmlFor: 'q', textContent: `Describe the ${PAGE} you want to see` }), el('div', { className: 'row' }, input, go));
const toggle = el('button', { type: 'button', textContent: 'Recent searches \u25be' });
toggle.setAttribute('aria-expanded', 'false');
const menu = el('div', { className: 'menu', hidden: true });
const recent = el('div', { className: 'recent', hidden: true }, toggle, menu);
const host = el('div', { id: 'reftown-plain-search' });
host.attachShadow({ mode: 'open' }).append(el('style', { textContent: `
  :host { all: initial; display: block; margin: 0 0 12px; }
  .box { font: 15px/1.4 Barlow, system-ui, sans-serif; color: #1d2733; background: #fff; border: 1px solid #7d8b99; border-radius: 4px; padding: 10px 12px; }
  label { display: block; font-weight: 600; margin-bottom: 5px; }
  .row { display: flex; gap: 8px; }
  input { flex: 1; min-width: 0; font: inherit; padding: 6px 8px; border: 1px solid #7d8b99; border-radius: 3px; }
  button { font: inherit; padding: 5px 12px; border: 1px solid #1f5a8c; border-radius: 3px; background: #1f5a8c; color: #fff; cursor: pointer; }
  button:disabled { opacity: .55; cursor: default; }
  .recent { position: relative; margin-top: 6px; }
  .recent > button { padding: 0; border: 0; background: none; color: #1f5a8c; font-size: 14px; }
  .menu { position: absolute; z-index: 10000; top: 100%; left: 0; right: 0; margin-top: 4px; padding: 4px 0; max-height: 60vh; overflow-y: auto; background: #fff; border: 1px solid #7d8b99; border-radius: 4px; box-shadow: 0 4px 14px rgb(0 0 0 / .25); }
  .menu button { display: block; width: 100%; border: 0; border-radius: 0; background: none; color: inherit; text-align: left; overflow-wrap: anywhere; }
  .menu button:hover, .menu button:focus { background: #e4edf5; outline: none; }
  .menu .clear { margin-top: 4px; border-top: 1px solid #cdd5dc; color: #1f5a8c; font-size: 14px; }
  [hidden] { display: none; }
  .status button { margin: 6px 6px 0 0; background: #fff; color: #1f5a8c; }
  .status:not(:empty) { margin-top: 8px; }
  .error { color: #9c1c1c; }
  ul { margin: 2px 0 0; padding-left: 20px; }
` }), el('div', { className: 'box' }, form, recent, status));

const say = (...parts) => status.replaceChildren(...parts);
const problem = (...lines) => say(...lines.map((t) => el('div', { className: 'error', textContent: t })));
const notes = (title, items) => (items.length ? [el('div', { textContent: title }), el('ul', {}, ...items.map((t) => el('li', { textContent: t })))] : []);
const button = (text, onclick, className = '') => el('button', { type: 'button', textContent: text, onclick, className });

let busy = false;
async function working(fn) {
  if (busy) return;
  busy = go.disabled = true;
  try { await fn(); } catch (e) { problem(e.message); } finally { busy = go.disabled = false; }
}

// Runs the model's answer. Comes back here after each question to the person, without
// calling the model again: picks holds who they meant, skip that they accept what's missing.
async function run(asked, picks = {}, skip = false) {
  const { query, answer, day, ctx } = asked;
  const plan = build(PAGE, answer, { ...ctx, picks });
  if (plan.problems.length) return problem(...plan.problems);
  if (plan.choices.length) {
    const { field, typed, matches } = plan.choices[0];
    if (matches.length > 12) return problem(`"${typed}" fits ${matches.length} people. Give a fuller name.`);
    return say(el('div', { textContent: `Which "${typed}" do you mean?` }), ...matches.map((m) =>
      button(m.name, () => working(() => run(asked, { ...picks, [`${field}:${typed}`]: m.id }, skip)))));
  }
  if (answer.unsupported.length && !skip) {
    return say(...notes("RefTown can't search on this part:", answer.unsupported), button('Search without it', () => working(() => run(asked, picks, true))));
  }
  let final = plan;
  if (plan.collect) {
    say('Finding the matching games…');
    const ids = await collectOfficials(plan.collect, getHtml, ({ done, total }) => say(`Reading who worked: ${done} of ${total} games…`));
    final = withOfficials(plan, ids);
    if (final.empty) return say('No officials are assigned to any games that match.', ...notes('I assumed:', [...plan.matched, ...answer.assumptions]));
  }
  const left = skip ? answer.unsupported.map((t) => `Left out: ${t}`) : [];
  sessionStorage.setItem(LAST, JSON.stringify({ page: PAGE, search: final.method === 'GET' ? new URL(toUrl(final), location.href).search : null,
    query, notes: [...left, ...plan.matched, ...answer.assumptions] }));
  await saveSearch({ query, day, build: __BUILD__, answer, picks, skip });
  say('Opening the results on RefTown…');
  open(final);
}

const localDay = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const query = input.value.trim();
  if (query) search(query);
});

// saved is the entry picked from the recent searches, if it was. Typing the same words again
// always asks the model, which is the way to get a fresh reading.
function search(query, saved) {
  return working(async () => {
    say('Working out the search…');
    const ctx = await loadContext();
    const day = localDay();
    if (saved && canReuse(saved, day, __BUILD__)) return run({ query, answer: saved.answer, day, ctx }, saved.picks, saved.skip);
    // Only menus and competition names go to the model; people's names in menus are dropped.
    const { AssignedBy, OwnedBy, UpdatedBy, ...safe } = ctx.options;
    const { AssignedBy: _a, OwnedBy: _o, UpdatedBy: _u, ...safeGames } = ctx.gameOptions ?? {};
    const request = { page: PAGE, query, today: day,
      ctx: { options: safe, ...(ctx.gameOptions && { gameOptions: safeGames }), directory: { payors: ctx.directory.payors } } };
    const { answer, error, settings } = await chrome.runtime.sendMessage({ type: 'interpret', request });
    if (error) {
      problem(error);
      if (settings) status.append(button('Open settings', () => chrome.runtime.sendMessage({ type: 'settings' })));
      return;
    }
    // Who they meant by a name still holds. What they agreed to leave out may not, so that is asked again.
    await run({ query, answer, day, ctx }, saved?.picks);
  });
}

// ---- recent searches -------------------------------------------------------------

const history = async (request) => (await chrome.runtime.sendMessage({ type: 'history', request: { page: PAGE, ...request } })).list ?? [];

// Losing the history is no reason to stop a search.
const saveSearch = (entry) => history({ add: entry }).catch(() => {});

function showMenu(open) {
  menu.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
}

async function refreshRecent() {
  const list = await history().catch(() => []);
  menu.replaceChildren(...list.map((entry) => button(entry.query, () => {
    if (busy) return;
    showMenu(false);
    input.value = entry.query;
    search(entry.query, entry);
  })), button('Clear history', async () => {
    await history({ clear: true }).catch(() => {});
    showMenu(false);
    await refreshRecent();
    input.focus();
  }, 'clear'));
  recent.hidden = !list.length;
}

toggle.addEventListener('click', async () => {
  if (!menu.hidden) return showMenu(false);
  await refreshRecent();   // another tab may have searched since
  showMenu(true);
  menu.firstElementChild.focus();
});
recent.addEventListener('keydown', (e) => {
  if (menu.hidden) return;
  if (e.key === 'Escape') { showMenu(false); toggle.focus(); return; }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const items = [...menu.children], at = items.indexOf(host.shadowRoot.activeElement);
  items[(at + step + items.length) % items.length].focus();
});
// Close when the click or the focus goes elsewhere, inside the box or out on the page.
document.addEventListener('pointerdown', (e) => { if (!e.composedPath().includes(recent)) showMenu(false); }, true);
recent.addEventListener('focusout', (e) => { if (e.relatedTarget && !recent.contains(e.relatedTarget)) showMenu(false); });

// On the results page, show what was asked and how it was read.
function showLast() {
  try {
    const last = JSON.parse(sessionStorage.getItem(LAST));
    if (!last || last.page !== PAGE || (last.search !== null && last.search !== location.search)) return;
    if (last.search === null) sessionStorage.removeItem(LAST);   // a POST leaves nothing to compare, so show it once
    input.value = last.query;
    say(...notes('I assumed:', last.notes));
  } catch { /* nothing to show */ }
}

const target = searchForm(document);
if (target && !document.getElementById(host.id)) {
  // Keep RefTown's own key handlers away from what is typed here.
  for (const type of ['keydown', 'keyup', 'keypress']) host.addEventListener(type, (e) => e.stopPropagation());
  target.before(host);
  refreshRecent();
  addEventListener('pageshow', (e) => { if (e.persisted) refreshRecent(); });   // back button
  showLast();
}
