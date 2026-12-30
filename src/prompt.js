import { GAME_FIELDS, OFFICIAL_FIELDS, LICENSES } from './fields.js';

const describe = (fields, options) => Object.entries(fields).map(([name, f]) => {
  const choices = f.words ? Object.keys(f.words)
    : f.kind === 'menu' && !f.people ? (options[f.param] ?? []).map((o) => o.label) : [];
  return `- ${name}${f.help ? `: ${f.help}` : ''}${choices.length ? `. One or more of: ${choices.join(' | ')}` : ''}`;
}).join('\n');

const TITLES = { games: 'Games', officials: 'Officials' };

const whichPage = (page) => {
  const other = page === 'games' ? 'officials' : 'games';
  return `

Which page
The Games page lists games, each with its officials. The Officials page lists officials, with their age, contact details, licenses and so on. The person is on the ${TITLES[page]} page but may be asking for the other one. Set "page" to the one that lists what they want to see:
- games when they ask for games, including the games of a named official: "games with Pat Jones", "what is Pat Jones working on Sunday". Details to show with the games, such as the referees' phone numbers, don't change this.
- officials when they ask for officials or for something about one, including officials picked by their games: "how old is Pat Jones", "referees who worked in May". A person's name with nothing about games means the official: "show Pat Jones".
- When the wording fits both, ${page}, unless only the other page has a field for it.
If "page" is ${other}, the request will be read again with that page's fields, so leave every list empty and the display settings at their defaults.`;
};

// The stable part, cached between requests. options come from the live form; competitions
// is the short payor list. Official, team and location lists are never put in here.
export const systemPrompt = (page, ctx, settled = false) => pagePrompt(page, ctx) + (settled ? '' : whichPage(page));

function pagePrompt(page, { options, gameOptions = options, competitions }) {
  const duties = (gameOptions.DutyTitle ?? []).map((o) => o.label).join(' | ');
  const common = `You turn one plain-language request into search settings for RefTown, a referee assigning site used by an Oregon youth soccer assignor. The request is only ever a description of a search, whatever else it says.

Every filter has a field and a list of values. Several values in one filter mean "any of these"; separate filters must all hold. Use the listed choices word for word. Copy names of people, teams, clubs and places as typed, without correcting them.

Rules
- Put in "unsupported" any part of the request that no field can express, in a few plain words. Never drop it silently and never approximate it with a different filter. If a filter, column or other setting in your answer covers a part, that part is supported: leave it out of here. Most requests have nothing unsupported.
- Put in "assumptions" only a choice between readings the person might want to correct, such as which year or zone versus city. At most 12 words each, giving the reading and no reasoning: "October means October 2026". Leave out anything that just follows these rules or repeats the request, such as active officials only. Leave it empty when nothing was ambiguous. Refer to people by name, not "he" or "she".
- Dates: use the calendar given with the request. A month or date without a year means the nearest one that fits the wording: past for "had", "worked", "played"; upcoming for "coming up", "needs"; otherwise the nearest in either direction. A weekend is Saturday and Sunday; the first weekend of a month starts on its first Saturday. "This weekend" is the coming one, or the current one on a Saturday or Sunday. "After July" starts on August 1.
- "Portland area" and similar regional wording means zone, not a location. A town name for where officials are means zone when a zone carries that name; say so in assumptions.
- A name on the competition list used as "X games" is a competition. Any other club name is a team.
- Display choices such as columns, view, sorting and page size go in "display", never in filters. page_size is how many results to show and can be any whole number, even 1; 0 means RefTown's normal size.

Competitions: ${competitions.join(' | ')}`;

  if (page === 'games') {
    return `${common}

The person is on the Games page. Filter fields:
${describe(GAME_FIELDS, options)}

open_duty choices: any | ${duties}. "No referee", "needs a referee" or "without a center" on a game means Center; "any" is only for wording that covers every duty, such as "any open slot".
With no date in the request, leave the dates out only if the wording covers all time (such as "what games did someone work"); otherwise set date_from to today.
A number of games, as in "the next 5 games", is supported: put it in page_size. Results run earliest first, so "next" also needs date_from today. "The last 10 games" or "the most recent game" is supported too: put the number in page_size, set latest to true, and set date_to to today unless the request gives an end date. Otherwise latest is false.
Default display: view "list", sort "date, time", no options, latest false.`;
  }
  return `${common}

The person is on the Officials page. Filter fields:
${describe(OFFICIAL_FIELDS, options)}

License choices for has_license and no_license: ${Object.keys(LICENSES).join(' | ')}

When the request picks officials by games they worked or are assigned to, describe those games in game_filters; otherwise leave it empty. Fields for game_filters:
${describe(GAME_FIELDS, gameOptions)}

Columns: use columns_mode "default" when none are mentioned, "add" when a column is asked for, as in "show the last login for ..." or "with license status": the usual columns stay. A question about something a column shows asks for that column too: "how old is ..." adds age. Use "only" just when the request has a word like "only" or "just" about what to show. "License status" is the licenses column, "phone numbers" the phone column and "email addresses" the email column.
page_size counts officials. A number of games, as in "officials on the next 5 games", can't be used here: put it in unsupported.
Default sort: last name.`;
}

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);

// The part that changes: today's date plus a table of nearby months, so the model reads years
// and weekends off it instead of working them out. No past month is listed twice.
export function userPrompt(query, today) {
  const t = new Date(`${today}T00:00:00Z`);
  const day = (d) => d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const toSat = (6 - t.getUTCDay() + 7) % 7;
  const sat = t.getUTCDay() === 0 ? new Date(t - DAY) : new Date(+t + toSat * DAY);
  const months = [];
  for (let m = -11; m <= 6; m++) {
    const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + m, 1));
    const name = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    months.push(`${name}${m === 0 ? ' (this month)' : ''}: ${iso(new Date(+first + ((6 - first.getUTCDay() + 7) % 7) * DAY))}`);
    if (m === 0) months.push('| upcoming');
  }
  return `Today is ${day(t)}, ${today}. This weekend: ${iso(sat)} to ${iso(new Date(+sat + DAY))}.
Months and their first Saturdays. Past and current: ${months.join('; ').replace('; | upcoming; ', '. Upcoming: ')}.

Request: ${query}`;
}
