import test from 'node:test';
import assert from 'node:assert/strict';
import { build, withOfficials, MAX_URL, toUrl } from '../src/build.js';
import { matchPerson } from '../src/names.js';
import { collectOfficials, latestGames } from '../src/collect.js';
import { userPrompt, systemPrompt } from '../src/prompt.js';
import { SCHEMAS, routed } from '../src/schema.js';
import { fixYears } from '../src/years.js';
import { endToday } from '../src/interpret.js';
import { route } from '../src/route.js';
import { remember, canReuse, HISTORY_SIZE } from '../src/history.js';
import { CASES, TODAY, list } from '../eval/cases.js';
import { gamesCtx, officialsCtx, directory } from './fixture.js';

const ctx = (page) => (page === 'games' ? gamesCtx : officialsCtx);
const subset = (actual, expected) => { for (const [k, v] of Object.entries(expected)) assert.equal(String(actual[k]), String(v), k); };

for (const c of CASES) {
  test(`${c.page}: ${c.query}`, () => {
    const plan = build(c.page, c.answer, ctx(c.page));
    assert.deepEqual([plan.problems, plan.choices], [[], []]);
    assert.equal(plan.params.Search, 'Search');
    subset(plan.params, c.params);
    for (const k of c.absent ?? []) assert.ok(!(k in plan.params), k);
    assert.equal(plan.latest, c.latest);
    if (c.collect) subset(plan.collect.params, c.collect); else assert.equal(plan.collect, undefined);
  });
}

const games = (filters, display) => build('games', { ...CASES[0].answer, filters, ...(display && { display: { ...CASES[0].answer.display, ...display } }) }, gamesCtx);

test('a club becomes every one of its teams, on either side', () => {
  const p = games([{ field: 'team', values: ['Westside Metros'] }]).params;
  subset(p, { Home: '301,302', Visitor: '301,302', schoolor: 1 });
});

test('an ambiguous person is offered as a choice, a stranger is a problem', () => {
  assert.equal(games([{ field: 'official', values: ['Kowalczyk'] }]).choices[0].matches.length, 2);
  assert.match(games([{ field: 'official', values: ['Zed Nobody'] }]).problems[0], /Zed Nobody/);
});

test('bad values stop the search instead of being dropped', () => {
  for (const f of [{ field: 'zone', values: ['Narnia'] }, { field: 'date_from', values: ['2026-02-30'] }, { field: 'time_from', values: ['5pm'] },
    { field: 'near', values: ['97222'] }, { field: 'constructor', values: ['x'] }, { field: 'zone', values: [] }]) {
    assert.equal(games([f]).problems.length, 1, JSON.stringify(f));
  }
  assert.ok(games([{ field: 'date_from', values: ['2026-10-05'] }, { field: 'date_to', values: ['2026-10-01'] }]).problems.length);
});

test('display choices compile', () => {
  subset(games([], { view: 'calendar', sort: 'home team', options: ['hide fees'], page_size: 250 }).params, { GameView: 1, AltSort: 'Home', GameViewNF: 1, numgames: 250 });
});

test('any number of results can be asked for', () => {
  const size = (page_size) => games([], { view: 'list', sort: 'date, time', options: [], page_size }).params.numgames;
  assert.deepEqual([1, 5, 37, 1000].map(size), [1, 5, 37, 1000]);
  assert.deepEqual([size(0), size(-5)], [undefined, undefined]);
  for (const s of Object.values(SCHEMAS)) assert.deepEqual(s.properties.display.properties.page_size, { type: 'integer' });
});

test('spelling: close is accepted, different people are kept apart', () => {
  assert.deepEqual(matchPerson('Joe Kowalczik', directory.officials).map((x) => x.id), ['501']);
  assert.deepEqual(matchPerson('Kowalczyk', directory.officials).length, 2);
});

test('only active officials, unless the request says otherwise or names one', () => {
  const officials = (filters, game_filters = []) => build('officials', { ...CASES[11].answer, filters, game_filters }, officialsCtx).params.Active;
  const worked = [{ field: 'date_from', values: ['2026-09-01'] }];
  assert.equal(officials([], worked), 'Active');
  assert.equal(officials([{ field: 'name', values: ['Bill Moreau'] }]), 'Active,Inactive');
  assert.equal(officials([{ field: 'status', values: ['any'] }], worked), 'Active,Inactive');
});

test('two-step: long lists go by POST and no officials never means all officials', () => {
  const plan = build('officials', CASES[10].answer, officialsCtx);
  assert.equal(withOfficials(plan, [1, 2]).method, 'GET');
  const big = withOfficials(plan, Array.from({ length: 900 }, (_, i) => 10000 + i));
  assert.equal(big.method, 'POST');
  assert.ok(toUrl(big).length > MAX_URL);
  assert.equal(withOfficials(plan, []).empty, true);
});

test('collecting officials pages through the games', async () => {
  const pages = { 0: 'Records 1 to 2 of 3 <a href="roster.asp?RID=7">x</a><a href="roster.asp?RID=8">y</a><a href="roster.asp?RID=70,8,9&PerPage=1000">all</a>', 2: 'Records 3 to 3 of 3 <a href="roster.asp?RID=8">y</a><a href="roster.asp?RID=9">z</a>' };
  assert.deepEqual(await collectOfficials({ params: {} }, async (p) => pages[p.params.start]), ['7', '8', '9']);
  assert.deepEqual(await collectOfficials({ params: {} }, async () => 'No games'), []);
});

test('the calendar handed to the model', () => {
  const u = userPrompt('x', TODAY);
  assert.match(u, /Tuesday, 2026-12-29\. This weekend: 2027-01-02 to 2027-01-03/);
  assert.match(u, /2026-10-03/);
  assert.match(userPrompt('x', '2027-01-03'), /This weekend: 2027-01-02 to 2027-01-03/);
});

test('a date without a year is never read as more than a year back', () => {
  const answer = (from, to, assumptions = []) => ({ filters: [], game_filters: [{ field: 'date_from', values: [from] }, { field: 'date_to', values: [to] }], assumptions });
  const range = (a, q, today = TODAY) => fixYears(a, q, today).game_filters.map((f) => f.values[0]);
  const q = CASES.find((c) => c.query.includes('last login')).query;
  // The miss seen on the live site, 2026-12-29.
  const fixed = fixYears(answer('2025-12-01', '2025-12-07', ['First week of December means December 1 to 7, 2025']), q, TODAY);
  assert.deepEqual(fixed.game_filters.map((f) => f.values[0]), ['2026-12-01', '2026-12-07']);
  assert.deepEqual(fixed.assumptions, ['First week of December means December 1 to 7, 2026']);
  // Left alone: right already, a year or older period asked for, or a range reaching into the year.
  assert.deepEqual(range(answer('2026-12-01', '2026-12-07'), q), ['2026-12-01', '2026-12-07']);
  for (const typed of ['first week of December 2025', 'the first week of last December', 'games on 12/1/25']) assert.deepEqual(range(answer('2025-12-01', '2025-12-07'), typed), ['2025-12-01', '2025-12-07'], typed);
  assert.deepEqual(range(answer('2025-12-01', '2026-02-28'), 'games in winter'), ['2025-12-01', '2026-02-28']);
  // Words like "last" that aren't about dates don't switch the check off.
  for (const typed of ['December games by last name', 'who last logged in, with December games', 'officials 16 years old with December games', 'December games past 5 pm', 'games on 12/1', 'December games last updated by Dana']) assert.deepEqual(range(answer('2025-12-01', '2025-12-07'), typed), ['2026-12-01', '2026-12-07'], typed);
  for (const typed of ['last login for officials who worked last December', 'games in the past 2 years', 'December games two years ago']) assert.deepEqual(range(answer('2025-12-01', '2025-12-07'), typed), ['2025-12-01', '2025-12-07'], typed);
  // In January, December is last year's and stays.
  assert.deepEqual(range(answer('2025-12-01', '2025-12-31'), 'games in December', '2026-01-10'), ['2025-12-01', '2025-12-31']);
  assert.deepEqual(range(answer('2024-02-01', '2024-02-29'), 'games in February'), ['2026-02-01', '2026-02-28']);
});

test('the year check is on for every sample query that leaves the year out', () => {
  for (const { query } of CASES.filter((c) => !/20\d\d/.test(c.query))) {
    const old = { filters: [{ field: 'date_from', values: ['2025-12-01'] }], assumptions: [] };
    assert.equal(fixYears(old, query, TODAY).filters[0].values[0], '2026-12-01', query);
  }
});

test('history: newest first, repeats move up, ten kept', () => {
  let list = [];
  for (let i = 1; i <= 12; i++) list = remember(list, { query: `q${i}` });
  assert.equal(list.length, HISTORY_SIZE);
  assert.deepEqual([list[0].query, list.at(-1).query], ['q12', 'q3']);
  list = remember(list, { query: ' Q5 ' });
  assert.deepEqual([list.length, list[0].query, list.filter((e) => /5/.test(e.query)).length], [10, ' Q5 ', 1]);
});

test('history: an answer is reused only on its own day and build', () => {
  const e = { day: '2026-12-30', build: 'a' };
  assert.ok(canReuse(e, '2026-12-30', 'a'));
  assert.ok(!canReuse(e, '2026-12-31', 'a'));
  assert.ok(!canReuse(e, '2026-12-30', 'b'));
});

test('a remembered person who is gone never drops the name filter', () => {
  const answer = { ...CASES.find((c) => c.query.includes('Moreau')).answer, filters: [{ field: 'name', values: ['Kowalczyk'] }] };
  const plan = build('officials', answer, { ...officialsCtx, picks: { 'name:Kowalczyk': '99999999' } });
  assert.equal(plan.choices.length, 1);
});

test('a named official is found even if inactive, unless a status is asked for', () => {
  const named = CASES.find((c) => c.query === 'Show Bill Moreau').answer;
  assert.equal(build('officials', named, officialsCtx).params.Active, 'Active,Inactive');
  const asked = { ...named, filters: [...named.filters, { field: 'status', values: ['active'] }] };
  assert.equal(build('officials', asked, officialsCtx).params.Active, 'Active');
});

test('a request for the other page is read again there, once', async () => {
  const calls = [];
  const ask = (reply) => async (page, settled) => { calls.push([page, settled]); return { page: reply, by: page }; };
  assert.deepEqual(await route(ask('games'), 'games'), { page: 'games', answer: { page: 'games', by: 'games' } });
  assert.equal((await route(ask('officials'), 'games')).answer.by, 'officials');
  assert.deepEqual(calls, [['games', false], ['games', false], ['officials', true]]);
});

test('the model is asked for the page only while it is undecided', () => {
  for (const page of ['games', 'officials']) {
    const ctx = { ...(page === 'games' ? gamesCtx : officialsCtx), competitions: [] };
    assert.ok(systemPrompt(page, ctx).startsWith(systemPrompt(page, ctx, true)));
    assert.ok(!systemPrompt(page, ctx, true).includes('"page"'));
    assert.equal(routed(SCHEMAS[page]).required[0], 'page'); assert.ok(!SCHEMAS[page].required.includes('page'));
  }
});

test('latest games: counts them, then starts that far from the end', async () => {
  const plan = { params: { numgames: 10, AltSort: 'Date/Time' }, latest: 10 };
  const asked = [];
  const page = (html) => async (p) => { asked.push(p.params.numgames); return html; };
  const many = await latestGames(plan, page('Records <b>1</b> to 25 of 1,152'));
  assert.deepEqual([many.params.start, many.params.numgames, many.firstRecord], [1142, 10, 1143]);
  assert.equal((await latestGames(plan, page('Records 1 to 4 of 4'))).params.start, 0);
  assert.equal((await latestGames(plan, page('nothing found'))).params.numgames, undefined);
  assert.deepEqual(asked, [25, 25, 25]);
});

test('latest games are always a list in date order', () => {
  const answer = CASES.find((c) => c.latest === 10).answer;
  const { params } = build('games', { ...answer, display: { ...answer.display, view: 'calendar', sort: 'location, date' } }, gamesCtx);
  assert.deepEqual([params.GameView, params.AltSort], [0, 'Date/Time']);
});

test('latest games never include ones still to come', () => {
  const ask = (filters, latest = true) => endToday({ filters: list(filters), display: { latest } }, TODAY).filters.find((f) => f.field === 'date_to')?.values[0];
  assert.equal(ask({ official: 'X' }), TODAY);
  assert.equal(ask({ date_from: '2026-10-01' }), TODAY);
  assert.equal(ask({ date_to: '2026-10-31' }), '2026-10-31');
  assert.equal(ask({ date_from: '2027-01-02' }), undefined);
  assert.equal(ask({ official: 'X' }, false), undefined);
});
