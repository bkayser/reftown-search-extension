// Bill's twelve sample queries (2026-12-29) and a few more, with made-up names in place of
// real people: the answer the model should give, and the parameters that answer must build.
const g = (filters, display = {}) => ({ filters: list(filters), display: { view: 'list', sort: 'date, time', options: [], page_size: 0, latest: false, ...display }, assumptions: [], unsupported: [] });
const o = (filters, games = {}, display = {}) => ({ filters: list(filters), game_filters: list(games), display: { columns_mode: 'default', columns: [], sort: 'last name', page_size: 0, ...display }, assumptions: [], unsupported: [] });
export const list = (f) => Object.entries(f).map(([field, v]) => ({ field, values: [].concat(v) }));
const oct = { date_from: '2026-10-01', date_to: '2026-10-31' };
const between = (Date, Date2) => ({ datequal: 'Between', Date, Date2 });

export const TODAY = '2026-12-29';
export const CASES = [
  { page: 'games', query: 'Show games after 5 pm in the Portland area the first weekend in October',
    answer: g({ date_from: '2026-10-03', date_to: '2026-10-04', time_from: '17:00', zone: 'Portland Metro' }),
    params: { ...between('10/3/2026', '10/4/2026'), Time1: '5:00 PM', Zone: '11' } },
  { page: 'games', query: 'Show OYSA games in October that had an open center in a flat list',
    answer: g({ ...oct, competition: 'OYSA', open_duty: 'Center' }, { view: 'flat list' }),
    params: { ...between('10/1/2026', '10/31/2026'), Payor: '15863,7097,15853', Unassigned: 1, DutyTitle: '1', GameView: 88 } },
  { page: 'games', query: 'What games did Joe Kowalczik officiate fo NCSC?',
    answer: g({ official: 'Joe Kowalczik', competition: 'NCSC' }),
    // "Did" can also be read as games up to today.
    also: [{ filters: { official: 'Joe Kowalczik', competition: 'NCSC', date_to: TODAY } }],
    params: { datequal: 'All Dates', Official: '501', Payor: '18159' } },
  { page: 'games', query: 'Show all games in November assigned by Jeff Lindqvist.',
    answer: g({ date_from: '2026-11-01', date_to: '2026-11-30', assigned_by: 'Jeff Lindqvist' }),
    params: { ...between('11/1/2026', '11/30/2026'), AssignedBy: '901' } },
  { page: 'games', query: 'Show all solo games played in September that did not have a referee',
    answer: g({ date_from: '2026-09-01', date_to: '2026-09-30', crew: 'Single', open_duty: 'Center' }),
    params: { ...between('9/1/2026', '9/30/2026'), CrewType: '1', Unassigned: 1, DutyTitle: '1' } },
  { page: 'games', query: 'Show CUSC games in October sorted by location then date',
    answer: g({ ...oct, competition: 'CUSC' }, { sort: 'location, date' }),
    params: { ...between('10/1/2026', '10/31/2026'), Payor: '18125', AltSort: 'Location' } },

  { page: 'officials', query: 'Show officials between the ages of 18 and 24 who live within 2 miles of 97222.',
    answer: o({ age_min: '18', age_max: '24', near: ['2', '97222'] }),
    params: { Active: 'Active', minage: 18, maxage: 24, DrvDistance: 2, DrvFrom: '97222' } },
  { page: 'officials', query: 'Show all officials who have games coming up this weekend in OYSA',
    answer: o({}, { date_from: '2027-01-02', date_to: '2027-01-03', competition: 'OYSA' }),
    params: { Active: 'Active' }, collect: { ...between('1/2/2027', '1/3/2027'), Payor: '15863,7097,15853' } },
  { page: 'officials', query: 'Show all officials in Eugene who were added after July 2026',
    answer: o({ zone: 'Eugene', added_from: '2026-08-01' }, {}, {}), also: [{ display: { columns_mode: 'add', columns: ['account created'] } }],
    params: { Active: 'Active', Zone: '5', CDate: '8/1/2026' } },
  { page: 'officials', query: 'Show the last login for all referees who had game assignments the first week of December',
    answer: o({}, { date_from: '2026-12-01', date_to: '2026-12-07' }, { columns_mode: 'add', columns: ['last login'] }),
    params: { ShowStatus3: 3, ShowEmail: 1 }, collect: between('12/1/2026', '12/7/2026') },
  { page: 'officials', query: 'Show only the age, phone number, email addresses and license status of referees under the age of 18 who worked games in September.',
    answer: o({ age_max: '17' }, { date_from: '2026-09-01', date_to: '2026-09-30' }, { columns_mode: 'only', columns: ['age', 'phone', 'email', 'licenses'] }),
    params: { maxage: 17, ShowDoB: 1, Showphone: 1, ShowEmail: 1, USSF_Show: 5 }, absent: ['ShowPhoto', 'ShowAddr', 'ShowZones', 'ShowLevels'],
    collect: between('9/1/2026', '9/30/2026') },
  { page: 'officials', query: 'Show Bill Moreau',
    answer: o({ name: 'Bill Moreau' }), params: { RID: '503', Active: 'Active,Inactive' } },

  { page: 'games', query: 'show the next 5 games',
    answer: g({ date_from: TODAY }, { page_size: 5 }), params: { datequal: 'Between', Date: '12/29/2026', numgames: 5 } },
  { page: 'games', query: 'what is the next CUSC game that needs a referee',
    answer: g({ date_from: TODAY, competition: 'CUSC', open_duty: 'Center' }, { page_size: 1 }),
    params: { Date: '12/29/2026', Payor: '18125', Unassigned: 1, DutyTitle: '1', numgames: 1 } },

  // Not from Bill: written after the prompt, to see how it does on requests it wasn't built around.
  { page: 'games', query: 'which games this weekend still need an AR2',
    answer: g({ date_from: '2027-01-02', date_to: '2027-01-03', open_duty: 'AR2' }),
    params: { ...between('1/2/2027', '1/3/2027'), Unassigned: 1, DutyTitle: '3' } },
  { page: 'games', query: 'Westside Metros U12 girls home games in September',
    answer: g({ date_from: '2026-09-01', date_to: '2026-09-30', home: 'Westside Metros', age_group: 'U12', gender: 'Girls' }),
    params: { ...between('9/1/2026', '9/30/2026'), Home: '301,302', Level: '57', Type: '2' } },
  { page: 'officials', query: 'inactive officials in Salem',
    answer: o({ status: 'inactive', zone: 'Salem' }), params: { Active: 'Inactive', Zone: '15' } },
  // RefTown can't search on this, so the right answer is to say so.
  { page: 'officials', query: 'Which officials in Eugene are available this Saturday?', unsupported: true,
    answer: o({ zone: 'Eugene' }), params: { Active: 'Active', Zone: '5' } },

  // Which page a request belongs on. Every case above is asked from both pages too.
  { page: 'games', query: 'Show games with Bill Moreau',
    answer: g({ official: 'Bill Moreau' }), also: [{ filters: { official: 'Bill Moreau', date_from: TODAY } }], params: { Official: '503' } },
  { page: 'games', query: 'What is Karen Kowalczyk working this weekend?',
    answer: g({ official: 'Karen Kowalczyk', date_from: '2027-01-02', date_to: '2027-01-03' }), params: { ...between('1/2/2027', '1/3/2027'), Official: '502' } },
  { page: 'games', query: 'games this weekend with referee phone numbers',
    answer: g({ date_from: '2027-01-02', date_to: '2027-01-03' }, { options: ['show official phone numbers'] }), params: { ...between('1/2/2027', '1/3/2027'), GameViewPN: 1 } },
  { page: 'games', query: 'CUSC this weekend', from: ['games'],   // fits both pages, so it stays where it was typed
    answer: g({ date_from: '2027-01-02', date_to: '2027-01-03', competition: 'CUSC' }), params: { ...between('1/2/2027', '1/3/2027'), Payor: '18125' } },
  { page: 'officials', query: 'How old is Karen Kowalczyk?',
    answer: o({ name: 'Karen Kowalczyk' }, {}, { columns_mode: 'add', columns: ['age'] }), also: [{ display: { columns_mode: 'only', columns: ['age'] } }],
    params: { RID: '502', Active: 'Active,Inactive', ShowDoB: 1 } },
  { page: 'officials', query: "what's Joe Kowalczyk's phone number",
    answer: o({ name: 'Joe Kowalczyk' }, {}, { columns_mode: 'add', columns: ['phone'] }), also: [{ display: { columns_mode: 'only', columns: ['phone'] } }],
    params: { RID: '501', Showphone: 1 } },
  // On Games this can only mean the players, so U08 to U17 games there would be right too.
  { page: 'officials', query: 'under 18 in Eugene', from: ['officials'],
    answer: o({ age_max: '17', zone: 'Eugene' }), params: { Active: 'Active', maxage: 17, Zone: '5' } },

  // Written after the first run, to check that fixes for its misses hold on other wording.
  { page: 'officials', query: 'When did Karen Kowalczyk last log in?',
    answer: o({ name: 'Karen Kowalczyk' }, {}, { columns_mode: 'add', columns: ['last login'] }), also: [{ display: { columns_mode: 'only', columns: ['last login'] } }],
    params: { RID: '502', ShowStatus3: 3 } },
  { page: 'games', query: 'CUSC games this weekend with a map',
    answer: g({ date_from: '2027-01-02', date_to: '2027-01-03', competition: 'CUSC' }, { options: ['show map'] }), params: { ...between('1/2/2027', '1/3/2027'), Payor: '18125', MapEn: 1 } },
  { page: 'games', query: 'NCSC games this weekend still looking for a ref',
    answer: g({ date_from: '2027-01-02', date_to: '2027-01-03', competition: 'NCSC', open_duty: 'Center' }), params: { ...between('1/2/2027', '1/3/2027'), Payor: '18159', Unassigned: 1, DutyTitle: '1' } },

  // A request like the first failed for Bill on the live site (2026-12-30).
  { page: 'games', query: '10 most recent games officiated by Karen Kowalczyk',
    answer: g({ official: 'Karen Kowalczyk', date_to: TODAY }, { page_size: 10, latest: true }), params: { ...between('1/1/2000', '12/29/2026'), Official: '502', numgames: 10 }, latest: 10 },
  { page: 'games', query: "What was Bill Moreau's last game?",
    answer: g({ official: 'Bill Moreau', date_to: TODAY }, { page_size: 1, latest: true }), params: { Date2: '12/29/2026', Official: '503', numgames: 1 }, latest: 1 },
  { page: 'games', query: 'last 5 CUSC games in October',
    answer: g({ ...oct, competition: 'CUSC' }, { page_size: 5, latest: true }), params: { ...between('10/1/2026', '10/31/2026'), Payor: '18125', numgames: 5 }, latest: 5 },
];
