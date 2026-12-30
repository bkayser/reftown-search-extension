// Turns the model's answer into a RefTown request. No network, no DOM.
//
// ctx.options    { Param: [{ value, label }] } read from the live form's menus
// ctx.gameOptions  same for the Games form, when the page is Officials
// ctx.directory  { payors, homes, visitors, locations, officials }: [{ id, name }]
//
// Returns { target, method, params, collect?, problems, choices }.
//   collect   a games search whose officials must be gathered first (Officials page only)
//   latest    show only this many games, from the end of the list (see latestGames in collect.js)
//   problems  text for the person; nothing should run while there are any
//   choices   [{ field, typed, matches }] where a name fits several people
//   matched   text naming each person a typed name was taken to mean, when it isn't obvious
//
// ctx.picks  { 'field:typed name': id }, the person's answers to earlier choices

import { GAME_FIELDS, OFFICIAL_FIELDS, LICENSES, GAME_VIEWS, GAME_SORTS, GAME_OPTIONS, OFFICIAL_COLUMNS, OFFICIAL_SORTS, DEFAULT_COLUMNS } from './fields.js';
import { matchPerson, matchEntries, norm } from './names.js';

// RefTown answers 404 to long URLs (5,316 characters failed, 1,773 worked). Its own pages
// switch to POST for long ID lists, and so do we.
export const MAX_URL = 1800;

// Stands in for a missing start date, since only a full range was checked on the live site.
const LONG_AGO = '1/1/2000';

const usDate = (iso) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso);
  if (!m) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(+d) || d.toISOString().slice(0, 10) !== iso) return null;
  return `${+m[2]}/${+m[3]}/${m[1]}`;
};
const clock = (hhmm) => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  return m && `${(+m[1] % 12) || 12}:${m[2]} ${+m[1] < 12 ? 'AM' : 'PM'}`;
};

function compile(filters, fields, ctx, options, out) {
  const { params, problems, choices, matched } = out;
  const bad = (field, v) => problems.push(`I don't recognize "${v}" as a value for ${field.replace(/_/g, ' ')}.`);
  const set = (k, v) => {
    if (k in params && String(params[k]) !== String(v)) problems.push(`The request sets ${k} twice.`);
    params[k] = v;
  };
  const person = (field, typed, people) => {
    const picked = ctx.picks?.[`${field}:${typed}`];
    // A pick kept from an earlier day may since have left the list; then match the name afresh.
    const known = picked !== undefined && people.find((p) => String(p.id) === String(picked));
    if (known) return known;
    const hits = matchPerson(typed, people);
    if (!hits.length) problems.push(`I can't find anyone named "${typed}".`);
    if (hits.length > 1) choices.push({ field, typed, matches: hits.map(({ id, name }) => ({ id, name })) });
    if (hits.length !== 1) return null;
    if (hits[0].score < 0.999) matched.push(`"${typed}" is ${hits[0].name}`);
    return hits[0];
  };
  const menu = (field, param, v) => {
    const hit = (options[param] ?? []).find((o) => norm(o.label) === norm(v));
    if (!hit) bad(field, v);
    return hit?.value;
  };
  const entries = (field, v, list) => {
    const hits = matchEntries(v, list);
    if (!hits.length) problems.push(`I can't find ${field.replace(/_/g, ' ')} "${v}".`);
    return hits.map((h) => h.id);
  };
  const near = (values, field) => {
    const [miles, zip] = values;
    if (values.length !== 2 || !(Number(miles) > 0) || !/^\d{5}$/.test(zip)) return bad(field, values.join(', '));
    set('DrvDistance', Number(miles)); set('DrvFrom', zip);
  };

  let from, to;
  for (const { field, values } of filters) {
    const f = Object.hasOwn(fields, field) ? fields[field] : null;
    if (!f || !values.length) { problems.push(`The filter "${field}" came back without a usable value.`); continue; }
    const one = () => { if (values.length > 1) bad(field, values.join(', ')); return values[0]; };

    if (f.kind === 'menu') {
      const ids = values.map((v) => f.people
        ? person(field, v, (options[f.param] ?? []).map((o) => ({ id: o.value, name: o.label })))?.id
        : menu(field, f.param, v)).filter((x) => x !== undefined);
      if (ids.length) set(f.param, [...new Set(ids)].join(','));
    } else if (f.kind === 'lookup') {
      const list = ctx.directory[f.list] ?? [];
      const ids = f.list === 'officials' ? values.map((v) => person(field, v, list)?.id).filter((x) => x !== undefined)
        : values.flatMap((v) => entries(field, v, list));
      if (ids.length) set(f.param, [...new Set(ids)].join(','));
    } else if (f.kind === 'text') set(f.param, one());
    else if (f.kind === 'date') { const d = usDate(one()); d ? set(f.param, d) : bad(field, values[0]); }
    else if (f.kind === 'time') { const c = clock(one()); c ? set(f.param, c) : bad(field, values[0]); }
    else if (f.kind === 'int') { /^\d+$/.test(one()) ? set(f.param, Number(values[0])) : bad(field, values[0]); }
    else if (f.kind === 'flag') {
      for (const v of values) f.words[v] ? Object.entries(f.words[v]).forEach(([k, x]) => set(k, x)) : bad(field, v);
    } else if (field === 'date_from' || field === 'date_to') {
      if (!usDate(one())) bad(field, values[0]); else if (field === 'date_from') from = values[0]; else to = values[0];
    } else if (field === 'near') near(values, field);
    else if (field === 'open_duty') {
      set('Unassigned', 1);
      const duties = values.filter((v) => v !== 'any').map((v) => menu(field, 'DutyTitle', v)).filter((x) => x !== undefined);
      if (duties.length && !values.includes('any')) set('DutyTitle', duties.join(','));
    } else if (field === 'team') {
      const home = values.flatMap((v) => matchEntries(v, ctx.directory.homes ?? []).map((h) => h.id));
      const away = values.flatMap((v) => matchEntries(v, ctx.directory.visitors ?? []).map((h) => h.id));
      if (!home.length && !away.length) problems.push(`I can't find a team or club named "${values.join('" or "')}".`);
      out.eitherSide = true;
      if (home.length) set('Home', [...new Set(home)].join(','));
      if (away.length) set('Visitor', [...new Set(away)].join(','));
      set('schoolor', 1);
    } else if (field === 'name') {
      const hits = values.map((v) => person(field, v, ctx.directory.officials ?? [])).filter(Boolean);
      if (hits.length) set('RID', hits.map((h) => h.id).join(','));
    } else if (field === 'has_license' || field === 'no_license') {
      for (const v of values) LICENSES[v] ? set(`USSF_${LICENSES[v]}`, field === 'has_license' ? 'Yes' : 'No') : bad(field, v);
    }
  }

  // schoolor=1 makes RefTown match any of payor, location, home and visitor, so an
  // either-side team search cannot be narrowed by a competition or a location.
  if (out.eitherSide && ['Payor', 'Location'].some((k) => k in params)) {
    problems.push('RefTown can\'t combine "either side" team searches with a competition or location. Say whether the team is home or visiting.');
  }
  if (fields === GAME_FIELDS) {
    if (from && to && from > to) problems.push('The start date is after the end date.');
    if (from && from === to) Object.assign(params, { datequal: 'On', Date: usDate(from) });
    else if (from || to) Object.assign(params, { datequal: 'Between', Date: from ? usDate(from) : LONG_AGO, ...(to && { Date2: usDate(to) }) });
    else params.datequal = 'All Dates';
  }
}

export function toUrl({ target, params }) {
  return `${target}?${new URLSearchParams(params)}`;
}

function finish(plan) {
  plan.method = toUrl(plan).length > MAX_URL ? 'POST' : 'GET';
  return plan;
}

export function buildGames(answer, ctx) {
  const out = { target: 'games.asp', params: { Search: 'Search' }, problems: [], choices: [], matched: [] };
  compile(answer.filters, GAME_FIELDS, ctx, ctx.options, out);
  const d = answer.display;
  Object.assign(out.params, { GameView: GAME_VIEWS[d.view] ?? 0, AltSort: GAME_SORTS[d.sort] ?? 'Date/Time' });
  for (const o of d.options) Object.assign(out.params, GAME_OPTIONS[o]);
  if (d.page_size > 0) out.params.numgames = d.page_size;
  if (d.latest && d.page_size > 0) {
    out.latest = d.page_size;
    // The end of the list is only the latest games when it is a list, in date order.
    out.params.AltSort = 'Date/Time';
    if (d.view !== 'flat list') out.params.GameView = GAME_VIEWS.list;
  }
  return finish(out);
}

export function buildOfficials(answer, ctx) {
  const out = { target: 'roster.asp', params: { Search: 'Search', Active: 'Active' }, problems: [], choices: [], matched: [] };
  // Active officials only, unless the request says otherwise (Bill, 2026-12-29) or names the
  // person, who may have gone inactive since the game they were seen on (Bill, 2026-12-30).
  const has = (field) => answer.filters.some((f) => f.field === field);
  if (has('status')) delete out.params.Active;
  else if (has('name')) out.params.Active = 'Active,Inactive';
  compile(answer.filters, OFFICIAL_FIELDS, ctx, ctx.options, out);
  out.params.Active ??= 'Active';

  const d = answer.display;
  const columns = d.columns_mode === 'only' ? d.columns : [...DEFAULT_COLUMNS, ...(d.columns_mode === 'add' ? d.columns : [])];
  for (const c of columns) Object.assign(out.params, OFFICIAL_COLUMNS[c]);
  out.params.order = OFFICIAL_SORTS[d.sort] ?? 'LASTNAME';
  out.params.PerPage = d.page_size > 0 ? d.page_size : 100;

  if (answer.game_filters.length) {
    const games = { target: 'games.asp', params: { Search: 'Search' }, problems: out.problems, choices: out.choices, matched: out.matched };
    compile(answer.game_filters, GAME_FIELDS, ctx, ctx.gameOptions ?? ctx.options, games);
    Object.assign(games.params, { GameView: 0, numgames: 500 });
    out.collect = { target: games.target, params: games.params, method: toUrl(games).length > MAX_URL ? 'POST' : 'GET' };
  }
  return finish(out);
}

export const build = (page, answer, ctx) => (page === 'games' ? buildGames : buildOfficials)(answer, ctx);

// Second half of a two-step search: restrict the roster to the officials found.
export function withOfficials(plan, ids) {
  const named = plan.params.RID ? new Set(String(plan.params.RID).split(',')) : null;
  const keep = [...new Set(ids.map(String))].filter((id) => !named || named.has(id));
  // An empty RID would list the whole roster.
  if (!keep.length) return { ...plan, collect: undefined, empty: true };
  return finish({ ...plan, collect: undefined, params: { ...plan.params, RID: keep.join(',') } });
}
