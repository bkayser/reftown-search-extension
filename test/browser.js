// Runs the built extension in Chromium against stand-in RefTown pages and a stand-in model.
// Needs Playwright with its Chromium (not in package.json): npm run test:browser
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { bundle } from '../build.js';
import { gameOptions, officialOptions, directory } from './fixture.js';
import { CASES } from '../eval/cases.js';

const { chromium } = createRequire(import.meta.url)('playwright');

// ---- stand-ins ---------------------------------------------------------------
const select = (name, opts) => `<select name="${name}" multiple>${opts.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}</select>`;
const form = (action, options) => `<FORM NAME="SearchForm" method="get" action="${action}">${Object.entries(options).map(([k, v]) => select(k, v)).join('')}<input type=submit value=Search></FORM>`;
const entries = [...new Map([...directory.payors, ...directory.locations, ...directory.homes].map((e) => [e.id, e])).values()];
const flag = (list) => `[${entries.map((e) => (list.some((x) => x.id === e.id) ? 1 : '')).join(',')}]`;
const lists = `<script>
var SN = [];\nSN = ${JSON.stringify(entries.map((e) => e.name))};\nvar SID = [];\nSID = [${entries.map((e) => e.id)}];
var SIP = ${flag(directory.payors)};\nvar SIL = ${flag(directory.locations)};\nvar SIH = ${flag(directory.homes)};\nvar SIV = ${flag(directory.visitors)};
var ON = [];\nON = ${JSON.stringify(directory.officials.map((e) => e.name))};\nvar OID = [];\nOID = [${directory.officials.map((e) => e.id)}];
</script>`;
const page = (body) => `<html><head><title>RefTown - TEST</title></head><body style="background:#ccc"><div class="rtcontent"><div>${body}</div></div></body></html>`;

let answer,   // one answer, or a list to give in turn
   modelRequests = [], reftown = [];
const model = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; }).on('end', () => {
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', '*');
    if (req.method === 'OPTIONS') return res.end();
    modelRequests.push({ headers: req.headers, body });
    res.setHeader('content-type', 'application/json');
    if (req.headers.authorization === 'Bearer bad') { res.statusCode = 401; return res.end('{"type":"error","error":{"type":"authentication_error","message":"invalid"}}'); }
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify(Array.isArray(answer) ? answer.shift() : answer) }], usage: { input_tokens: 1, output_tokens: 1 } }));
  });
}).listen(0, '127.0.0.1');
await new Promise((r) => model.once('listening', r));

await bundle({ outdir: 'dist-test', apiBase: `http://127.0.0.1:${model.address().port}` });
const ext = path.resolve('dist-test');
const ctx = await chromium.launchPersistentContext(await mkdtemp(path.join(tmpdir(), 'rse-')), {
  channel: 'chromium', headless: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  viewport: { width: 900, height: 500 },
});
let ignoreStart = false;   // makes RefTown list from the beginning whatever it is asked
let workers = 0;   // how many officials the stand-in games list has
await ctx.route('https://reftown.com/**', (route) => {
  const req = route.request(), url = new URL(req.url());
  const params = Object.fromEntries(req.method() === 'POST' ? new URLSearchParams(req.postData()) : url.searchParams);
  reftown.push({ path: url.pathname, method: req.method(), params });
  if (url.pathname === '/games.asp') {
    const start = ignoreStart ? 0 : Number(params.start ?? 0), end = Math.min(start + Number(params.numgames ?? 500), workers);
    const rows = workers ? `Records ${start + 1} to ${end} of ${workers} ${Array.from({ length: end - start }, (_, i) => `<a href="roster.asp?RID=${10000 + start + i}">x</a>`).join('')}` : '';
    return route.fulfill({ contentType: 'text/html', body: page(lists + form('games.asp', gameOptions) + rows) });
  }
  return route.fulfill({ contentType: 'text/html', body: page(form('/roster.asp', officialOptions)) });
});

// ---- tests -------------------------------------------------------------------
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
const setKey = (apiKey) => sw.evaluate((k) => chrome.storage.local.set({ apiKey: k }), apiKey);
const tab = await ctx.newPage();
const errors = [];
tab.on('pageerror', (e) => errors.push(e.message));
const box = tab.locator('#reftown-plain-search');
const ask = async (where, q, a, { navigates = true } = {}) => {
  answer = a; modelRequests = [];
  await tab.goto(`https://reftown.com/${where === 'officials' ? 'roster' : where}.asp`);
  reftown = [];
  await box.locator('input').fill(q);
  const nav = navigates ? tab.waitForNavigation() : null;
  await box.locator('form button').click();
  await nav;
};
const last = () => reftown.at(-1);
const openRecent = async () => { await box.getByRole('button', { name: 'Recent searches' }).click(); await box.locator('.menu').waitFor(); };
const focused = () => tab.evaluate(() => document.querySelector('#reftown-plain-search').shadowRoot.activeElement?.textContent);
// Makes the saved searches look like yesterday's.
const age = (page) => sw.evaluate(async (p) => {
  const { history } = await chrome.storage.local.get('history');
  history[p] = history[p].map((e) => ({ ...e, day: '2020-01-01' }));
  await chrome.storage.local.set({ history });
}, page);
const step = async (name, fn) => { await fn(); console.log(`ok  ${name}`); };
const find = (s) => CASES.find((c) => c.query.includes(s));

try {
  await step('without a key it says so and offers settings', async () => {
    await ask('games', 'x', find('CUSC').answer, { navigates: false });
    await box.getByText('Add your Anthropic API key first.').waitFor();
    assert.equal(modelRequests.length, 0);
    const [opened] = await Promise.all([ctx.waitForEvent('page'), box.getByRole('button', { name: 'Open settings' }).click()]);
    await opened.locator('#key').fill('sk-test-1234'); await opened.getByRole('button', { name: 'Save' }).click();
    await opened.getByText('Saved. Reload').waitFor();
    assert.equal(await opened.locator('#key').getAttribute('placeholder'), 'Saved, ending in 1234');
    await opened.close();
  });
  await step('games: filters, sort, and what it assumed shown on the results page', async () => {
    const c = find('CUSC');
    await ask('games', c.query, { ...c.answer, assumptions: ['October means October 2026'] });
    assert.equal(last().params.AltSort, 'Location'); assert.equal(last().params.Payor, '18125');
    await box.getByText('October means October 2026').waitFor();
    assert.equal(await box.locator('input').inputValue(), c.query);
    await tab.goto('https://reftown.com/games.asp');
    assert.equal(await box.locator('input').inputValue(), '');
  });
  await step('no names of officials, teams or locations reach the model', async () => {
    const c = find('CUSC');
    await ask('games', c.query, c.answer);
    const { body, headers } = modelRequests[0];
    for (const list of [directory.officials, directory.locations, directory.homes, gameOptions.AssignedBy.map((o) => ({ name: o.label }))]) for (const { name } of list) assert.ok(!body.includes(JSON.stringify(name).slice(1, -1)), name);
    assert.ok(body.includes('CUSC')); assert.equal(headers.authorization, 'Bearer sk-test-1234');
  });
  await step('a misspelled name is matched and reported', async () => {
    const c = find('Kowalczik');
    await ask('games', c.query, c.answer);
    assert.equal(last().params.Official, '501');
    await box.getByText('"Joe Kowalczik" is Kowalczyk, Joseph').waitFor();
  });
  await step('a name that fits two people asks which, without a second model call', async () => {
    await ask('officials', 'Show Kowalczyk', { ...find('Moreau').answer, filters: [{ field: 'name', values: ['Kowalczyk'] }] }, { navigates: false });
    await Promise.all([tab.waitForNavigation(), box.getByRole('button', { name: 'Kowalczyk, Karen' }).click()]);
    assert.equal(last().params.RID, '502'); assert.equal(last().params.Active, 'Active,Inactive'); assert.equal(modelRequests.length, 1);
  });
  await step('a part RefTown cannot search is reported before anything runs', async () => {
    await ask('officials', 'x', { ...find('available').answer, unsupported: ['available this Saturday'] }, { navigates: false });
    await box.getByText('available this Saturday').waitFor();
    assert.ok(!reftown.some((r) => r.path === '/roster.asp'));
    await Promise.all([tab.waitForNavigation(), box.getByRole('button', { name: 'Search without it' }).click()]);
    assert.equal(last().params.Zone, '5');
    await box.getByText('Left out: available this Saturday').waitFor();
  });
  await step('officials by games worked: reads every page of games, then posts the long list', async () => {
    workers = 1200;
    const c = find('Show only the age');
    await ask('officials', c.query, c.answer);
    assert.deepEqual(reftown.filter((r) => r.params.numgames === '500').map((r) => r.params.start), ['0', '500', '1000']);
    assert.equal(last().method, 'POST'); assert.equal(last().path, '/roster.asp');
    assert.equal(last().params.RID.split(',').length, 1200); assert.equal(last().params.USSF_Show, '5');
    assert.equal(await box.locator('input').inputValue(), c.query);
  });
  await step('officials: no matching games says so instead of listing everyone', async () => {
    workers = 0;
    await ask('officials', 'x', find('coming up').answer, { navigates: false });
    await box.getByText('No officials are assigned').waitFor();
    assert.ok(!reftown.some((r) => r.path === '/roster.asp'));
  });
  await step('recent searches: listed per page, and picking one the same day skips the model', async () => {
    await tab.goto('https://reftown.com/games.asp');
    await openRecent();
    const c = find('CUSC');
    const items = await box.locator('.menu button').allTextContents();
    assert.deepEqual(items, [find('Kowalczik').query, c.query, 'Clear history']);
    modelRequests = []; reftown = [];
    await Promise.all([tab.waitForNavigation(), box.getByRole('button', { name: c.query }).click()]);
    assert.equal(last().params.Payor, '18125'); assert.equal(modelRequests.length, 0);
    assert.equal(await box.locator('input').inputValue(), c.query);
    await openRecent();
    assert.equal(await box.locator('.menu button').first().textContent(), c.query);
  });
  await step('recent searches: remembers who was meant and what was left out', async () => {
    for (const [name, check] of [['Show Kowalczyk', () => assert.equal(last().params.RID, '502')], ['x', () => assert.equal(last().params.Zone, '5')]]) {
      await tab.goto('https://reftown.com/roster.asp');
      await openRecent(); modelRequests = [];
      await Promise.all([tab.waitForNavigation(), box.getByRole('button', { name, exact: true }).click()]);
      check(); assert.equal(modelRequests.length, 0);
    }
  });
  await step('recent searches: on a later day the model is asked again, keeping who was meant', async () => {
    await age('officials');
    await tab.goto('https://reftown.com/roster.asp');
    await openRecent(); modelRequests = [];
    answer = { ...find('Moreau').answer, filters: [{ field: 'name', values: ['Kowalczyk'] }] };
    await Promise.all([tab.waitForNavigation(), box.getByRole('button', { name: 'Show Kowalczyk' }).click()]);
    assert.equal(modelRequests.length, 1); assert.equal(last().params.RID, '502');
    await openRecent(); modelRequests = [];
    answer = { ...find('available').answer, unsupported: ['available this Saturday'] };
    await box.getByRole('button', { name: 'x', exact: true }).click();
    await box.getByRole('button', { name: 'Search without it' }).waitFor();   // asked again, not skipped silently
  });
  await step('a request for the other page runs there and is listed there', async () => {
    const c = find('How old');
    await ask('games', c.query, [{ ...find('CUSC').answer, page: 'officials', filters: [] }, c.answer]);
    assert.equal(modelRequests.length, 2);
    assert.ok(modelRequests[0].body.includes('Which page')); assert.ok(!modelRequests[1].body.includes('Which page'));
    assert.equal(last().path, '/roster.asp'); assert.equal(last().params.RID, '502'); assert.equal(last().params.ShowDoB, '1');
    await box.getByText('You wanted the Officials page').waitFor();
    assert.equal(await box.locator('input').inputValue(), c.query);
    await openRecent();
    assert.equal(await box.locator('.menu button').first().textContent(), c.query);

    const d = find('Show games with');
    await ask('officials', d.query, [{ ...c.answer, page: 'games', filters: [] }, d.answer]);
    assert.equal(last().path, '/games.asp'); assert.equal(last().params.Official, '503');
    await box.getByText('You wanted the Games page').waitFor();
  });
  await step('from Games: which person, and officials picked by their games', async () => {
    const other = { ...find('CUSC').answer, page: 'officials', filters: [] };
    await ask('games', 'Show Kowalczyk', [other, { ...find('Moreau').answer, filters: [{ field: 'name', values: ['Kowalczyk'] }] }], { navigates: false });
    await Promise.all([tab.waitForNavigation(), box.getByRole('button', { name: 'Kowalczyk, Karen' }).click()]);
    assert.equal(last().path, '/roster.asp'); assert.equal(last().params.RID, '502');
    workers = 1200;
    await ask('games', 'x', [other, find('Show only the age').answer]);
    assert.equal(last().path, '/roster.asp'); assert.equal(last().method, 'POST'); assert.equal(last().params.RID.split(',').length, 1200);
    workers = 0;
  });
  await step('latest games: opens the end of the list, and says so if RefTown does not', async () => {
    workers = 152;
    const c = find('10 most recent');
    await ask('games', c.query, c.answer);
    assert.equal(last().params.start, '142'); assert.equal(last().params.numgames, '10');
    await box.getByText('Latest games are at the bottom').waitFor();
    assert.equal(await box.locator('.error').count(), 0);
    ignoreStart = true;
    await ask('games', c.query, c.answer);
    await box.getByText('RefTown listed games from number 1 instead of 143').waitFor();
    ignoreStart = false; workers = 0;
  });
  await step('recent searches: keyboard, closing and clearing', async () => {
    await tab.goto('https://reftown.com/games.asp');
    await openRecent();
    await tab.keyboard.press('ArrowUp');
    assert.equal(await focused(), 'Clear history');
    await tab.keyboard.press('ArrowDown');
    assert.equal(await focused(), find('10 most recent').query);
    await tab.keyboard.press('Escape');
    assert.ok(await box.locator('.menu').isHidden());
    await openRecent();
    await tab.mouse.click(5, 480);
    assert.ok(await box.locator('.menu').isHidden());
    await openRecent();
    await box.getByRole('button', { name: 'Clear history' }).click();
    await box.locator('.recent').waitFor({ state: 'hidden' });
    const kept = await sw.evaluate(() => chrome.storage.local.get(['history', 'apiKey']));
    assert.equal(kept.history.games.length, 0); assert.ok(kept.history.officials.length); assert.ok(kept.apiKey);
  });
  await step('a rejected key is explained', async () => {
    await setKey('bad');
    await ask('games', 'x', find('CUSC').answer, { navigates: false });
    await box.getByText('Anthropic rejected the API key.').waitFor();
    assert.ok(await box.locator('form button').isEnabled());
  });
  if (process.env.SHOT) { await setKey('sk-test-1234'); const c = find('CUSC'); await ask('games', c.query, { ...c.answer, assumptions: ['October means October 2026, the nearest October to today'] }); for (const q of ['Kowalczik', 'open center', 'solo games']) { const r = find(q); await ask('games', r.query, r.answer); } await openRecent(); await tab.screenshot({ path: process.env.SHOT }); }
  assert.deepEqual(errors, []);
} finally { await ctx.close(); model.close(); }
