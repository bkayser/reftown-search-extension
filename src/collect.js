// "Records 1 to 25 of 152" off a results page, as numbers. Null when it isn't there, as when nothing matched.
export function readRecords(text) {
  const rec = /Records?\s+([\d,]+)\s+to\s+([\d,]+)\s+of\s+([\d,]+)/i.exec(text);
  if (!rec) return null;
  const [from, to, total] = rec.slice(1).map((x) => Number(x.replace(/,/g, '')));
  return { from, to, total };
}
const stripTags = (html) => html.replace(/<[^>]+>/g, '');

// RefTown lists games earliest first only, so the latest ones are the end of the list: count
// the games, then start that far in. Without a count, lists them all rather than the wrong ones.
export async function latestGames(plan, getPage) {
  const { numgames, ...rest } = plan.params;
  const rec = readRecords(stripTags(await getPage({ ...plan, params: { ...rest, numgames: Math.max(plan.latest, 25) } })));
  if (!rec) return { ...plan, params: rest };
  const start = Math.max(0, rec.total - plan.latest);
  return { ...plan, params: { ...plan.params, start }, firstRecord: start + 1 };
}

// Gathers the officials on every page of a games search. getPage(plan) returns HTML.
export async function collectOfficials(plan, getPage, onProgress = () => {}) {
  const ids = new Set();
  for (let start = 0; ;) {
    const html = await getPage({ ...plan, params: { ...plan.params, start } });
    for (const m of html.matchAll(/roster\.asp\?RID=(\d+)(?!\d*,)/gi)) ids.add(m[1]);
    const rec = readRecords(stripTags(html));
    if (!rec) {
      if (start) throw new Error('RefTown stopped listing games partway through.');
      return [];
    }
    const { from, to, total } = rec;
    if (from !== start + 1) throw new Error(`Asked RefTown for games from ${start + 1} but got ${from}.`);
    onProgress({ done: to, total });
    if (to >= total) return [...ids];
    start = to;
  }
}
