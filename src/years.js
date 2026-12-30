// A date typed without a year means the nearest one, which is never more than a year back.
// The model occasionally picks a year too early ("first week of December", asked on
// December 29, came back as last year), so the code checks.

// Wording that can reach further back, or names a year itself.
const FAR_BACK = /\b(19|20)\d\d\b|\d\/\d{1,2}\/\d\d\b|'\d\d\b|\b(last|previous|prior|past|ago|since|years?|seasons?|history|earlier|all time|ever)\b/i;
// The same words where they say nothing about how far back to look.
const HARMLESS = /\blast[\s-]+(log(ged|s)?[\s-]*(in|on)s?|sign(ed)?[\s-]*(in|on)s?|names?|(up)?dated?|changed?|modified|edited|active)\b|\bservice years?\b|\byears?[\s-]+(old|of age|of service)\b|\b(past|prior to|earlier than) \d{1,2}(:\d\d)?\s*([ap]\.?m\b|o'clock)|\blast game\b|\b(last|past|previous) \d+ ((?!years?\b|seasons?\b)[\w']+ ){0,3}games\b/gi;
const DATE_FIELDS = /_(from|to)$/;
const ISO = /^\d{4}-\d\d-\d\d$/;

const addYears = (day, n) => {
  const y = Number(day.slice(0, 4)) + n, rest = day.slice(4);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return `${y}${rest === '-02-29' && !leap ? '-02-28' : rest}`;
};

// Returns the answer with any such dates moved forward by whole years, notes included.
export function fixYears(answer, query, today) {
  if (FAR_BACK.test(query.replace(HARMLESS, ' '))) return answer;
  const oldest = addYears(today, -1);
  let shifted = 0, years = [];
  const fix = (filters) => {
    const isDate = (f) => DATE_FIELDS.test(f.field) && f.values.length === 1 && ISO.test(f.values[0]);
    const days = filters.filter(isDate).map((f) => f.values[0]).sort();
    // The whole range has to be too old: one that ends within the year was read as intended.
    if (!days.length || days.at(-1) > oldest) return filters;
    let n = 1;
    while (addYears(days.at(-1), n) <= oldest) n++;
    shifted = n; years = [...years, ...days.map((d) => d.slice(0, 4))];
    return filters.map((f) => (isDate(f) ? { ...f, values: [addYears(f.values[0], n)] } : f));
  };
  const out = { ...answer, filters: fix(answer.filters), ...(answer.game_filters && { game_filters: fix(answer.game_filters) }) };
  if (!shifted) return answer;
  out.assumptions = answer.assumptions.map((t) => t.replace(/\b20\d\d\b/g, (y) => (years.includes(y) ? String(Number(y) + shifted) : y)));
  return out;
}
