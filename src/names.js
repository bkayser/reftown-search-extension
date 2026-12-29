// Matching typed names to RefTown's own lists. Runs in the browser; the lists never leave it.

const NICKNAMES = [
  ['joe', 'joseph', 'joey'], ['bill', 'william', 'will', 'billy'], ['jeff', 'jeffrey', 'geoffrey'], ['mike', 'michael'],
  ['bob', 'robert', 'rob', 'bobby'], ['dave', 'david'], ['dan', 'daniel', 'danny'], ['tom', 'thomas'], ['jim', 'james', 'jimmy'],
  ['chris', 'christopher', 'christian', 'christine', 'christina'], ['matt', 'matthew'], ['steve', 'steven', 'stephen'],
  ['tony', 'anthony'], ['nick', 'nicholas'], ['alex', 'alexander', 'alexandra', 'alejandro'], ['sam', 'samuel', 'samantha'],
  ['ben', 'benjamin'], ['kate', 'katherine', 'kathryn', 'katie', 'kathy'], ['liz', 'elizabeth', 'beth'], ['jen', 'jennifer', 'jenny'],
  ['andy', 'andrew', 'drew'], ['greg', 'gregory'], ['ken', 'kenneth'], ['ed', 'edward', 'eddie'], ['pat', 'patrick', 'patricia'],
  ['rick', 'richard', 'rich', 'dick'], ['ron', 'ronald'], ['tim', 'timothy'], ['josh', 'joshua'], ['zach', 'zachary', 'zack'],
  ['jon', 'jonathan', 'john'], ['charlie', 'charles', 'chuck'], ['sue', 'susan'], ['abby', 'abigail'], ['maddie', 'madeline', 'madison'],
];

export const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const sameFirst = (a, b) => a === b || NICKNAMES.some((g) => g.includes(a) && g.includes(b));

// 0 = no match, 1 = exact. Long words may differ by two letters, short ones by none.
function wordScore(typed, actual, first) {
  if (typed === actual) return 1;
  if (first && sameFirst(typed, actual)) return 0.95;
  const allowed = typed.length >= 7 ? 2 : typed.length >= 5 ? 1 : 0;
  const d = editDistance(typed, actual);
  if (d <= allowed) return 0.9 - 0.1 * d;
  return typed.length >= 3 && actual.startsWith(typed) ? 0.7 : 0;
}

// people: [{ id, name: 'Last, First "Nick"' }]. Returns every equally good best match, so
// the caller can ask when there is more than one.
export function matchPerson(typed, people) {
  const words = norm(typed).split(' ').filter(Boolean);
  if (!words.length) return [];
  const scored = [];
  for (const p of people) {
    const [last = '', first = ''] = p.name.split(',').map(norm);
    const lastWords = last.split(' '), firstWords = first.split(' ');
    let total = 0;
    for (const w of words) {
      const best = Math.max(...lastWords.map((x) => wordScore(w, x, false)), ...firstWords.map((x) => wordScore(w, x, true)));
      if (!best) { total = 0; break; }
      total += best;
    }
    if (total) scored.push({ ...p, score: total / words.length });
  }
  const top = Math.max(0, ...scored.map((s) => s.score));
  return scored.filter((s) => s.score >= top - 0.001);
}

// Teams, competitions and locations. A club name matches every team that starts with it.
export function matchEntries(typed, entries) {
  const t = norm(typed);
  if (!t) return [];
  const named = entries.map((e) => ({ ...e, n: norm(e.name) }));
  for (const test of [(n) => n === t, (n) => n.startsWith(t + ' '), (n) => ` ${n} `.includes(` ${t} `)]) {
    const hit = named.filter((e) => test(e.n));
    if (hit.length) return hit;
  }
  const close = named.filter((e) => t.length >= 6 && editDistance(t, e.n.slice(0, t.length)) <= 2);
  return close;
}
