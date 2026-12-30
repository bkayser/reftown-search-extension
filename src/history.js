// Recent searches, newest first. No storage and no DOM: extension/background.js keeps the lists.
//
// An entry is { query, day, build, answer, picks, skip }: what was typed, the day and the
// extension build it was interpreted with, the model's answer, and the person's replies to
// the questions that came up (see run() in extension/content.js).

export const HISTORY_SIZE = 10;

const key = (query) => query.trim().replace(/\s+/g, ' ').toLowerCase();

export const remember = (list, entry) => [entry, ...list.filter((e) => key(e.query) !== key(entry.query))].slice(0, HISTORY_SIZE);

// A saved answer holds actual dates, worked out from the day it was asked, so it is only good
// for that day. A new build may have a different prompt or schema, so it asks again too.
export const canReuse = (entry, day, build) => entry.day === day && entry.build === build;
