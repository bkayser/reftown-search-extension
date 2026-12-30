// Everything the interpreter may ask for, and the RefTown parameter each one becomes.
//
// kind:
//   menu    values are labels from a menu on the live form (options[param])
//   lookup  values are names matched against the page's own ID lists (directory[list])
//   text    one value, sent as typed
//   date    ISO date, sent as m/d/yyyy
//   time    HH:MM (24 h), sent as h:MM AM/PM
//   int     whole number
//   flag    a fixed set of words, each switching on fixed parameters
//   custom  handled by name in build.js

export const GAME_FIELDS = {
  date_from:   { kind: 'custom', help: 'first game date, YYYY-MM-DD' },
  date_to:     { kind: 'custom', help: 'last game date, inclusive, YYYY-MM-DD' },
  weekday:     { kind: 'menu', param: 'Weekday' },
  time_from:   { kind: 'time', param: 'Time1', help: 'earliest start, 24-hour HH:MM, inclusive: "after 5 pm" is 17:00, never 17:01' },
  time_to:     { kind: 'time', param: 'Time2', help: 'latest start, 24-hour HH:MM, inclusive: "before noon" is 12:00' },
  age_group:   { kind: 'menu', param: 'Level' },
  gender:      { kind: 'menu', param: 'Type' },
  division:    { kind: 'menu', param: 'GameLeague' },
  competition: { kind: 'lookup', param: 'Payor', list: 'payors', help: 'who pays for the games: a competition, season or club program. "OYSA" alone covers every OYSA competition' },
  team:        { kind: 'custom', help: 'club or team playing on either side' },
  home:        { kind: 'lookup', param: 'Home', list: 'homes' },
  visitor:     { kind: 'lookup', param: 'Visitor', list: 'visitors' },
  location:    { kind: 'lookup', param: 'Location', list: 'locations', help: 'a named park, school or complex' },
  zone:        { kind: 'menu', param: 'Zone', help: 'region' },
  near:        { kind: 'custom', help: 'exactly two values: miles, then zip code' },
  crew:        { kind: 'menu', param: 'CrewType', help: 'Single = one referee working alone ("solo"); Diagonal = center plus two ARs' },
  open_duty:   { kind: 'custom', help: 'games where this duty is unfilled; use "any" for any duty' },
  official:    { kind: 'lookup', param: 'Official', list: 'officials', help: 'official assigned to the game, name as typed' },
  official_level: { kind: 'menu', param: 'OfficialLevel' },
  assigned_by: { kind: 'menu', param: 'AssignedBy', people: true, help: 'assignor who made the assignment, name as typed' },
  owned_by:    { kind: 'menu', param: 'OwnedBy', people: true, help: 'assignor who owns the game, name as typed' },
  updated_by:  { kind: 'menu', param: 'UpdatedBy', people: true, help: 'person who last changed the game, name as typed' },
  assignment:  { kind: 'flag', words: {
    unaccepted: { AUnaccepted: 1 }, declined: { ADeclined: 1 }, unpublished: { Unpublished: 1 },
    'pending request': { wRequest: 1 }, 'open for self-assign': { OpenOnly: 1 } } },
  include:     { kind: 'flag', words: { postponed: { Postponed: 1 }, canceled: { Canceled: 1 } },
                 help: 'also list these; they are left out otherwise' },
  comment:     { kind: 'text', param: 'Comments', help: 'text in the game comment' },
  game_number: { kind: 'text', param: 'RID', help: 'RefTown game number' },
};

export const OFFICIAL_FIELDS = {
  name:         { kind: 'custom', help: 'an official, name as typed' },
  status:       { kind: 'flag', words: { active: { Active: 'Active' }, inactive: { Active: 'Inactive' }, any: { Active: 'Active,Inactive' } },
                  help: 'only active officials are searched without this filter, or everyone when a name is given. Use it only when the request itself mentions inactive or former officials; "all officials" still means active' },
  age_min:      { kind: 'int', param: 'minage' },
  age_max:      { kind: 'int', param: 'maxage', help: 'inclusive: "under 18" is 17' },
  gender:       { kind: 'menu', param: 'Gender' },
  city:         { kind: 'text', param: 'City', help: 'home city' },
  near:         { kind: 'custom', help: 'home address; exactly two values: miles, then zip code' },
  zone:         { kind: 'menu', param: 'Zone', help: 'region the official works in' },
  level:        { kind: 'menu', param: 'OfficialLevel' },
  payor_league: { kind: 'menu', param: 'PayorLeague', help: 'leagues the official is approved for, not games worked' },
  registration: { kind: 'menu', param: 'Registered' },
  added_from:   { kind: 'date', param: 'CDate', help: 'account created on or after' },
  added_to:     { kind: 'date', param: 'CDate2' },
  login_from:   { kind: 'date', param: 'LDate', help: 'last login on or after' },
  login_to:     { kind: 'date', param: 'LDate2' },
  has_license:  { kind: 'custom', help: 'USSF license or certification held' },
  no_license:   { kind: 'custom', help: 'USSF license or certification missing' },
};

export const LICENSES = {
  'Background Check': '1', SafeSport: '2', 'Intro to Safety': '3', 'Referee (Any)': '4',
  'National Referee': '5.05', 'National Assistant Referee': '5.06', 'Regional Referee': '5.09', Referee: '5.1',
  'Referee Mentor (Any)': '8', 'Referee Mentor': '9.1', 'Referee Coach': '9.3', Assignor: '16', Emeritus: '20', Futsal: '21',
};

// ---- presentation -----------------------------------------------------------

export const GAME_VIEWS = {
  list: 0, 'flat list': 88, calendar: 1, 'daily counts': 3, 'monthly counts': 4,
  'grouped by date': 31, 'grouped by official': 32, 'grouped by competition': 33, 'grouped by team': 34, 'grouped by location': 35,
  'grid: date by team': 20, 'grid: date by competition': 21, 'grid: date by location': 22, 'grid: date by official': 2,
  'excel export': 99,
};

// RefTown silently falls back to Date/Time for a sort that is not on its own list.
// "Location" alone orders by location, then date.
export const GAME_SORTS = {
  'date, time': 'Date/Time', 'date, location, time': 'Date/Location/Time', 'date, zone, location, time': 'Date/Zone/Location/Time',
  'date, home team, time': 'Date/Home/Time', 'location, date': 'Location', 'competition, date, time': 'Payor/Date/Time',
  'competition, location, date, time': 'Payor/Location/Date/Time', 'home team': 'Home', 'visiting team': 'Visitor',
  'date, time added': 'Date/AddedTime',
};

export const GAME_OPTIONS = {
  'hide fees': { GameViewNF: 1 }, 'show official phone numbers': { GameViewPN: 1 }, 'show map': { MapEn: 1 }, 'print format': { NoMenu: 98 },
};

export const OFFICIAL_COLUMNS = {
  photo: { ShowPhoto: 1 }, age: { ShowDoB: 1 }, gender: { ShowGen: 1 }, 'ussf id': { ShowID: 1 }, level: { ShowLevels: 1 },
  email: { ShowEmail: 1 }, address: { ShowAddr: 1 }, phone: { Showphone: 1 }, 'payor leagues': { ShowPayorLeagues: 1 },
  zone: { ShowZones: 1 }, duties: { ShowDuties: 1 }, registration: { ShowStatus1: 1 }, 'account created': { ShowStatus2: 2 },
  'last login': { ShowStatus3: 3 }, 'assignment dates': { ShowStatus4: 4 }, 'pay readiness': { ShowStatus5: 5 },
  invoices: { ShowStatus6: 6 }, mentors: { ShowMent: 1 }, 'extra info': { ShowExtra: 1 }, 'service years': { ShowYears: 1 },
  'game count': { ShowGC: 1 }, 'license summary': { USSF_Show: 3 }, licenses: { USSF_Show: 5 }, 'all license details': { USSF_Show: 9 },
};

// What RefTown itself shows on a fresh Officials page.
export const DEFAULT_COLUMNS = ['photo', 'level', 'email', 'address', 'phone', 'payor leagues', 'zone', 'game count'];

export const OFFICIAL_SORTS = {
  'last name': 'LASTNAME', 'last name, descending': 'LASTNAME DESC', 'first name': 'FIRSTNAME', city: 'CITY', zip: 'ZIP',
  email: 'EMAIL', 'account created': 'CreatedDateTime', 'last login': 'LastLogon',
};
