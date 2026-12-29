# reftown-search-extension

Turns a plain-language request into a RefTown search on the Games or Officials page.
This is the interpreter only; the Chrome extension will wrap it.

1. `src/interpret.js` sends the request to Claude with the field list (`fields.js`, `prompt.js`)
   and gets back labels and typed names (`schema.js`), never RefTown parameters.
2. `src/build.js` checks every value, matches names to RefTown ids (`names.js`) and builds the
   request, display settings included. Anything it can't match stops the search with a message.
3. For officials picked by their games, `src/collect.js` runs the games search first and
   gathers the officials' ids; `withOfficials()` then restricts the roster to them.

The lists of officials, teams and locations stay in the browser. The prompt holds only menu
labels and the competition names.

    npm install
    npm test          # no network
    npm run eval      # sends eval/cases.js to the model; needs ANTHROPIC_API_KEY

RefTown behavior the code depends on (checked on the live site, 2026-12-29):

- Without `Search=Search`, the user's saved filters are merged in.
- Columns are exactly the `Show*` flags sent; none sent means none shown.
- A sort that isn't on RefTown's own list silently becomes Date/Time.
- `schoolor=1` ORs payor and location too, so "either side" can't be combined with them.
- Long URLs get a 404 (5,316 characters failed, 1,773 worked). A roster search sent by POST worked with 930 ids.
