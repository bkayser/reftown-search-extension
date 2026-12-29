import test from 'node:test';
import assert from 'node:assert/strict';
import { build, withOfficials, MAX_URL, toUrl } from '../src/build.js';
import { matchPerson } from '../src/names.js';
import { collectOfficials } from '../src/collect.js';
import { userPrompt } from '../src/prompt.js';
import { CASES, TODAY } from '../eval/cases.js';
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

test('spelling: close is accepted, different people are kept apart', () => {
  assert.deepEqual(matchPerson('Joe Kowalczik', directory.officials).map((x) => x.id), ['501']);
  assert.deepEqual(matchPerson('Kowalczyk', directory.officials).length, 2);
});

test('only active officials, unless the request says otherwise', () => {
  const officials = (filters, game_filters = []) => build('officials', { ...CASES[11].answer, filters, game_filters }, officialsCtx).params.Active;
  const worked = [{ field: 'date_from', values: ['2026-09-01'] }];
  assert.equal(officials([], worked), 'Active');
  assert.equal(officials([{ field: 'name', values: ['Bill Moreau'] }]), 'Active');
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
