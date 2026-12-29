// Gathers the officials on every page of a games search. getPage(plan) returns HTML.
export async function collectOfficials(plan, getPage, onProgress = () => {}) {
  const ids = new Set();
  for (let start = 0; ;) {
    const html = await getPage({ ...plan, params: { ...plan.params, start } });
    for (const m of html.matchAll(/roster\.asp\?RID=(\d+)(?!\d*,)/gi)) ids.add(m[1]);
    const rec = /Records?\s+([\d,]+)\s+to\s+([\d,]+)\s+of\s+([\d,]+)/i.exec(html.replace(/<[^>]+>/g, ''));
    if (!rec) {
      if (start) throw new Error('RefTown stopped listing games partway through.');
      return [];
    }
    const [from, to, total] = rec.slice(1).map((x) => Number(x.replace(/,/g, '')));
    if (from !== start + 1) throw new Error(`Asked RefTown for games from ${start + 1} but got ${from}.`);
    onProgress({ done: to, total });
    if (to >= total) return [...ids];
    start = to;
  }
}
