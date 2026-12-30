import { GAME_FIELDS, OFFICIAL_FIELDS, GAME_VIEWS, GAME_SORTS, GAME_OPTIONS, OFFICIAL_COLUMNS, OFFICIAL_SORTS } from './fields.js';

const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const oneOf = (map, ...extra) => ({ type: 'string', enum: [...extra, ...Object.keys(map)] });
const filters = (fields) => ({ type: 'array', items: obj({ field: oneOf(fields), values: { type: 'array', items: { type: 'string' } } }) });
const notes = { type: 'array', items: { type: 'string' } };
const pageSize = { type: 'integer' };   // any count; the prompt explains 0

// What the model returns: labels and typed names, never RefTown IDs or parameters.
export const SCHEMAS = {
  games: obj({
    filters: filters(GAME_FIELDS),
    display: obj({ view: oneOf(GAME_VIEWS), sort: oneOf(GAME_SORTS), options: { type: 'array', items: oneOf(GAME_OPTIONS) }, page_size: pageSize, latest: { type: 'boolean' } }),
    assumptions: notes, unsupported: notes,
  }),
  officials: obj({
    filters: filters(OFFICIAL_FIELDS),
    game_filters: filters(GAME_FIELDS),
    display: obj({ columns_mode: { type: 'string', enum: ['default', 'add', 'only'] }, columns: { type: 'array', items: oneOf(OFFICIAL_COLUMNS) }, sort: oneOf(OFFICIAL_SORTS), page_size: pageSize }),
    assumptions: notes, unsupported: notes,
  }),
};

// The same with the page the request belongs on, asked for first.
export const routed = (schema) => obj({ page: { type: 'string', enum: Object.keys(SCHEMAS) }, ...schema.properties });
