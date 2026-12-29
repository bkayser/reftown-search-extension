// Reads what the interpreter needs off RefTown's own pages. Takes a Document; no network.

export const searchForm = (doc) => doc.querySelector('form[name="SearchForm"]');

// { Param: [{ value, label }] } for every menu on the search form.
export function readOptions(doc) {
  const out = {};
  for (const s of searchForm(doc)?.querySelectorAll('select[name]') ?? []) {
    out[s.name] = [...s.options].map((o) => ({ value: o.value, label: o.textContent.trim() })).filter((o) => o.value !== '' && o.label);
  }
  return out;
}

// The Games page fills its name pickers from arrays in an inline script:
//   SN/SID   names and ids of teams, competitions and locations together
//   SIP, SIL, SIH, SIV   1 where that entry is a payor, location, home or visiting team
//   ON/OID   officials
// Content scripts can't see page variables, so this reads the script's text.
export function readDirectory(doc) {
  const text = [...doc.querySelectorAll('script:not([src])')].map((s) => s.textContent).filter((t) => /\bSI?[DNPLHV]+\s*=|\bO(N|ID)\s*=/.test(t)).join('\n');
  // Each is declared empty and then assigned, so take the longest.
  const literal = (name) => [...text.matchAll(new RegExp(`\\b${name}\\s*=\\s*\\[(.*?)\\];`, 'gs'))].map((m) => m[1]).sort((a, b) => b.length - a.length)[0] ?? '';
  const values = (name) => JSON.parse(`[${literal(name).trim().replace(/,$/, '')}]`);
  const flags = (name) => literal(name).split(',').map((x) => x.trim() === '1');   // sparse: [,,1,,1]
  const pair = (names, ids, what) => {
    const n = values(names), i = values(ids);
    if (!n.length || n.length !== i.length) throw new Error(`I couldn't read the list of ${what} from RefTown's Games page.`);
    return n.map((name, k) => ({ id: String(i[k]), name }));
  };
  const entries = pair('SN', 'SID', 'teams and locations');
  const having = (name) => { const f = flags(name); return entries.filter((_, k) => f[k]); };
  return { payors: having('SIP'), locations: having('SIL'), homes: having('SIH'), visitors: having('SIV'), officials: pair('ON', 'OID', 'officials') };
}
