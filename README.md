# reftown-search-extension

A Chrome extension that adds a plain-language search box to RefTown's Games and Officials pages.

## Install

    npm install
    npm run build

In Chrome open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick
the `dist` folder. Click the extension's toolbar icon and save an Anthropic API key. Then open
Schedule > Games or Directories > Officials on RefTown.

After a `git pull`, run `npm install && npm run build` again, click the reload arrow on the
extension's card, and reload the RefTown page.

### Safari

For your own Mac; needs Xcode. One-time setup: in Xcode > Settings > Accounts add your Apple ID (a free
one will do), then select its team, click **Manage Certificates**, and add an **Apple Development**
certificate. Then:

    npm run build:safari

This wraps the extension in an app, signs it, installs it as `/Applications/RefTown Search.app` and
opens it. Turn the extension on in Safari > Settings > Extensions, allow it on reftown.com, and save
an API key from its toolbar button; Safari doesn't share the one saved in Chrome. Run the command again
after a `git pull`, or when the certificate runs out (the command prints the date).

Safari has no `storage.local.setAccessLevel`, so there the extension's own content script could read
the API key. RefTown's page still can't.

## How it works

1. `extension/content.js` draws the box and reads the form's menus and name lists off the page
   (`src/page.js`). What only the other page has is fetched from there and kept 30 minutes per tab.
2. `extension/background.js` holds the API key and sends the request to Claude with the field
   list (`src/fields.js`, `src/prompt.js`). It gets back labels and typed names
   (`src/schema.js`), never RefTown parameters.
3. `src/build.js` checks every value, matches names to RefTown ids (`src/names.js`) and builds
   the search, display settings included. Anything it can't match stops the search with a message.
4. A request can be typed on either page. The model first says which page it belongs on, and
   `src/route.js` has it read again with the other page's fields when needed; the results open there.
5. RefTown lists games earliest first, so for "the last 10 games" `latestGames()` in
   `src/collect.js` counts the matches and opens the end of the list.
6. For officials picked by their games, `src/collect.js` runs the games search first and gathers
   the officials' ids; `withOfficials()` then restricts the roster to them.

**Recent searches** under the box lists the last ten that ran, separately for Games and Officials
(`src/history.js`), in Chrome's local extension storage. Picking one the same day reuses the
model's answer; on a later day, or after a new build, the words go to the model again so that
"this weekend" and the like are right. RefTown is always searched afresh.

The lists of officials, teams and locations stay in the browser. Claude gets the words typed,
the menu choices and the competition names. The extension only runs searches and
changes nothing on RefTown.

## Tests

    npm test               # no network
    npm run test:browser   # the built extension in Chromium, stand-in RefTown; needs Playwright
    npm run eval           # sends eval/cases.js to Claude; signs in with `ant auth login`,
                           # or ANTHROPIC_API_KEY from the shell or a .env file here (git ignores it).
                           # ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
    npm run eval -- --runs=5 claude-haiku-5-5 claude-sonnet-5-6   # compare models

Use made-up people in tests and cases. Real officials are often minors.

## RefTown behavior the code depends on (checked on the live site, 2026-12-29)

- Without `Search=Search`, the user's saved filters are merged in.
- Columns are exactly the `Show*` flags sent; none sent means none shown.
- A sort that isn't on RefTown's own list silently becomes Date/Time.
- `schoolor=1` ORs payor and location too, so "either side" can't be combined with them.
- Long URLs get a 404 (5,316 characters failed, 1,773 worked). A roster search sent by POST worked with 930 ids.
